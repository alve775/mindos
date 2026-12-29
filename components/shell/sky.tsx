// The band of sky behind the top of every page. Colours come from html[data-phase] / [data-day] tokens.
export function Sky({ className = "h-[560px]" }: { className?: string }) {
  return (
    <div aria-hidden="true" className={`pointer-events-none absolute inset-x-0 top-0 overflow-hidden ${className}`}>
      <div
        className="absolute inset-0"
        style={{ background: "linear-gradient(180deg, var(--sky-1) 0%, var(--sky-2) 52%, var(--sky-3) 80%, var(--page) 100%)" }}
      />
      <div className="absolute inset-0" style={{ background: "linear-gradient(180deg, transparent 20%, var(--page) 100%)" }} />
      <div
        className="sky-sun absolute -right-36 -top-36 size-60 md:right-[6%] md:top-[60px] rounded-full blur-md"
        style={{ background: "radial-gradient(circle, var(--sun), transparent 65%)" }}
      />
      <div
        className="absolute inset-0 opacity-[0.08] mix-blend-overlay"
        // Grain fades out with the sky so the band has no visible bottom edge
        style={{ maskImage: "linear-gradient(180deg, black 55%, transparent 100%)", backgroundImage: "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='140' height='140'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>\")" }}
      />
    </div>
  )
}
