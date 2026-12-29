import { format, parseISO } from "date-fns"
import type { WeekPoint } from "@/lib/day-state"

export function SleepBars({ week }: { week: WeekPoint[] }) {
  return (
    <div role="img" aria-label={`Sleep, last 7 days: ${week.map(p => `${p.date}: ${p.sleep == null ? "no data" : `${p.sleep} hours`}`).join(", ")}`}>
      <div className="mt-4 grid h-24 grid-cols-7 items-end gap-2" aria-hidden="true">
        {week.map((p, i) => (
          <div key={p.date} className="flex h-full items-end">
            {p.sleep != null && (
              <span data-sleep-bar={p.date} className="w-full rounded-md"
                style={{
                  height: `${Math.min(Math.max(p.sleep / 9, 0), 1) * 100}%`,
                  background: "var(--sleep)",
                  opacity: 1,
                  boxShadow: i === week.length - 1 ? "0 0 24px color-mix(in srgb, var(--sleep) 50%, transparent)" : undefined,
                }} />
            )}
          </div>
        ))}
      </div>
      <div className="mt-2 grid grid-cols-7 gap-2 text-center text-xs text-[var(--text-3)]" aria-hidden="true">
        {week.map((p, i) => <span key={p.date}>{i === week.length - 1 ? "Today" : format(parseISO(p.date), "EEEEE")}</span>)}
      </div>
    </div>
  )
}
