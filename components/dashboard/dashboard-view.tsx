"use client"

import { useGuestMode } from "@/components/guest-mode-provider"
import { useState, useSyncExternalStore } from "react"
import Link from "next/link"
import { format, parseISO } from "date-fns"
import { PenLine, Play } from "lucide-react"
import { CheckinCard, type CheckinData } from "@/components/dashboard/checkin-card"
import { TaskList } from "@/components/dashboard/task-list"
import { Button } from "@/components/ui/button"
import { Suggestion, SupportLink } from "@/components/wellbeing/suggestion"
import { WelcomeScreen } from "@/components/guest/welcome-screen"
import { useLocalDate } from "@/components/shell/use-local-date"
import { LoadChart } from "@/components/today/load-chart"
import { Rings } from "@/components/today/rings"
import { SleepBars } from "@/components/today/sleep-bars"
import { Widget } from "@/components/today/widget"
import { StreakCalendar } from "@/components/today/streak-calendar"
import { deriveGuestToday } from "@/components/today/today-data"
import { buildWeek, checkinStreak, FOCUS_GOAL_MINUTES, isHardDay, loadWord, ringFractions, type WeekPoint } from "@/lib/day-state"
import { enterDemoMode, getGuestViewMode, getSettings, listCheckins, listJournal, listSessions, listTasks, subscribe } from "@/lib/dataStore"
import type { Checkin, FocusSession, Task as GuestTask, JournalEntry } from "@/lib/dataStore"

interface DashboardViewProps {
  user: { email?: string | null; fullName?: string | null }
  serverToday: string
  checkin: (CheckinData & { date: string }) | null
  tasks: Array<{
    id: string
    title: string
    status: "todo" | "doing" | "done"
    priority: number
    category?: string | null
  }>
  metrics: { date?: string; load_score?: number | null; explanation?: string | null } | null
  week: WeekPoint[]
  streak: number
  checkinDates: string[]
  focusMinutesToday: number
}

// Stable server snapshots keep localStorage out of SSR and the first hydration render.
const EMPTY_CHECKINS: Checkin[] = []
const EMPTY_TASKS: GuestTask[] = []
const EMPTY_JOURNAL: JournalEntry[] = []
const EMPTY_SESSIONS: FocusSession[] = []
const subscribeNever = () => () => {}
const isClient = () => true
const isServer = () => false

function getGreeting() {
  const hour = new Date().getHours()
  if (hour < 5) return "Good evening"
  if (hour < 12) return "Good morning"
  if (hour < 18) return "Good afternoon"
  return "Good evening"
}

export function DashboardView(props: DashboardViewProps) {
  const today = useLocalDate(props.serverToday)
  // A new day clears optimistic answers and any open check-in flow together.
  return <DashboardDay key={today} {...props} today={today} />
}

function DashboardDay({ user, serverToday, checkin, tasks, metrics, week, streak, checkinDates, focusMinutesToday, today }: DashboardViewProps & { today: string }) {
  const guest = useGuestMode()
  const hydrated = useSyncExternalStore(subscribeNever, isClient, isServer)
  const viewMode = useSyncExternalStore(subscribe, getGuestViewMode, () => "personal")
  const guestCheckins = useSyncExternalStore(subscribe, listCheckins, () => EMPTY_CHECKINS)
  const guestTasks = useSyncExternalStore(subscribe, listTasks, () => EMPTY_TASKS)
  const guestSessions = useSyncExternalStore(subscribe, listSessions, () => EMPTY_SESSIONS)
  const guestJournal = useSyncExternalStore(subscribe, listJournal, () => EMPTY_JOURNAL)
  const settings = useSyncExternalStore(subscribe, getSettings, getSettings)
  const [savedCheckin, setSavedCheckin] = useState<{
    date: string
    values: Required<CheckinData>
    serverCheckin: DashboardViewProps["checkin"]
    serverWeek: WeekPoint[]
  } | null>(null)
  const [focusSavedSummary, setFocusSavedSummary] = useState(false)

  // A new server payload owns the answers again, including a refreshed null check-in.
  // The week is recreated by the server even when both check-in payloads are null.
  const pendingServerSave = savedCheckin?.serverCheckin === checkin && savedCheckin.serverWeek === week
    ? savedCheckin : null
  if (savedCheckin && !pendingServerSave) setSavedCheckin(null)

  if (guest && !hydrated) return <div className="min-h-[70vh]" />
  if (guest && viewMode === "welcome") return <WelcomeScreen />
  if (guest && viewMode === "unreadable") {
    return (
      <section aria-labelledby="unreadable-heading" className="grid min-h-[70vh] place-items-center py-8">
        <div className="panel w-full max-w-lg p-7 sm:p-10">
          <p className="section-label">MindOS</p>
          <h1 id="unreadable-heading" className="mt-3 text-[28px] leading-tight sm:text-[34px]">
            Saved browser data couldn&apos;t be read
          </h1>
          <p className="mt-4 text-base leading-relaxed text-muted-foreground">
            Your existing personal data has not been changed or overwritten. You can explore with separate sample data or manage storage in Settings.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Button type="button" size="lg" onClick={enterDemoMode}>
              Explore with sample data
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/settings">Open Settings</Link>
            </Button>
          </div>
        </div>
      </section>
    )
  }

  const guestData = guest ? deriveGuestToday(today, guestCheckins, guestSessions, guestTasks) : null
  const optimistic = !guest && pendingServerSave?.date === today ? pendingServerSave.values : null
  // Guest saves publish their committed snapshot synchronously; subscribers stay authoritative.
  const todayCheckin: CheckinData | null = guest
    ? guestData?.checkin ? {
      mood: guestData.checkin.mood, energy: guestData.checkin.energy,
      stress: guestData.checkin.stress, sleep_hours: guestData.checkin.sleepHours,
    } : null
    : optimistic ?? (checkin?.date === today ? checkin : null)

  const currentMetrics = (metrics?.date ?? serverToday) === today ? metrics : null
  const loadScore = guest ? guestData?.load?.load ?? null : currentMetrics?.load_score ?? null
  const loadExplanation = guest ? guestData?.load?.explanation ?? "" : currentMetrics?.explanation ?? ""
  const shownFocus = guest ? guestData?.focusMinutes ?? 0 : serverToday === today ? focusMinutesToday : 0
  const savedSleep = optimistic?.sleep_hours
  const shownWeek = guest ? guestData!.week : buildWeek(today,
    Object.fromEntries(week.filter(p => p.load != null).map(p => [p.date, p.load as number])),
    {
      ...Object.fromEntries(week.filter(p => p.sleep != null).map(p => [p.date, p.sleep as number])),
      ...(savedSleep != null ? { [today]: Number(savedSleep) } : {}),
    })
  const shownStreak = guest ? guestData!.streak : optimistic || serverToday !== today
    ? checkinStreak([...checkinDates, ...(optimistic ? [today] : [])], today)
    : streak
  const sleepHours = todayCheckin?.sleep_hours == null ? null : Number(todayCheckin.sleep_hours)
  const hard = isHardDay({ mood: todayCheckin?.mood, stress: todayCheckin?.stress, sleepHours })
  const rings = ringFractions({ focusMinutes: shownFocus, stress: todayCheckin?.stress, sleepHours })
  const upNext = (guest ? guestData!.tasks : tasks).slice(0, hard ? 1 : 5)
  const focusHref = hard ? "/focus?autostart=1&minutes=10" : "/focus"
  const lastEntry = guest ? guestJournal[0] : undefined
  const lastSnippet = lastEntry?.body?.slice(0, 80)
  const name = (guest ? settings.profileName : user.fullName) || user.email?.split("@")[0] || "guest"
  const saveCheckin = (values: Required<CheckinData>, date: string) => {
    if (date !== today) return
    if (!todayCheckin) setFocusSavedSummary(true)
    if (!guest) setSavedCheckin({ values, date, serverCheckin: checkin, serverWeek: week })
  }

  return (
    <div>
      <section aria-labelledby="hello" className="grid min-h-[380px] items-center gap-10 lg:grid-cols-[minmax(0,1fr)_auto]">
        <div className="min-w-0">
          <p className="text-[15px] text-muted-foreground">{format(parseISO(today), "EEEE, d MMMM")}</p>
          <h1 id="hello" className="mt-1.5 text-[34px] leading-[1.05] sm:text-[44px]">{hydrated ? getGreeting() : "Hello"}, {name}</h1>
          {todayCheckin ? (
            <>
              <div className="mt-11 flex items-end gap-5">
                <span className="text-[88px] font-light leading-[0.78] tracking-[-0.06em] sm:text-[112px]">
                  {loadScore ?? "—"}<span className="sr-only"> out of 100</span>
                </span>
                <div className="pb-1">
                  {loadScore != null && <b className="block text-[22px] font-semibold text-[var(--load-text)]">{loadWord(loadScore)}</b>}
                  <span className="text-muted-foreground">cognitive load today</span>
                </div>
              </div>
              {loadExplanation && <p className="mt-6 max-w-[460px] text-base text-muted-foreground">{loadExplanation}</p>}
              <div className={hard ? "panel mt-5 max-w-[520px] rounded-[18px] p-4" : "mt-5"}>
                {hard && <b className="mb-3 block font-semibold">Go gently today</b>}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <Suggestion primary={hard} input={{
                    checkin: { mood: todayCheckin.mood, energy: todayCheckin.energy, stress: todayCheckin.stress, sleepHours },
                    focusMinutes: shownFocus,
                  }} />
                  <SupportLink />
                </div>
              </div>
            </>
          ) : (
            <div className="panel mt-8 max-w-xl p-6"><CheckinCard key={today} current={null} onSaved={saveCheckin} /></div>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            <Button asChild size="lg" variant={hard ? "outline" : "default"}><Link href={focusHref}><Play aria-hidden="true" />{hard ? "Focus for 10 minutes" : "Start a focus session"}</Link></Button>
            <Button asChild size="lg" variant="outline"><Link href="/journal?new=1"><PenLine aria-hidden="true" />Write in journal</Link></Button>
            {!todayCheckin && <SupportLink />}
          </div>
          {lastSnippet && <p className="mt-4 max-w-[460px] text-sm italic text-muted-foreground">&ldquo;{lastSnippet}{lastEntry && lastEntry.body.length > 80 ? "…" : ""}&rdquo;</p>}
        </div>
        <Rings values={rings} labels={{
          focus: hard ? `${shownFocus} min` : `${shownFocus} of ${FOCUS_GOAL_MINUTES} min`,
          calm: todayCheckin?.stress == null ? "Not logged" : `${10 - todayCheckin.stress} of 10`,
          sleep: sleepHours == null ? "Not logged" : `${sleepHours} h`,
        }} />
      </section>

      <div className="mt-10 grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Widget title="Cognitive load" sub="Last 7 days" dot="--load" className="lg:col-span-8"><LoadChart week={shownWeek} /></Widget>
        <Widget title="Focus" dot="--focus" sub={hard ? "No goal today" : `${shownFocus} of ${FOCUS_GOAL_MINUTES} minutes today`}
          className="lg:col-span-4">
          <div className="mt-3 flex items-center justify-between gap-4">
            <p className="text-[40px] font-medium leading-none tracking-[-0.04em]">{shownFocus}<small className="ml-1 text-base tracking-normal text-muted-foreground">min</small></p>
            <Button asChild size="icon" className="size-14 shrink-0 bg-focus/15 text-[var(--focus-text)] hover:bg-focus/25 [&_svg]:size-5">
              <Link href={focusHref} aria-label={hard ? "Focus for 10 minutes" : "Start a focus session"}>
                <Play className="ml-0.5 fill-current" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </Widget>
        {todayCheckin && <Widget title="Check-in" dot="--mood" className="lg:col-span-5"><CheckinCard current={todayCheckin} onSaved={saveCheckin} hideHeading
          focusSummaryOnMount={focusSavedSummary} onSummaryFocused={() => setFocusSavedSummary(false)} /></Widget>}
        <Widget title="Sleep" sub="Hours per night" dot="--sleep" className={todayCheckin ? "lg:col-span-4" : "lg:col-span-6"}>
          {sleepHours == null
            ? <p className="mt-3 text-[15px] text-muted-foreground">Not logged yet today.</p>
            : <p className="mt-3 text-[40px] font-medium leading-none tracking-[-0.04em]">{sleepHours}<small className="ml-1 text-base tracking-normal text-muted-foreground">h last night</small></p>}
          <SleepBars week={shownWeek} />
        </Widget>
        <Widget title="Streak" sub="Daily check-ins" dot="--calm" className={todayCheckin ? "lg:col-span-3" : "lg:col-span-6"}>
          <p className="mt-3 text-[40px] font-medium leading-none tracking-[-0.04em]">{shownStreak}<small className="ml-1 text-base tracking-normal text-muted-foreground">{shownStreak === 1 ? "day" : "days"}</small></p>
          <StreakCalendar
            checkinDates={guest
              ? guestCheckins.map(c => c.date)
              : [...checkinDates, ...(optimistic ? [today] : [])]
            }
            today={today}
          />
        </Widget>
        <Widget title="Up next" dot="--load" className="lg:col-span-12"
          action={upNext.length > 0 && <Link href="/tasks" className="inline-flex min-h-11 items-center rounded-md text-sm text-primary underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">All tasks</Link>}>
          <div className="mt-2"><TaskList tasks={upNext} /></div>
        </Widget>
      </div>
    </div>
  )
}
