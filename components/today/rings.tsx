// Fitness-style rings: focus (outer), calm, sleep (inner). Values are always shown as text below.
const RINGS = [
  { key: "focus", r: 86, color: "--hero-focus", label: "Focus" },
  { key: "calm", r: 66, color: "--hero-calm", label: "Calm" },
  { key: "sleep", r: 46, color: "--hero-sleep", label: "Sleep" },
] as const

export function Rings({ values, labels }: {
  values: { focus: number; calm: number | null; sleep: number | null }
  labels: { focus: string; calm: string; sleep: string }
}) {
  return (
    <figure className="today-rings grid justify-items-center gap-4">
      <svg viewBox="0 0 200 200" className="size-60 drop-shadow-[0_20px_40px_rgba(0,0,0,0.3)] sm:size-[300px]" role="img"
        aria-label={`Focus ${labels.focus}, calm ${labels.calm}, sleep ${labels.sleep}`}>
        {RINGS.map(({ key, r, color }) => {
          const full = 2 * Math.PI * r
          const value = values[key] ?? 0
          return (
            <g key={key} transform="rotate(-90 100 100)">
              <circle cx="100" cy="100" r={r} fill="none" strokeWidth="16" style={{ stroke: `var(${color})`, opacity: 0.18 }} />
              {value > 0 && (
                <circle cx="100" cy="100" r={r} fill="none" strokeWidth="16" strokeLinecap="round"
                  className="animate-ring-in"
                  style={{ stroke: `var(${color})`, strokeDasharray: full, strokeDashoffset: full * (1 - value), ["--ring-full" as string]: full }} />
              )}
            </g>
          )
        })}
      </svg>
      <figcaption className="flex gap-6 text-[13px] text-muted-foreground">
        {RINGS.map(({ key, color, label }) => (
          <div key={key}>
            <span aria-hidden="true" className="mr-1.5 inline-block size-2 rounded-full" style={{ background: `var(${color})` }} />
            {label}
            <b className="block text-[17px] font-semibold text-foreground">{labels[key]}</b>
          </div>
        ))}
      </figcaption>
    </figure>
  )
}
