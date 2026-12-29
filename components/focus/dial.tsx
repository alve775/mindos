"use client"

import { useId, type CSSProperties } from "react"

// Remaining time starts with a full arc, so the entrance is visible even at 0% elapsed.
export function Dial({ percent, time, caption, label }: { percent: number; time: string; caption: string; label: string }) {
  const id = useId()
  const gradient = `dial-${id}`
  const glow = `dial-glow-${id}`
  const full = 2 * Math.PI * 88
  const elapsed = Number.isFinite(percent) ? Math.min(100, Math.max(0, percent)) : 0
  const arcStyle = {
    strokeDasharray: full,
    strokeDashoffset: full * elapsed / 100,
    "--ring-full": full,
    // Do not let the animation hold its first final value over later countdown ticks.
    animationFillMode: "none",
  } as CSSProperties
  return (
    <div className="relative mx-auto mt-7 aspect-square w-full max-w-[360px]">
      <svg viewBox="0 0 200 200" className="size-full -rotate-90" aria-hidden="true">
        <defs>
          <linearGradient id={gradient} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="var(--sleep)" />
            <stop offset="1" stopColor="var(--focus)" />
          </linearGradient>
          <filter id={glow} x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="4" /></filter>
        </defs>
        <circle cx="100" cy="100" r="88" fill="none" stroke="var(--muted)" strokeWidth="10" />
        <circle className="animate-ring-in" cx="100" cy="100" r="88" fill="none" stroke={`url(#${gradient})`} strokeWidth="10" strokeLinecap="round" style={arcStyle} filter={`url(#${glow})`} opacity={elapsed === 100 ? 0 : 0.7} />
        <circle className="animate-ring-in" cx="100" cy="100" r="88" fill="none" stroke={`url(#${gradient})`} strokeWidth="10" strokeLinecap="round" style={arcStyle} opacity={elapsed === 100 ? 0 : 1} />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div className="w-[76%] min-w-0">
          <div role="timer" aria-live="off" aria-label={`${label} time remaining`} className={`font-light tabular-nums leading-none tracking-[-0.05em] ${time.length > 5 ? "text-[clamp(40px,12vw,56px)] sm:text-[72px]" : "text-[clamp(52px,15vw,68px)] sm:text-[88px]"}`}>{time}</div>
          <div className="mx-auto mt-2.5 max-w-full truncate text-sm text-muted-foreground sm:text-base" title={caption}>{caption}</div>
        </div>
      </div>
    </div>
  )
}
