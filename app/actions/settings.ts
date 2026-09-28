"use server"

import { createClient } from "@/utils/supabase/server"
import { revalidatePath } from "next/cache"
import { z } from "zod"

const profileSchema = z.object({
    full_name: z.string().trim().max(100),
})

export async function updateProfile(fullName: string) {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) return { error: "Unauthorized" }

    const parsed = profileSchema.safeParse({ full_name: fullName })
    if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid name" }

    const { error } = await supabase.from("users")
        .update({ full_name: parsed.data.full_name || null, updated_at: new Date().toISOString() })
        .eq("id", user.id)

    if (error) return { error: error.message }

    revalidatePath("/", "layout")
    return { success: true }
}

export async function downloadUserData() {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) return { error: "Unauthorized" }

    const [profile, checkins, journals, tasks, sessions, metrics] = await Promise.all([
        supabase.from("users").select("*").eq("id", user.id).maybeSingle(),
        supabase.from("daily_checkins").select("*").eq("user_id", user.id),
        supabase.from("journal_entries").select("*").eq("user_id", user.id),
        supabase.from("tasks").select("*").eq("user_id", user.id),
        supabase.from("focus_sessions").select("*").eq("user_id", user.id),
        supabase.from("computed_daily_metrics").select("*").eq("user_id", user.id),
    ])

    // An export that silently drops a table is worse than a failed export
    const failed = [profile, checkins, journals, tasks, sessions, metrics].find(r => r.error)
    if (failed?.error) return { error: failed.error.message }

    return {
        data: {
            exported_at: new Date().toISOString(),
            profile: profile.data,
            checkins: checkins.data,
            journals: journals.data,
            tasks: tasks.data,
            focus_sessions: sessions.data,
            metrics: metrics.data,
        }
    }
}

// Deletes all of the user's app data and signs them out.
// Deleting the auth user itself needs the service role key, so the (empty) account remains.
export async function deleteAccount() {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) return { error: "Unauthorized" }

    // focus_sessions first: it references tasks
    const tables = ["focus_sessions", "computed_daily_metrics", "daily_checkins", "journal_entries", "tasks"] as const
    for (const table of tables) {
        const { error } = await supabase.from(table).delete().eq("user_id", user.id)
        if (error) return { error: `Failed to delete ${table}: ${error.message}` }
    }

    await supabase.auth.signOut()

    return { success: true }
}
