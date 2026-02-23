"use server"

import { createClient } from "@/utils/supabase/server"
import { redirect } from "next/navigation"

export async function downloadUserData() {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) return { error: "Unauthorized" }

    // Fetch all table data
    const { data: checkins } = await supabase.from("daily_checkins").select("*").eq("user_id", user.id)
    const { data: journals } = await supabase.from("journal_entries").select("*").eq("user_id", user.id)
    const { data: tasks } = await supabase.from("tasks").select("*").eq("user_id", user.id)
    const { data: sessions } = await supabase.from("focus_sessions").select("*").eq("user_id", user.id)
    const { data: metrics } = await supabase.from("computed_daily_metrics").select("*").eq("user_id", user.id)

    return {
        data: {
            checkins,
            journals,
            tasks,
            focus_sessions: sessions,
            metrics
        }
    }
}

export async function deleteAccount() {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) return { error: "Unauthorized" }

    // Delete rows from all tables
    // Due to Cascade delete on user_id, we can't delete the Auth user directly via client usually (requires service role).
    // Requirement: "if full auth deletion isn’t possible from client, implement “delete my data”: deletes user rows from app tables"
    // Since we set up FKs with "on delete cascade" referencing auth.users, deleting the auth user would be ideal.
    // But we can only delete auth user with service role.
    // The requirement says: "deletes user rows from app tables, signs user out"
    
    // We can delete from tables manually one by one (or RLS allows delete).
    await supabase.from("daily_checkins").delete().eq("user_id", user.id)
    await supabase.from("journal_entries").delete().eq("user_id", user.id)
    await supabase.from("tasks").delete().eq("user_id", user.id)
    // Dependencies might cascade but explicit is fine
    await supabase.from("focus_sessions").delete().eq("user_id", user.id)
    await supabase.from("computed_daily_metrics").delete().eq("user_id", user.id)

    await supabase.auth.signOut()

    return { success: true }
}
