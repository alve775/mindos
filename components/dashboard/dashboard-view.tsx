"use client"

import { useState, useSyncExternalStore } from "react"
import Link from "next/link"
import { format } from "date-fns"
import { CheckinCard, type CheckinData } from "@/components/dashboard/checkin-card"
import { TaskList } from "@/components/dashboard/task-list"
import {
  completedFocusSessionsOn,
  computeGuestLoad,
  getSettings,
  listCheckins,
  listJournal,
  listSessions,
  listTasks,
  subscribe,
} from "@/lib/dataStore"
import type { Checkin, FocusSession, Task as GuestTask, JournalEntry } from "@/lib/dataStore"

interface DashboardViewProps {
  user: {
    email?: string | null
    fullName?: string | null
  }
  checkin: {
    mood?: number | null
    stress?: number | null
    energy?: number | null
    sleep_hours?: number | null
  } | null
  tasks: Array<{
    id: string
    title: string
    status: "todo" | "doing" | "done"
    priority: number
    category?: string | null
  }>
  metrics: {
    load_score?: number | null
    explanation?: string | null
  } | null
}

// Server snapshots must be stable references, so they live outside the component.
const EMPTY_CHECKINS: Checkin[] = []
const EMPTY_TASKS: GuestTask[] = []
const EMPTY_JOURNAL: JournalEntry[] = []
const EMPTY_SESSIONS: FocusSession[] = []

const subscribeNever = () => () => {}
const isClient = () => true
const isServer = () => false

const linkClass =
  "inline-flex min-h-11 items-center self-start rounded-sm text-primary underline underline-offset-4 decoration-primary/40 ring-offset-background hover:decoration-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"

const sectionLabel = "section-label font-sans font-normal"

function getGreeting() {
  const hour = new Date().getHours()
  if (hour < 12) return "Good morning"
  if (hour < 18) return "Good afternoon"
  return "Good evening"
}

function loadWord(score: number) {
  if (score <= 30) return "Low"
  if (score <= 60) return "Steady"
  return "High"
}

export function DashboardView({ user, checkin, tasks, metrics }: DashboardViewProps) {
  const guest = process.env.NEXT_PUBLIC_AUTH_DISABLED === "true"
  const guestCheckins = useSyncExternalStore(subscribe, listCheckins, () => EMPTY_CHECKINS)
  const guestTasks = useSyncExternalStore(subscribe, listTasks, () => EMPTY_TASKS)
  const guestSessions = useSyncExternalStore(subscribe, listSessions, () => EMPTY_SESSIONS)
  const guestJournal = useSyncExternalStore(subscribe, listJournal, () => EMPTY_JOURNAL)
  const settings = useSyncExternalStore(subscribe, getSettings, getSettings)
  const hydrated = useSyncExternalStore(subscribeNever, isClient, isServer)
  // Values just saved from the check-in, shown right away (the data sources refresh a moment later).
  const [justSaved, setJustSaved] = useState<CheckinData | null>(null)

  // Guest data lives in localStorage, so nothing can be drawn until the client has it.
  // Waiting avoids flashing "no check-in yet" at someone who already checked in.
  if (guest && !hydrated) {
    return <div className="mx-auto min-h-[70vh] max-w-lg" />
  }

  const today = format(new Date(), "yyyy-MM-dd")
  const guestToday = guestCheckins.find(c => c.date === today)

  const todayCheckin: CheckinData | null =
    justSaved ??
    (guest
      ? guestToday
        ? {
            mood: guestToday.mood,
            energy: guestToday.energy,
            stress: guestToday.stress,
            sleep_hours: guestToday.sleepHours,
          }
        : null
      : checkin)

  // Cognitive load: null score means there is nothing to score yet.
  let loadScore: number | null
  let loadExplanation: string
  if (guest) {
    const hasData = !!guestToday || completedFocusSessionsOn(today, guestSessions).length > 0
    const guestLoad = computeGuestLoad(today, guestToday, guestSessions)
    loadScore = hasData ? guestLoad.load : null
    loadExplanation = guestLoad.explanation
  } else {
    loadScore = metrics?.load_score ?? null
    loadExplanation = metrics?.explanation || ""
  }
  if (loadScore === null) loadExplanation = "Complete a check-in to see your score."

  // Up next: guests get today's open tasks (high priority first); signed-in tasks come from the server.
  const prio = (p: "low" | "med" | "high") => (p === "high" ? 1 : p === "med" ? 2 : 3)
  const mappedGuestTasks = guestTasks
    .filter(t => t.status === "open" && t.dueDate && t.dueDate <= today)
    .sort((a, b) => {
      const d = prio(a.priority) - prio(b.priority)
      if (d !== 0) return d
      return (a.dueDate || "").localeCompare(b.dueDate || "")
    })
    .slice(0, 3)
    .map(t => ({
      id: t.id,
      title: t.title,
      status: t.status === "done" ? ("done" as const) : ("todo" as const),
      priority: prio(t.priority),
      category: null as string | null,
    }))

  const lastEntry = guest ? guestJournal[0] : undefined
  const lastSnippet = lastEntry?.body?.slice(0, 80)

  const name =
    (guest ? settings.profileName : user.fullName) || user.email?.split("@")[0] || "guest"

  return (
    <div className="mx-auto max-w-lg animate-fade-in-up">
      <header>
        <h1 className="text-3xl leading-tight sm:text-4xl">
          {getGreeting()}, {name}
        </h1>
        <p className="mt-2 text-muted-foreground">
          {todayCheckin ? "Here is how today looks." : "A short check-in first, then the rest of your day."}
        </p>
      </header>

      <section aria-labelledby="load-heading" className="mt-14">
        <h2 id="load-heading" className={sectionLabel}>
          Cognitive load
        </h2>
        {loadScore === null ? (
          <>
            <p className="mt-3 text-3xl font-light text-muted-foreground">No data yet</p>
            <div aria-hidden="true" className="mt-4 h-[3px] w-full bg-muted" />
          </>
        ) : (
          <>
            <p className="mt-3 flex items-baseline gap-3">
              <span className="text-5xl font-light tabular-nums">
                {loadScore}
                <span className="sr-only"> out of 100</span>
              </span>
              <span className="text-lg text-muted-foreground">{loadWord(loadScore)}</span>
            </p>
            <div aria-hidden="true" className="mt-4 h-[3px] w-full bg-muted">
              <div className="h-full bg-clay" style={{ width: `${Math.min(Math.max(loadScore, 0), 100)}%` }} />
            </div>
          </>
        )}
        {loadExplanation && <p className="mt-3 text-sm text-muted-foreground">{loadExplanation}</p>}
      </section>

      <div className="mt-14 border-t pt-8">
        <CheckinCard current={todayCheckin} onSaved={setJustSaved} />
      </div>

      <section aria-labelledby="up-next-heading" className="mt-14">
        <div className="flex items-baseline justify-between">
          <h2 id="up-next-heading" className={sectionLabel}>
            Up next
          </h2>
          {(guest ? mappedGuestTasks : tasks).length > 0 && (
            <Link href="/tasks" className="-my-3 rounded-sm py-3 text-sm text-primary underline underline-offset-4 decoration-primary/40 ring-offset-background hover:decoration-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
              All tasks
            </Link>
          )}
        </div>
        <div className="mt-3">
          <TaskList tasks={guest ? mappedGuestTasks : tasks} />
        </div>
      </section>

      <nav aria-label="Shortcuts" className="mt-12 flex flex-col">
        <Link href="/focus" className={linkClass}>
          Start a focus session
        </Link>
        <Link href="/journal?new=1" className={linkClass}>
          Write in your journal
        </Link>
        {lastSnippet && (
          <p className="mt-3 text-sm italic text-muted-foreground">
            &ldquo;{lastSnippet}
            {lastEntry && lastEntry.body.length > 80 ? "…" : ""}&rdquo;
          </p>
        )}
      </nav>
    </div>
  )
}
