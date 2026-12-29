"use client"

import { useSyncExternalStore } from "react"
import { listSessions, subscribe } from "@/lib/dataStore"
import type { FocusSession } from "@/lib/dataStore"
import { format } from "date-fns"

const EMPTY: FocusSession[] = []

const TYPE_LABELS = { focus: "Focus", short: "Short break", long: "Long break" } as const

// One row of the history, already formatted for display. Guest (localStorage) and signed-in
// (Supabase) sessions are both mapped to this shape so the two lists look identical. The date is
// formatted by the caller: the signed-in page formats it on the server, so it must not be
// re-formatted here in the browser's timezone.
export type HistoryRow = {
  id: string
  when: string
  minutes: number
  type: keyof typeof TYPE_LABELS
  distractions: number
  done: boolean
  focus?: number | null
  difficulty?: number | null
  notes?: string | null
}

// Shared glass history for guest and signed-in sessions.
export function SessionHistory({ rows }: { rows: HistoryRow[] }) {
  return (
    <section aria-labelledby="recent-sessions-heading" className="panel px-6 py-5">
      <h2 id="recent-sessions-heading" className="section-label font-sans">
        Recent sessions
      </h2>

      {rows.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">
          No sessions yet. Start a focus session and it will show up here.
        </p>
      ) : (
        <ul className="mt-4 space-y-1">
          {rows.map(row => {
            const rated = row.focus != null && row.difficulty != null
            const details = [
              `${row.minutes} min`,
              TYPE_LABELS[row.type],
              row.distractions > 0 ? `${row.distractions} ${row.distractions === 1 ? "distraction" : "distractions"}` : null,
              rated
                ? `focus ${row.focus}/10 and difficulty ${row.difficulty}/10`
                : row.done && row.type === "focus"
                  ? "not rated"
                  : null,
            ].filter((detail): detail is string => detail !== null)

            return (
              <li key={row.id} className="flex flex-wrap items-start justify-between gap-3 rounded-[14px] px-3.5 py-3 text-sm hover:bg-panel">
                <div className="min-w-0 flex-1 basis-52">
                  {/* Each fact stays whole with its comma; the line only breaks between facts */}
                  <p>
                    <span className="whitespace-nowrap">{row.when}{details.length > 0 && ","}</span>
                    {details.map((detail, i) => (
                      <span key={detail} className="text-muted-foreground">
                        {" "}
                        <span className="whitespace-nowrap">{detail}{i < details.length - 1 && ","}</span>
                      </span>
                    ))}
                  </p>
                  {row.notes && (
                    <p className="mt-1 line-clamp-2 break-words text-muted-foreground">{row.notes}</p>
                  )}
                </div>
                <span className="shrink-0 rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground">{row.done ? "Done" : "In progress"}</span>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

// Guest mode: history comes from localStorage, so it is read in the browser.
export function FocusHistory() {
  const sessions = useSyncExternalStore(subscribe, listSessions, () => EMPTY)
  const rows: HistoryRow[] = sessions.slice(0, 10).map(session => ({
    id: session.id,
    when: format(new Date(session.startTime), "MMM d, h:mm a"),
    minutes: session.durationMinutes,
    type: session.type,
    distractions: session.distractions ?? 0,
    done: Boolean(session.endTime),
    focus: session.perceivedFocus,
    difficulty: session.perceivedDifficulty,
    notes: session.notes,
  }))

  return <SessionHistory rows={rows} />
}
