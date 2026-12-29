import { cn } from "@/lib/utils"

// One glass widget with a coloured dot naming the kind of data it shows.
// `action` sits at the right end of the title row (e.g. an "All tasks" link).
export function Widget({ title, dot, sub, action, className, children }: {
  title: string; dot: string; sub?: string; action?: React.ReactNode; className?: string; children: React.ReactNode
}) {
  return (
    <section aria-label={title} className={cn("panel px-6 py-5", className)}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-[15px]">
          <span aria-hidden="true" className="size-2 rounded-full" style={{ background: `var(${dot})` }} />
          {title}
        </h2>
        {action && <div className="-my-3 shrink-0">{action}</div>}
      </div>
      {sub && <p className="mt-0.5 text-[13px] text-[var(--text-3)]">{sub}</p>}
      {children}
    </section>
  )
}
