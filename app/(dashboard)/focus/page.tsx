import { isGuestMode } from "@/lib/auth-mode-server"
import { createClient } from "@/utils/supabase/server"
import { format } from "date-fns"
import { redirect } from "next/navigation"
import { FocusTimer } from "@/components/focus/timer"
import { FocusHistory, SessionHistory, type HistoryRow } from "@/components/focus/focus-history"
import { parseMinutesOverride } from "@/lib/day-state"

export const metadata = {
  title: "Focus — MindOS",
  description: "Start a Pomodoro focus session, track distractions, and rate your concentration.",
}

export default async function FocusPage({
  searchParams,
}: {
  searchParams: Promise<{ autostart?: string | string[]; minutes?: string | string[] }>
}) {
  const { autostart, minutes } = await searchParams
  const minutesOverride = parseMinutesOverride(typeof minutes === "string" ? minutes : undefined)
  if (isGuestMode()) {
    return (
      <FocusTimer
        tasks={[]}
        autoStart={autostart === "1"}
        minutesOverride={minutesOverride}
        heading={<h1 className="text-[34px] sm:text-[44px]">Focus</h1>}
        history={<FocusHistory />}
      />
    )
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect("/login")

  const { data: tasks } = await supabase
    .from("tasks")
    .select("id, title")
    .eq("user_id", user.id)
    .eq("status", "todo")

  const { data: history } = await supabase
    .from("focus_sessions")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(10)

  // Signed-in sessions are only saved once they finish, and only focus sessions are saved
  const rows: HistoryRow[] = (history ?? []).map((session) => ({
    id: session.id,
    when: format(new Date(session.start_time), "MMM d, h:mm a"),
    minutes: session.actual_minutes,
    type: "focus",
    distractions: session.distraction_count ?? 0,
    done: Boolean(session.end_time),
    focus: session.perceived_focus,
    difficulty: session.perceived_difficulty,
    notes: session.notes,
  }))

  return (
    <FocusTimer
      tasks={tasks || []}
      autoStart={autostart === "1"}
      minutesOverride={minutesOverride}
      heading={<h1 className="text-[34px] sm:text-[44px]">Focus</h1>}
      history={<SessionHistory rows={rows} />}
    />
  )
}
