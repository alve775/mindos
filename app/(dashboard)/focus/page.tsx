
import { createClient } from "@/utils/supabase/server"
import { format } from "date-fns"
import { FocusTimer } from "@/components/focus/timer"
import { FocusHistory, SessionHistory, type HistoryRow } from "@/components/focus/focus-history"

export default async function FocusPage({
  searchParams,
}: {
  searchParams: Promise<{ autostart?: string }>
}) {
  const { autostart } = await searchParams
  const authDisabled =
    process.env.AUTH_DISABLED === "true" ||
    process.env.NEXT_PUBLIC_AUTH_DISABLED === "true"
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user && !authDisabled) return <div>Please login</div>

  const { data: tasks } = user
    ? await supabase
        .from("tasks")
        .select("id, title")
        .eq("user_id", user.id)
        .eq("status", "todo")
    : { data: [] }

  const { data: history } = user
    ? await supabase
        .from("focus_sessions")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(10)
    : { data: [] }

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
      heading={<h1 className="text-3xl">Focus</h1>}
      history={authDisabled ? <FocusHistory /> : <SessionHistory rows={rows} />}
    />
  )
}
