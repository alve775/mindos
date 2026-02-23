
import { createClient } from "@/utils/supabase/server"
import { FocusTimer } from "@/components/focus/timer"
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
import { format } from "date-fns"

export default async function FocusPage() {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    
    if (!user) return <div>Please login</div>

    // Fetch tasks for dropdown
    const { data: tasks } = await supabase
        .from("tasks")
        .select("id, title")
        .eq("user_id", user.id)
        .eq("status", "todo")

    // Fetch history
    const { data: history } = await supabase
        .from("focus_sessions")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(10)

    return (
        <div className="space-y-6 max-w-4xl mx-auto">
            <h1 className="text-3xl font-bold">Focus Timer</h1>
            
            <FocusTimer tasks={tasks || []} />
            
            <Card>
                <CardHeader>
                    <CardTitle>Recent Sessions</CardTitle>
                </CardHeader>
                <CardContent>
                    <div className="space-y-4">
                        {history?.map(session => (
                            <div key={session.id} className="flex justify-between items-center border-b pb-2">
                                <div>
                                    <div className="font-medium">
                                        {format(new Date(session.start_time), "MMM d, h:mm a")} 
                                        {" - "}
                                        {format(new Date(session.end_time), "h:mm a")}
                                    </div>
                                    <div className="text-sm text-muted-foreground">
                                        {session.actual_minutes}m focus • {session.perceived_focus}/10 focus rating
                                    </div>
                                </div>
                                <div className="text-sm">
                                    {session.notes && <span className="text-muted-foreground mr-2">{session.notes}</span>}
                                </div>
                            </div>
                        ))}
                    </div>
                </CardContent>
            </Card>
        </div>
    )
}
