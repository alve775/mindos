"use client"

import { useId, useState, type KeyboardEvent } from "react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

const SCALE = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]

function ScaleRow({
  label,
  low,
  high,
  value,
  onChange,
}: {
  label: string
  low: string
  high: string
  value: number | null
  onChange: (n: number) => void
}) {
  // A radiogroup is one tab stop: Tab lands on the selected value (or 1), arrow keys move and select.
  function handleKeyDown(e: KeyboardEvent<HTMLButtonElement>, n: number) {
    const last = SCALE[SCALE.length - 1]
    const next =
      e.key === "ArrowRight" || e.key === "ArrowUp" ? (n === last ? 1 : n + 1)
      : e.key === "ArrowLeft" || e.key === "ArrowDown" ? (n === 1 ? last : n - 1)
      : e.key === "Home" ? 1
      : e.key === "End" ? last
      : null
    if (next === null) return
    e.preventDefault()
    onChange(next)
    e.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>("button")[next - 1]?.focus()
  }

  return (
    <div className="space-y-2">
      <p className="text-sm">{label}</p>
      <div role="radiogroup" aria-label={label} className="grid grid-cols-10 gap-1">
        {SCALE.map(n => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={`${n} out of 10`}
            tabIndex={value === n || (value === null && n === 1) ? 0 : -1}
            onClick={() => onChange(n)}
            onKeyDown={e => handleKeyDown(e, n)}
            className={cn(
              "h-11 rounded-md text-sm tabular-nums ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
              value === n
                ? "bg-primary text-primary-foreground"
                : "bg-muted text-foreground hover:bg-border"
            )}
          >
            {n}
          </button>
        ))}
      </div>
      <div className="flex justify-between text-xs text-muted-foreground">
        <span>{low}</span>
        <span>{high}</span>
      </div>
    </div>
  )
}

// Shown after a focus session ends. The session is already saved; rating it is optional.
// `ready` is false while a signed-in session is still being saved (there's no id to rate yet).
export function SessionRating({
  ready,
  saving,
  onSave,
  onSkip,
}: {
  ready: boolean
  saving: boolean
  onSave: (ratings: { difficulty: number; focus: number }) => void
  onSkip: () => void
}) {
  const [difficulty, setDifficulty] = useState<number | null>(null)
  const [focus, setFocus] = useState<number | null>(null)
  const canSave = ready && !saving && difficulty !== null && focus !== null

  const headingId = useId()

  return (
    <section aria-labelledby={headingId} className="animate-fade-in-up space-y-6 border-t pt-8">
      <div>
        <h2 id={headingId} className="text-xl">
          How did that session go?
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Your ratings shape today&apos;s cognitive load score.
        </p>
      </div>

      <ScaleRow label="How difficult was the work?" low="Easy" high="Very hard" value={difficulty} onChange={setDifficulty} />
      <ScaleRow label="How focused were you?" low="Scattered" high="Deep focus" value={focus} onChange={setFocus} />

      <div className="flex items-center gap-4">
        <Button
          size="lg"
          disabled={!canSave}
          onClick={() => difficulty !== null && focus !== null && onSave({ difficulty, focus })}
        >
          {saving ? "Saving…" : ready ? "Save rating" : "Saving session…"}
        </Button>
        <Button variant="link" onClick={onSkip} disabled={saving}>
          Skip
        </Button>
      </div>
    </section>
  )
}
