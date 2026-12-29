"use client"

import { useGuestMode } from "@/components/guest-mode-provider"
import { useEffect, useRef, useState } from "react"
import { Minus, Plus } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { ScalePicker } from "@/components/ui/scale-picker"
import { createCheckin } from "@/app/actions/checkin"
import { upsertTodayCheckin } from "@/lib/dataStore"
import { showMetricsWarning } from "@/lib/metrics-feedback"
import { cn } from "@/lib/utils"
import { getDeviceDate } from "@/components/shell/use-local-date"

export type CheckinData = {
  mood?: number | null
  stress?: number | null
  energy?: number | null
  sleep_hours?: number | null
}

type Answers = {
  mood: number | null
  energy: number | null
  stress: number | null
  sleep_hours: number
}

type ScaleKey = "mood" | "energy" | "stress"

// Same range and step the old slider allowed for sleep: 0-12 hours in half hours.
const SLEEP_MIN = 0
const SLEEP_MAX = 12
const SLEEP_STEP = 0.5
const SLEEP_DEFAULT = 7

const STEPS: Array<
  | { key: ScaleKey; question: string; label: string; low: string; high: string }
  | { key: "sleep_hours"; question: string; label: string }
> = [
  { key: "mood", question: "How is your mood right now?", label: "Mood", low: "Very low", high: "Very good" },
  { key: "energy", question: "How much energy do you have?", label: "Energy", low: "Drained", high: "Full of energy" },
  { key: "stress", question: "How stressed do you feel?", label: "Stress", low: "Calm", high: "Very stressed" },
  { key: "sleep_hours", question: "How many hours did you sleep last night?", label: "Hours of sleep" },
]

const focusRing =
  "ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"

function formatHours(n: number) {
  return Number.isInteger(n) ? String(n) : n.toFixed(1)
}

function clampSleep(n: number) {
  return Math.min(SLEEP_MAX, Math.max(SLEEP_MIN, Math.round(n / SLEEP_STEP) * SLEEP_STEP))
}

// Sleep hours as a spinbutton (arrow keys, Page Up/Down, Home/End) with +/- buttons for touch and mouse.
function SleepInput({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  function handleKeyDown(e: React.KeyboardEvent) {
    let next: number
    switch (e.key) {
      case "ArrowUp":
      case "ArrowRight":
        next = value + SLEEP_STEP
        break
      case "ArrowDown":
      case "ArrowLeft":
        next = value - SLEEP_STEP
        break
      case "PageUp":
        next = value + 1
        break
      case "PageDown":
        next = value - 1
        break
      case "Home":
        next = SLEEP_MIN
        break
      case "End":
        next = SLEEP_MAX
        break
      default:
        return
    }
    e.preventDefault()
    onChange(clampSleep(next))
  }

  const stepButton = cn(
    "flex size-12 shrink-0 items-center justify-center rounded-md border border-input text-foreground transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-40",
    focusRing
  )

  return (
    <div>
      <div className="flex items-center gap-4">
        <button
          type="button"
          tabIndex={-1}
          aria-label="Half an hour less"
          disabled={value <= SLEEP_MIN}
          onClick={() => onChange(clampSleep(value - SLEEP_STEP))}
          className={stepButton}
        >
          <Minus className="size-4" aria-hidden="true" />
        </button>
        <div
          role="spinbutton"
          tabIndex={0}
          aria-label="Hours of sleep"
          aria-valuemin={SLEEP_MIN}
          aria-valuemax={SLEEP_MAX}
          aria-valuenow={value}
          aria-valuetext={`${formatHours(value)} hours`}
          aria-describedby="sleep-hint"
          onKeyDown={handleKeyDown}
          className={cn("min-w-32 rounded-md px-3 py-1 text-center", focusRing)}
        >
          <span className="text-5xl font-light tabular-nums">{formatHours(value)}</span>
          <span className="ml-2 text-base text-muted-foreground">hours</span>
        </div>
        <button
          type="button"
          tabIndex={-1}
          aria-label="Half an hour more"
          disabled={value >= SLEEP_MAX}
          onClick={() => onChange(clampSleep(value + SLEEP_STEP))}
          className={stepButton}
        >
          <Plus className="size-4" aria-hidden="true" />
        </button>
      </div>
      <p id="sleep-hint" className="mt-3 text-xs text-muted-foreground">
        Half hours are fine. Use the arrow keys or the buttons.
      </p>
    </div>
  )
}

function CheckinFlow({
  initial,
  focusOnMount,
  onSaved,
  onCancel,
}: {
  initial: CheckinData | null
  focusOnMount: boolean
  onSaved: (values: Required<CheckinData>, date: string) => void
  onCancel: () => void
}) {
  const guest = useGuestMode()
  const [step, setStep] = useState(0)
  const [saving, setSaving] = useState(false)
  const [answers, setAnswers] = useState<Answers>({
    mood: initial?.mood ?? null,
    energy: initial?.energy ?? null,
    stress: initial?.stress ?? null,
    sleep_hours: initial?.sleep_hours != null ? Number(initial.sleep_hours) : SLEEP_DEFAULT,
  })
  const headingRef = useRef<HTMLHeadingElement>(null)
  const shownStep = useRef(step)
  const isUpdate = initial !== null

  // Reopened from "Update": the person just asked for this, so start on the first question.
  useEffect(() => {
    if (focusOnMount) headingRef.current?.focus()
  }, [focusOnMount])

  // Move keyboard/screen reader focus to the new question whenever the step changes.
  useEffect(() => {
    if (shownStep.current === step) return
    shownStep.current = step
    headingRef.current?.focus()
  }, [step])

  const current = STEPS[step]
  const isLast = step === STEPS.length - 1
  const answered = current.key === "sleep_hours" ? true : answers[current.key] !== null

  async function save() {
    const { mood, energy, stress, sleep_hours } = answers
    if (mood === null || energy === null || stress === null) return
    setSaving(true)
    // A slow save from yesterday must not publish optimistic answers into the new day.
    let savedDate = getDeviceDate()
    try {
      if (guest) {
        const saved = upsertTodayCheckin({
          mood: Number(mood),
          energy: Number(energy),
          stress: Number(stress),
          sleepHours: Number(sleep_hours),
        })
        savedDate = saved.date
      } else {
        const formData = new FormData()
        formData.append("mood", String(mood))
        formData.append("energy", String(energy))
        formData.append("stress", String(stress))
        formData.append("sleep_hours", String(sleep_hours))
        const result = await createCheckin(formData)
        if (result.error) {
          toast.error(result.error)
          return
        }
        if (result.warning && result.metricsDate) showMetricsWarning(result.warning, result.metricsDate)
        if (result.metricsDate) savedDate = result.metricsDate
      }
      toast.success("Check-in saved!")
      onSaved({ mood, energy, stress, sleep_hours }, savedDate)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save your check-in. Please try again.")
    } finally {
      setSaving(false)
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!answered || saving) return
    if (isLast) void save()
    else setStep(s => s + 1)
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <div key={step} className="animate-fade-in-up">
        <h3
          ref={headingRef}
          tabIndex={-1}
          className={cn(
            "rounded-sm text-3xl leading-tight tracking-tight sm:text-4xl",
            "focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--focus)]"
          )}
        >
          {current.question}
        </h3>
        <div className="mt-8">
          {current.key === "sleep_hours" ? (
            <SleepInput
              value={answers.sleep_hours}
              onChange={n => setAnswers(a => ({ ...a, sleep_hours: n }))}
            />
          ) : (
            <ScalePicker
              label={current.label}
              low={current.low}
              high={current.high}
              value={answers[current.key]}
              onChange={n => setAnswers(a => ({ ...a, [current.key]: n }))}
            />
          )}
        </div>
      </div>

      <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3">
        <Button type="submit" className="h-11 px-6" disabled={!answered || saving}>
          {isLast ? (saving ? "Saving…" : isUpdate ? "Update check-in" : "Save check-in") : "Continue"}
        </Button>
        {step > 0 ? (
          <Button
            type="button"
            variant="link"
            className="h-11 px-1"
            disabled={saving}
            onClick={() => setStep(s => s - 1)}
          >
            Back
          </Button>
        ) : (
          isUpdate && (
            <Button type="button" variant="link" className="h-11 px-1" onClick={onCancel}>
              Cancel
            </Button>
          )
        )}
        <p
          aria-live="polite"
          aria-atomic="true"
          className="ml-auto flex items-center gap-3 text-xs text-muted-foreground"
        >
          <span aria-hidden="true" className="flex gap-1">
            {STEPS.map((s, i) => (
              <span key={s.key} className={cn("h-[3px] w-5", i <= step ? "bg-foreground" : "bg-muted")} />
            ))}
          </span>
          <span>
            <span className="sr-only">Question </span>
            {step + 1} of {STEPS.length}
          </span>
        </p>
      </div>
    </form>
  )
}

// Today's check-in. Not done yet: a large, gentle one-question-at-a-time flow.
// Done: three data bars and an Edit action that reopens the same flow prefilled.
export function CheckinCard({
  current,
  onSaved,
  hideHeading = false,
  focusSummaryOnMount = false,
  onSummaryFocused,
}: {
  current: CheckinData | null
  onSaved?: (values: Required<CheckinData>, date: string) => void
  hideHeading?: boolean
  focusSummaryOnMount?: boolean
  onSummaryFocused?: () => void
}) {
  const [editing, setEditing] = useState(false)
  const summaryRef = useRef<HTMLDivElement>(null)
  const updateRef = useRef<HTMLButtonElement>(null)
  const pendingFocus = useRef<"summary" | "update" | null>(null)

  // Guest subscriptions can mount the summary before the save callback publishes its marker.
  useEffect(() => {
    if (focusSummaryOnMount && summaryRef.current) {
      summaryRef.current.focus()
      onSummaryFocused?.()
    }
  }, [focusSummaryOnMount, onSummaryFocused])

  // Put focus back somewhere sensible once the flow closes (its own controls are gone).
  useEffect(() => {
    if (editing || pendingFocus.current === null) return
    const target = pendingFocus.current === "summary" ? summaryRef.current : updateRef.current
    pendingFocus.current = null
    target?.focus()
  }, [editing, current])

  const showFlow = current === null || editing

  return (
    <section aria-labelledby={hideHeading ? undefined : "checkin-heading"} aria-label={hideHeading ? "Today's check-in" : undefined}>
      {!hideHeading && <h2 id="checkin-heading" className="section-label">
        Check-in
      </h2>}
      {showFlow ? (
        <div className="mt-6">
          <CheckinFlow
            initial={current}
            focusOnMount={editing}
            onSaved={(values, date) => {
              pendingFocus.current = "summary"
              setEditing(false)
              onSaved?.(values, date)
            }}
            onCancel={() => {
              pendingFocus.current = "update"
              setEditing(false)
            }}
          />
        </div>
      ) : (
        <div className="mt-4">
          <div
            ref={summaryRef}
            tabIndex={-1}
            className="space-y-3 rounded-md text-[15px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
          >
            {([
              { label: "Mood", value: current.mood, color: "--mood" },
              { label: "Energy", value: current.energy, color: "--calm" },
              { label: "Stress", value: current.stress, color: "--load" },
            ]).map(({ label, value, color }) => (
              <div key={label}>
                <p className="mb-1.5 flex items-center justify-between gap-3 text-[13px]">
                  <span className="text-muted-foreground">{label}</span>
                  <span>{value == null ? "—" : `${value} of 10`}</span>
                </p>
                <div className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                  {value != null && <div className="h-full rounded-full" style={{ width: `${Math.min(Math.max(value, 0), 10) * 10}%`, background: `var(${color})` }} />}
                </div>
              </div>
            ))}
            <p className="sr-only">Sleep: {current.sleep_hours == null ? "—" : `${formatHours(Number(current.sleep_hours))} hours`}</p>
          </div>
          <Button
            ref={updateRef}
            type="button"
            variant="link"
            className="mt-1 h-11 px-1"
            onClick={() => setEditing(true)}
          >
            Edit<span className="sr-only"> today&apos;s check-in</span>
          </Button>
        </div>
      )}
    </section>
  )
}
