"use client"

import { useRef } from "react"
import { cn } from "@/lib/utils"

const SCALE = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]

const TONE = {
  load: "bg-load text-[#170806] shadow-[0_6px_18px_color-mix(in_srgb,var(--load)_40%,transparent)]",
  focus: "bg-focus text-[#04131a] shadow-[0_6px_18px_color-mix(in_srgb,var(--focus)_40%,transparent)]",
  mood: "bg-mood text-[#1a1203] shadow-[0_6px_18px_color-mix(in_srgb,var(--mood)_40%,transparent)]",
} as const

// 1-10 answer as a radio group, shared by the check-in and the session rating so both look and
// behave the same. One tab stop; arrow keys move and select like a native radio group
// (Right/Down = next, Left/Up = previous, wrapping), Home/End jump to the ends.
export function ScalePicker({
  label,
  value,
  low,
  high,
  onChange,
  tone = "focus",
}: {
  label: string
  value: number | null
  low: string
  high: string
  onChange: (n: number) => void
  tone?: "load" | "focus" | "mood"
}) {
  const buttons = useRef<Array<HTMLButtonElement | null>>([])
  const tabStop = value ?? 1
  const last = SCALE.length

  function handleKeyDown(e: React.KeyboardEvent, n: number) {
    const next =
      e.key === "ArrowRight" || e.key === "ArrowDown" ? (n === last ? 1 : n + 1)
      : e.key === "ArrowLeft" || e.key === "ArrowUp" ? (n === 1 ? last : n - 1)
      : e.key === "Home" ? 1
      : e.key === "End" ? last
      : null
    if (next === null) return
    e.preventDefault()
    onChange(next)
    buttons.current[next - 1]?.focus()
  }

  return (
    <div className="scale-picker">
      <div role="radiogroup" aria-label={label} className="scale-picker-grid">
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
                "h-11 min-w-11 rounded-xl text-base font-semibold tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)]",
                selected ? TONE[tone] : "bg-muted text-muted-foreground hover:text-foreground"
              )}
            >
              {n}
            </button>
          )
        })}
      </div>
      <div className="mt-3 flex justify-between text-xs text-muted-foreground">
        <span>{low}</span>
        <span>{high}</span>
      </div>
    </div>
  )
}
