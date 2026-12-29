"use client"

import { format, parseISO } from "date-fns"
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, BarChart, Bar } from "recharts"
import { useMemo, useSyncExternalStore } from "react"
import type { ReactElement } from "react"
import { completedFocusSessionsOn, computeGuestLoad, listCheckins, listSessions, listTasks, subscribe } from "@/lib/dataStore"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import type { Checkin, FocusSession, Task } from "@/lib/dataStore"

type InsightsDataPoint = {
  date: string
  mood?: number | null
  stress?: number | null
  sleep_hours?: number | null
  energy?: number | null
  load_score?: number | null
  total_focus_minutes?: number | null
}

interface InsightsViewProps {
  data: InsightsDataPoint[]
  guestMode?: boolean
}

const EMPTY_CHECKINS: Checkin[] = []
const EMPTY_SESSIONS: FocusSession[] = []
const EMPTY_TASKS: Task[] = []

// ── Chart styling (all colors come from the theme tokens, so dark mode follows) ──

const MOOD = "var(--mood)"
const LOAD = "var(--load)"
// Stress has no data colour of its own; a neutral dashed line keeps coral meaning load only
const STRESS = "var(--text-2)"
const SLEEP = "var(--sleep)"
const FOCUS = "var(--focus)"
const AXIS_TICK = { fontSize: 12, fill: "var(--muted-foreground)" }
const X_AXIS_LINE = { stroke: "var(--edge)" }
const TOOLTIP_STYLE = {
  background: "var(--panel-raised)",
  border: "1px solid var(--edge)",
  borderRadius: 14,
  boxShadow: "none",
  fontSize: 12,
  padding: "8px 10px",
}
const TOOLTIP_LABEL_STYLE = { color: "var(--muted-foreground)", marginBottom: 4 }
const TOOLTIP_ITEM_STYLE = { color: "var(--foreground)", padding: 0 }
const LINE_CURSOR = { stroke: "var(--edge)" }
const BAR_CURSOR = { fill: "var(--muted)", fillOpacity: 0.6 }
const activeDot = (color: string) => ({ r: 4, fill: color, stroke: "var(--panel-raised)", strokeWidth: 2 })

function fmtDate(value: string, pattern: string) {
  const d = parseISO(value)
  return Number.isNaN(d.getTime()) ? value : format(d, pattern)
}

const isNum = (v: unknown): v is number => typeof v === "number" && !Number.isNaN(v)

function lastIndexWith(rows: InsightsDataPoint[], key: keyof InsightsDataPoint) {
  for (let i = rows.length - 1; i >= 0; i--) if (isNum(rows[i][key])) return i
  return -1
}

function rangeText(rows: InsightsDataPoint[]) {
  if (rows.length === 0) return ""
  return `from ${fmtDate(rows[0].date, "MMM d")} to ${fmtDate(rows[rows.length - 1].date, "MMM d")}`
}

// Text drawn at the end of a line, so series are named directly instead of in a legend box.
function endLabel(text: string, lastIndex: number, dx = 8, dy = 0) {
  return function EndLabel(props: { x?: number | string; y?: number | string; index?: number }) {
    if (props.index !== lastIndex || props.x == null || props.y == null) return null
    return (
      <text
        x={Number(props.x) + dx}
        y={Number(props.y) + dy}
        dominantBaseline="central"
        fontSize={12}
        fill="var(--foreground)"
      >
        {text}
      </text>
    )
  }
}

// Lines are drawn without dots, so a day whose neighbours are both empty would vanish.
// Draw a small dot only for those isolated points.
function isolatedDot(rows: InsightsDataPoint[], key: keyof InsightsDataPoint, color: string) {
  const has = (i: number) => i >= 0 && i < rows.length && isNum(rows[i][key])
  return function IsolatedDot(props: { cx?: number; cy?: number; index?: number }): ReactElement {
    const { cx, cy, index } = props
    if (index == null || cx == null || cy == null || has(index - 1) || has(index + 1)) return <g />
    return <circle cx={cx} cy={cy} r={2.5} fill={color} />
  }
}

const tooltipFormatter = (suffix: string) => (value: unknown) => `${String(value)}${suffix}`
const tooltipLabel = (label: unknown) => fmtDate(String(label), "EEE, MMM d")
const tickDate = (value: string) => fmtDate(value, "MMM d")

// ── Layout pieces ──

function Figure({ label, value, unit }: { label: string; value: number; unit?: string }) {
  return (
    <div className="panel px-6 py-5">
      <dt className="section-label">{label}</dt>
      <dd className="mt-2 text-[40px] font-medium leading-none tracking-[-0.04em] tabular-nums">
        {value}
        {unit && <span className="ml-1 text-base font-normal tracking-normal text-muted-foreground">{unit}</span>}
      </dd>
    </div>
  )
}

// Read by screen readers in place of the picture. The table sits in a clipped wrapper:
// a bare `sr-only` table keeps its natural width and makes the page scroll sideways.
function DataTable({
  caption,
  columns,
  rows,
}: {
  caption: string
  columns: string[]
  rows: (string | number | null | undefined)[][]
}) {
  return (
    <div className="sr-only">
      <table>
        <caption>{caption}</caption>
        <thead>
          <tr>
            {columns.map(c => (
              <th key={c} scope="col">{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(row => (
            <tr key={String(row[0])}>
              {row.map((cell, i) =>
                i === 0 ? (
                  <th key={i} scope="row">{cell}</th>
                ) : (
                  <td key={i}>{cell ?? "No entry"}</td>
                )
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function ChartSection({
  id,
  title,
  description,
  empty,
  emptyText,
  summary,
  table,
  children,
}: {
  id: string
  title: string
  description: string
  empty: boolean
  emptyText: string
  summary: string
  table: ReactElement
  children: ReactElement
}) {
  return (
    <section aria-labelledby={`${id}-title`} className="panel min-w-0 px-6 py-5">
      <h2 id={`${id}-title`} className="text-xl">{title}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      {empty ? (
        <p className="mt-6 text-sm text-muted-foreground">{emptyText}</p>
      ) : (
        <>
          <div role="img" aria-label={summary} className="mt-6 h-[220px] w-full sm:h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              {children}
            </ResponsiveContainer>
          </div>
          {table}
        </>
      )}
    </section>
  )
}

function PageHeader() {
  return (
    <div>
      <h1 className="text-[34px] sm:text-[44px]">Insights</h1>
      <p className="mt-2 text-sm text-muted-foreground">Patterns in your mood, sleep, load and focus.</p>
    </div>
  )
}

export function InsightsView({ data, guestMode }: InsightsViewProps) {
  const guestCheckins = useSyncExternalStore(subscribe, listCheckins, () => EMPTY_CHECKINS)
  const guestSessions = useSyncExternalStore(subscribe, listSessions, () => EMPTY_SESSIONS)
  const guestTasks = useSyncExternalStore(subscribe, listTasks, () => EMPTY_TASKS)

  const last7Days = useMemo(() => {
    const days: string[] = []
    for (let i = 6; i >= 0; i--) {
      const d = new Date()
      d.setDate(d.getDate() - i)
      days.push(format(d, "yyyy-MM-dd"))
    }
    return days
  }, [])

  const guestData = useMemo(() => {
    if (!guestMode) return data
    return last7Days.map(date => {
      const checkin = guestCheckins.find(c => c.date === date)
      // Same sessions the load score counts, so the chart and score agree
      const focusMinutes = completedFocusSessionsOn(date, guestSessions)
        .reduce((sum, s) => sum + (s.durationMinutes || 0), 0)
      const load = computeGuestLoad(date, checkin, guestSessions)
      return {
        date,
        mood: checkin?.mood ?? null,
        stress: checkin?.stress ?? null,
        sleep_hours: checkin?.sleepHours ?? null,
        energy: checkin?.energy ?? null,
        load_score: load.load,
        total_focus_minutes: focusMinutes,
      }
    })
  }, [guestMode, data, last7Days, guestCheckins, guestSessions])

  const hasData = guestData.some(d => d.mood || d.stress || d.sleep_hours || d.total_focus_minutes)
  const completedThisWeek = guestTasks.filter(t => t.status === "done" && t.updatedAt >= last7Days[0]).length
  const avgFocus = guestSessions.length
    ? Math.round(guestSessions.reduce((s, c) => s + c.durationMinutes, 0) / guestSessions.length)
    : 0
  const sleepAvg = guestCheckins.length
    ? Math.round(guestCheckins.reduce((s, c) => s + c.sleepHours, 0) / guestCheckins.length)
    : 0

  if (!guestData || guestData.length === 0 || (!hasData && guestMode)) {
    return (
      <div className="animate-fade-in-up">
        <PageHeader />
        <div className="panel mt-8 p-8">
          <h2 className="text-xl">Not enough data yet</h2>
          <p className="mt-2 max-w-md text-sm text-muted-foreground">
            Keep checking in and tracking focus sessions to unlock your personal insights.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Button asChild variant="outline" size="lg">
              <Link href="/dashboard">Do a daily check-in</Link>
            </Button>
            <Button asChild size="lg">
              <Link href="/focus?autostart=1">Start a session</Link>
            </Button>
          </div>
        </div>
      </div>
    )
  }

  const range = rangeText(guestData)

  // Mood & stress
  const moodLast = lastIndexWith(guestData, "mood")
  const stressLast = lastIndexWith(guestData, "stress")
  const moodNow = moodLast >= 0 ? guestData[moodLast].mood : null
  const stressNow = stressLast >= 0 ? guestData[stressLast].stress : null
  // If both lines end on nearly the same value, nudge the two end labels apart
  const closeEnds = moodLast === stressLast && isNum(moodNow) && isNum(stressNow) && Math.abs(moodNow - stressNow) < 0.8
  const moodDy = closeEnds ? (moodNow! >= stressNow! ? -7 : 7) : 0
  const moodSummary = [
    isNum(moodNow) ? `mood ${moodNow} of 10` : null,
    isNum(stressNow) ? `stress ${stressNow} of 10` : null,
  ].filter(Boolean).join(", ")

  // Sleep, load, focus
  const sleepLast = lastIndexWith(guestData, "sleep_hours")
  const loadLast = lastIndexWith(guestData, "load_score")
  const focusLast = lastIndexWith(guestData, "total_focus_minutes")
  const loadNow = loadLast >= 0 ? guestData[loadLast].load_score : null
  // Mood-vs-load chart: end labels sit beyond the right-hand scale (36px wide), and are
  // nudged apart when both lines end at about the same height (each on its own scale).
  const RIGHT_AXIS_WIDTH = 36
  const pairCloseEnds =
    moodLast === loadLast && isNum(moodNow) && isNum(loadNow) && Math.abs(moodNow / 10 - loadNow / 100) < 0.08
  const pairMoodDy = pairCloseEnds ? (moodNow! / 10 >= loadNow! / 100 ? -7 : 7) : 0

  return (
    <div className="animate-fade-in-up">
      <PageHeader />

      {/* Three quiet figures */}
      {guestMode && (
        <dl className="mt-8 grid gap-4 sm:grid-cols-3">
          <Figure label="Tasks completed" value={completedThisWeek} unit="this week" />
          <Figure label="Avg focus session" value={avgFocus} unit="min" />
          <Figure label="Sleep average" value={sleepAvg} unit="hrs" />
        </dl>
      )}

      <div className="mt-4 space-y-4">
        <ChartSection
          id="mood-stress"
          title="Mood & stress"
          description="How you felt each day. Stress is the dashed line."
          empty={moodLast < 0 && stressLast < 0}
          emptyText="No mood or stress check-ins in this period yet. They will appear here after your next daily check-in."
          summary={`Line chart of mood and stress on a 0 to 10 scale, ${range}. Latest: ${moodSummary}.`}
          table={
            <DataTable
              caption={`Mood and stress by day, ${range}`}
              columns={["Date", "Mood (0-10)", "Stress (0-10)"]}
              rows={guestData.map(d => [fmtDate(d.date, "MMM d"), d.mood, d.stress])}
            />
          }
        >
          <LineChart data={guestData} margin={{ top: 8, right: 52, bottom: 0, left: 0 }} accessibilityLayer={false}>
            <CartesianGrid vertical={false} stroke="var(--edge)" />
            <XAxis dataKey="date" tickFormatter={tickDate} tick={AXIS_TICK} tickLine={false} axisLine={X_AXIS_LINE} interval="preserveStartEnd" minTickGap={20} />
            <YAxis domain={[0, 10]} ticks={[0, 5, 10]} tick={AXIS_TICK} tickLine={false} axisLine={false} width={28} />
            <Tooltip
              contentStyle={TOOLTIP_STYLE}
              labelStyle={TOOLTIP_LABEL_STYLE}
              itemStyle={TOOLTIP_ITEM_STYLE}
              separator=": "
              labelFormatter={tooltipLabel}
              formatter={tooltipFormatter(" / 10")}
              cursor={LINE_CURSOR}
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="mood"
              name="Mood"
              stroke={MOOD}
              strokeWidth={1.5}
              dot={isolatedDot(guestData, "mood", MOOD)}
              activeDot={activeDot(MOOD)}
              label={moodLast >= 0 ? endLabel("Mood", moodLast, 8, moodDy) : undefined}
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="stress"
              name="Stress"
              stroke={STRESS}
              strokeWidth={1.5}
              strokeDasharray="5 4"
              dot={isolatedDot(guestData, "stress", STRESS)}
              activeDot={activeDot(STRESS)}
              label={stressLast >= 0 ? endLabel("Stress", stressLast, 8, -moodDy) : undefined}
              isAnimationActive={false}
            />
          </LineChart>
        </ChartSection>

        <ChartSection
          id="sleep"
          title="Sleep hours"
          description="Hours of rest logged with each check-in."
          empty={!guestData.some(d => isNum(d.sleep_hours) && d.sleep_hours > 0)}
          emptyText="No sleep hours logged in this period yet."
          summary={`Bar chart of hours slept per night, ${range}.${sleepLast >= 0 ? ` Latest: ${guestData[sleepLast].sleep_hours} hours.` : ""}`}
          table={
            <DataTable
              caption={`Hours slept by day, ${range}`}
              columns={["Date", "Hours slept"]}
              rows={guestData.map(d => [fmtDate(d.date, "MMM d"), d.sleep_hours])}
            />
          }
        >
          <BarChart data={guestData} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} accessibilityLayer={false}>
            <CartesianGrid vertical={false} stroke="var(--edge)" />
            <XAxis dataKey="date" tickFormatter={tickDate} tick={AXIS_TICK} tickLine={false} axisLine={X_AXIS_LINE} interval="preserveStartEnd" minTickGap={20} />
            <YAxis domain={[0, 12]} ticks={[0, 4, 8, 12]} tick={AXIS_TICK} tickLine={false} axisLine={false} width={28} />
            <Tooltip
              contentStyle={TOOLTIP_STYLE}
              labelStyle={TOOLTIP_LABEL_STYLE}
              itemStyle={TOOLTIP_ITEM_STYLE}
              separator=": "
              labelFormatter={tooltipLabel}
              formatter={tooltipFormatter(" hrs")}
              cursor={BAR_CURSOR}
              isAnimationActive={false}
            />
            <Bar dataKey="sleep_hours" name="Sleep" fill={SLEEP} fillOpacity={0.3} stroke={SLEEP} strokeWidth={1.5} radius={[2, 2, 0, 0]} maxBarSize={32} isAnimationActive={false} />
          </BarChart>
        </ChartSection>

        <ChartSection
          id="load"
          title="Cognitive load"
          description="A calculated score from 0 to 100 for each day."
          empty={!guestData.some(d => isNum(d.load_score) && d.load_score > 0)}
          emptyText="No load scores in this period yet. They are worked out from your check-ins and focus sessions."
          summary={`Line chart of daily cognitive load on a 0 to 100 scale, ${range}.${isNum(loadNow) ? ` Latest: ${Math.round(loadNow)} of 100.` : ""}`}
          table={
            <DataTable
              caption={`Cognitive load by day, ${range}`}
              columns={["Date", "Load (0-100)"]}
              rows={guestData.map(d => [fmtDate(d.date, "MMM d"), d.load_score])}
            />
          }
        >
          <LineChart data={guestData} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} accessibilityLayer={false}>
            <CartesianGrid vertical={false} stroke="var(--edge)" />
            <XAxis dataKey="date" tickFormatter={tickDate} tick={AXIS_TICK} tickLine={false} axisLine={X_AXIS_LINE} interval="preserveStartEnd" minTickGap={20} />
            <YAxis domain={[0, 100]} ticks={[0, 50, 100]} tick={AXIS_TICK} tickLine={false} axisLine={false} width={28} />
            <Tooltip
              contentStyle={TOOLTIP_STYLE}
              labelStyle={TOOLTIP_LABEL_STYLE}
              itemStyle={TOOLTIP_ITEM_STYLE}
              separator=": "
              labelFormatter={tooltipLabel}
              formatter={tooltipFormatter(" / 100")}
              cursor={LINE_CURSOR}
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="load_score"
              name="Load"
              stroke={LOAD}
              strokeWidth={1.5}
              dot={isolatedDot(guestData, "load_score", LOAD)}
              activeDot={activeDot(LOAD)}
              isAnimationActive={false}
            />
          </LineChart>
        </ChartSection>

        <ChartSection
          id="focus"
          title="Focus time"
          description="Minutes spent in focus sessions each day."
          empty={!guestData.some(d => isNum(d.total_focus_minutes) && d.total_focus_minutes > 0)}
          emptyText="No focus sessions in this period yet."
          summary={`Bar chart of focus minutes per day, ${range}.${focusLast >= 0 ? ` Latest: ${guestData[focusLast].total_focus_minutes} minutes.` : ""}`}
          table={
            <DataTable
              caption={`Focus minutes by day, ${range}`}
              columns={["Date", "Focus minutes"]}
              rows={guestData.map(d => [fmtDate(d.date, "MMM d"), d.total_focus_minutes])}
            />
          }
        >
          <BarChart data={guestData} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} accessibilityLayer={false}>
            <CartesianGrid vertical={false} stroke="var(--edge)" />
            <XAxis dataKey="date" tickFormatter={tickDate} tick={AXIS_TICK} tickLine={false} axisLine={X_AXIS_LINE} interval="preserveStartEnd" minTickGap={20} />
            <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} width={28} allowDecimals={false} tickCount={4} />
            <Tooltip
              contentStyle={TOOLTIP_STYLE}
              labelStyle={TOOLTIP_LABEL_STYLE}
              itemStyle={TOOLTIP_ITEM_STYLE}
              separator=": "
              labelFormatter={tooltipLabel}
              formatter={tooltipFormatter(" min")}
              cursor={BAR_CURSOR}
              isAnimationActive={false}
            />
            <Bar dataKey="total_focus_minutes" name="Focus" fill={FOCUS} fillOpacity={0.3} stroke={FOCUS} strokeWidth={1.5} radius={[2, 2, 0, 0]} maxBarSize={32} isAnimationActive={false} />
          </BarChart>
        </ChartSection>

        {/* Correlation view: mood against load, each on its own scale */}
        <ChartSection
          id="mood-load"
          title="Mood and cognitive load"
          description="How your mental load moves with your mood. Mood uses the left scale, load the right one and is dashed."
          empty={moodLast < 0 || loadLast < 0 || !guestData.some(d => isNum(d.load_score) && d.load_score > 0)}
          emptyText="Mood and load will be compared here once you have check-ins and focus sessions."
          summary={`Line chart comparing mood on a 0 to 10 scale with cognitive load on a 0 to 100 scale, ${range}.${isNum(moodNow) ? ` Latest mood ${moodNow} of 10.` : ""}${isNum(loadNow) ? ` Latest load ${Math.round(loadNow)} of 100.` : ""}`}
          table={
            <DataTable
              caption={`Mood and cognitive load by day, ${range}`}
              columns={["Date", "Mood (0-10)", "Load (0-100)"]}
              rows={guestData.map(d => [fmtDate(d.date, "MMM d"), d.mood, d.load_score])}
            />
          }
        >
          <LineChart data={guestData} margin={{ top: 8, right: 48, bottom: 0, left: 0 }} accessibilityLayer={false}>
            <CartesianGrid vertical={false} stroke="var(--edge)" yAxisId="left" />
            <XAxis dataKey="date" tickFormatter={tickDate} tick={AXIS_TICK} tickLine={false} axisLine={X_AXIS_LINE} interval="preserveStartEnd" minTickGap={20} />
            <YAxis yAxisId="left" domain={[0, 10]} ticks={[0, 5, 10]} tick={AXIS_TICK} tickLine={false} axisLine={false} width={28} />
            <YAxis yAxisId="right" orientation="right" domain={[0, 100]} ticks={[0, 50, 100]} tick={AXIS_TICK} tickLine={false} axisLine={false} width={RIGHT_AXIS_WIDTH} />
            <Tooltip
              contentStyle={TOOLTIP_STYLE}
              labelStyle={TOOLTIP_LABEL_STYLE}
              itemStyle={TOOLTIP_ITEM_STYLE}
              separator=": "
              labelFormatter={tooltipLabel}
              cursor={LINE_CURSOR}
              isAnimationActive={false}
            />
            <Line
              yAxisId="left"
              type="monotone"
              dataKey="mood"
              name="Mood (0-10)"
              stroke={MOOD}
              strokeWidth={1.5}
              dot={isolatedDot(guestData, "mood", MOOD)}
              activeDot={activeDot(MOOD)}
              label={moodLast >= 0 ? endLabel("Mood", moodLast, 8 + RIGHT_AXIS_WIDTH, pairMoodDy) : undefined}
              isAnimationActive={false}
            />
            <Line
              yAxisId="right"
              type="monotone"
              dataKey="load_score"
              name="Load (0-100)"
              stroke={LOAD}
              strokeWidth={1.5}
              strokeDasharray="5 4"
              dot={isolatedDot(guestData, "load_score", LOAD)}
              activeDot={activeDot(LOAD)}
              label={loadLast >= 0 ? endLabel("Load", loadLast, 8 + RIGHT_AXIS_WIDTH, -pairMoodDy) : undefined}
              isAnimationActive={false}
            />
          </LineChart>
        </ChartSection>

        {/* Load by day: shading deepens with load, and the number is always shown */}
        <section aria-labelledby="heatmap-title" className="panel px-6 py-5">
          <h2 id="heatmap-title" className="text-xl">Load by day</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Shading deepens as the day gets heavier. The number is that day&apos;s load, from 0 to 100.
          </p>
          <ul className="mt-6 grid max-w-md grid-cols-7 gap-1.5 sm:gap-2">
            {guestData.map(day => {
              const load = day.load_score || 0
              let shade = "bg-transparent"
              if (load > 0) shade = "bg-load/10"
              if (load > 40) shade = "bg-load/25"
              if (load > 70) shade = "bg-load/45"

              return (
                <li
                  key={day.date}
                  title={`${day.date}: ${Math.round(load)}%`}
                  className={`flex h-14 flex-col items-center justify-center rounded-[14px] border ${shade}`}
                >
                  <span className="sr-only">{`${fmtDate(day.date, "MMM d")}, load `}</span>
                  <span aria-hidden="true" className="text-[11px] leading-4 text-muted-foreground">
                    {day.date.slice(8)}
                  </span>
                  <span className="text-sm tabular-nums">{Math.round(load)}</span>
                </li>
              )
            })}
          </ul>
        </section>
      </div>
    </div>
  )
}
