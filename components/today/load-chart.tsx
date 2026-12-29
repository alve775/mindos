"use client"

import { useId } from "react"
import { format, parseISO } from "date-fns"
import type { WeekPoint } from "@/lib/day-state"

// Each continuous run gets its own line/fill. Missing days leave an actual gap.
export function LoadChart({ week }: { week: WeekPoint[] }) {
  const gradientId = `load-fill-${useId().replace(/:/g, "")}`
  type Point = { date: string; x: number; y: number }
  const segments: Point[][] = []
  let run: Point[] = []
  week.forEach((p, i) => {
    if (p.load == null) {
      if (run.length) segments.push(run)
      run = []
    } else {
      run.push({ date: p.date, x: (i / Math.max(week.length - 1, 1)) * 100, y: 100 - p.load })
    }
  })
  if (run.length) segments.push(run)
  const points = segments.flat()
  const last = points.find(p => p.date === week[week.length - 1]?.date)
  const label = week.map(p => `${p.date}: ${p.load ?? "no data"}`).join(", ")
  return (
    <div>
      <div className="relative mt-4 h-[150px]">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="size-full overflow-visible" role="img" aria-label={`Load, last 7 days: ${label}`}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--load)" stopOpacity="0.45" />
              <stop offset="1" stopColor="var(--load)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[25, 50, 75].map(y => <line key={y} x1="0" x2="100" y1={y} y2={y} stroke="var(--edge)" vectorEffect="non-scaling-stroke" />)}
          {segments.filter(segment => segment.length > 1).map(segment => {
            const line = segment.map(({ x, y }, i) => `${i ? "L" : "M"}${x},${y}`).join(" ")
            return (
              <g key={segment[0].date}>
                <path d={`${line} L${segment[segment.length - 1].x},100 L${segment[0].x},100 Z`} fill={`url(#${gradientId})`} />
                <path d={line} fill="none" stroke="var(--load)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
              </g>
            )
          })}
        </svg>
        {points.map(point => (
          <span key={point.date} data-load-point={point.date} aria-hidden="true"
            className="absolute size-2 rounded-full bg-load"
            style={{ left: `calc(${point.x}% - 4px)`, top: `calc(${point.y}% - 4px)` }} />
        ))}
        {last && (
          <span aria-hidden="true" className="absolute size-3.5 rounded-full bg-load"
            style={{ left: `calc(${last.x}% - 7px)`, top: `calc(${last.y}% - 7px)`, boxShadow: "0 0 0 4px var(--page), 0 0 20px var(--load)" }} />
        )}
      </div>
      <div className="mt-2 grid grid-cols-7 text-xs text-[var(--text-3)]" aria-hidden="true">
        {week.map((p, i) => (
          <span key={p.date} className={i === 0 ? "text-left" : i === 6 ? "text-right font-semibold text-foreground" : "text-center"}>
            {i === 6 ? "Today" : format(parseISO(p.date), "EEE")}
          </span>
        ))}
      </div>
    </div>
  )
}
