"use client"

import { useId, useState } from "react"
import { Button } from "@/components/ui/button"
import { ScalePicker } from "@/components/ui/scale-picker"

// A rating question with its 1-10 picker; the question stays visible above the scale.
function ScaleRow(props: { label: string; low: string; high: string; value: number | null; onChange: (n: number) => void; tone: "load" | "focus" }) {
  return (
    <div className="space-y-3 [&_[role=radiogroup]]:grid-cols-5">
      <p className="text-sm">{props.label}</p>
      <ScalePicker {...props} />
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
    <section aria-labelledby={headingId} className="panel space-y-6 p-6">
      <div>
        <h2 id={headingId} className="text-xl">
          How did that session go?
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Your ratings shape today&apos;s cognitive load score.
        </p>
      </div>

      <ScaleRow tone="load" label="How difficult was the work?" low="Easy" high="Very hard" value={difficulty} onChange={setDifficulty} />
      <ScaleRow tone="focus" label="How focused were you?" low="Scattered" high="Deep focus" value={focus} onChange={setFocus} />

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
