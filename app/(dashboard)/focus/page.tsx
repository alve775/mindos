
import { createClient } from "@/utils/supabase/server"
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
import { format } from "date-fns"
import { FocusTimer } from "@/components/focus/timer"
import { FocusHistory } from "@/components/focus/focus-history"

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

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <h1 className="text-3xl font-bold">Focus Timer</h1>

      <FocusTimer tasks={tasks || []} autoStart={autostart === "1"} />

      {authDisabled ? (
        <FocusHistory />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Recent Sessions</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {history?.map((session) => (
                <div
                  key={session.id}
                  className="flex justify-between items-center border-b pb-2"
                >
                  <div>
                    <div className="font-medium">
                      {format(
                        new Date(session.start_time),
                        "MMM d, h:mm a"
                      )}
                      {" - "}
                      {format(new Date(session.end_time), "h:mm a")}
                    </div>
                    <div className="text-sm text-muted-foreground">
                      {session.actual_minutes}m focus •{" "}
                      {session.perceived_focus}/10 focus rating
                    </div>
                  </div>
                  <div className="text-sm">
                    {session.notes && (
                      <span className="text-muted-foreground mr-2">
                        {session.notes}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
