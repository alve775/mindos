"use client"

import { useEffect, useRef, useState } from "react"
import { Minus, Plus } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { createCheckin } from "@/app/actions/checkin"
import { upsertTodayCheckin } from "@/lib/dataStore"
import { cn } from "@/lib/utils"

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
const SCALE = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]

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

// 1-10 answer as a radio group: one tab stop, arrow keys move and select (like a native radio group).
function ScaleGroup({
  label,
  value,
  low,
  high,
  onChange,
}: {
  label: string
  value: number | null
  low: string
  high: string
  onChange: (n: number) => void
}) {
  const buttons = useRef<Array<HTMLButtonElement | null>>([])
  const tabStop = value ?? 1

  function handleKeyDown(e: React.KeyboardEvent, n: number) {
    let next: number
    switch (e.key) {
      case "ArrowRight":
      case "ArrowDown":
        next = n === SCALE.length ? 1 : n + 1
        break
      case "ArrowLeft":
      case "ArrowUp":
        next = n === 1 ? SCALE.length : n - 1
        break
      case "Home":
        next = 1
        break
      case "End":
        next = SCALE.length
        break
      default:
        return
    }
    e.preventDefault()
    onChange(next)
    buttons.current[next - 1]?.focus()
  }

  return (
    <div>
      <div role="radiogroup" aria-label={label} className="grid grid-cols-5 gap-2 sm:grid-cols-10">
        {SCALE.map(n => {
          const selected = value === n
          return (
            <button
              key={n}
              ref={el => {
                buttons.current[n - 1] = el
              }}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={`${n} out of 10`}
              tabIndex={n === tabStop ? 0 : -1}
              onClick={() => onChange(n)}
              onKeyDown={e => handleKeyDown(e, n)}
              className={cn(
                "h-12 rounded-md border text-base tabular-nums transition-colors",
                focusRing,
                selected
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-input text-foreground hover:bg-muted"
              )}
            >
              {n}
            </button>
          )
        })}
      </div>
      <div className="mt-3 flex justify-between text-xs text-muted-foreground" aria-hidden="true">
        <span>1 · {low}</span>
        <span>10 · {high}</span>
      </div>
    </div>
  )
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
  onSaved: (values: Required<CheckinData>) => void
  onCancel: () => void
}) {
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
    try {
      const guest = process.env.NEXT_PUBLIC_AUTH_DISABLED === "true"
      if (guest) {
        upsertTodayCheckin({
          mood: Number(mood),
          energy: Number(energy),
          stress: Number(stress),
          sleepHours: Number(sleep_hours),
        })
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
      }
      toast.success("Check-in saved!")
      onSaved({ mood, energy, stress, sleep_hours })
    } catch {
      toast.error("Could not save your check-in. Please try again.")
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
            "rounded-sm font-serif text-3xl leading-tight tracking-tight sm:text-4xl",
            "focus-visible:outline-1 focus-visible:outline-offset-4 focus-visible:outline-input"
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
            <ScaleGroup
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
              <span key={s.key} className={cn("h-[3px] w-5", i <= step ? "bg-clay" : "bg-muted")} />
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

function summaryLine(values: CheckinData) {
  const part = (label: string, value: number | null | undefined, suffix = "") =>
    `${label} ${value == null ? "—" : `${formatHours(Number(value))}${suffix}`}`
  return [
    part("mood", values.mood),
    part("energy", values.energy),
    part("stress", values.stress),
    part("sleep", values.sleep_hours, "h"),
  ].join(" · ")
}

// Today's check-in. Not done yet: a large, gentle one-question-at-a-time flow.
// Done: one quiet line with an "Update" link that reopens the flow prefilled.
export function CheckinCard({
  current,
  onSaved,
}: {
  current: CheckinData | null
  onSaved?: (values: Required<CheckinData>) => void
}) {
  const [editing, setEditing] = useState(false)
  const summaryRef = useRef<HTMLParagraphElement>(null)
  const updateRef = useRef<HTMLButtonElement>(null)
  const pendingFocus = useRef<"summary" | "update" | null>(null)

  // Put focus back somewhere sensible once the flow closes (its own controls are gone).
  useEffect(() => {
    if (editing || pendingFocus.current === null) return
    const target = pendingFocus.current === "summary" ? summaryRef.current : updateRef.current
    pendingFocus.current = null
    target?.focus()
  }, [editing, current])

  const showFlow = current === null || editing

  return (
    <section aria-labelledby="checkin-heading">
      <h2 id="checkin-heading" className="section-label font-sans font-normal">
        Check-in
      </h2>
      {showFlow ? (
        <div className="mt-6">
          <CheckinFlow
            initial={current}
            focusOnMount={editing}
            onSaved={values => {
              pendingFocus.current = "summary"
              setEditing(false)
              onSaved?.(values)
            }}
            onCancel={() => {
              pendingFocus.current = "update"
              setEditing(false)
            }}
          />
        </div>
      ) : (
        <div className="mt-2 flex flex-wrap items-center gap-x-4">
          <p
            ref={summaryRef}
            tabIndex={-1}
            className="rounded-sm text-[15px] tabular-nums focus-visible:outline-1 focus-visible:outline-offset-4 focus-visible:outline-input"
          >
            Today: {summaryLine(current)}
          </p>
          <Button
            ref={updateRef}
            type="button"
            variant="link"
            className="h-11 px-1"
            onClick={() => setEditing(true)}
          >
            Update<span className="sr-only"> today&apos;s check-in</span>
          </Button>
        </div>
      )}
    </section>
  )
}
