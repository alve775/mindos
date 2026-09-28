"use server"

import { createClient } from "@/utils/supabase/server"
import { revalidatePath } from "next/cache"
import { recomputeDailyMetrics } from "@/lib/cognitive"
import { getUserTimeZone } from "@/lib/timezone-server"
import { localDateString } from "@/lib/timezone"

type FocusSessionPayload = {
    task_id?: string | null
    start_time: string
    end_time: string
    planned_minutes: number
    actual_minutes: number
    distraction_count: number
    perceived_difficulty: number
    perceived_focus: number
    break_count: number
    notes?: string | null
}

export async function createFocusSession(data: FocusSessionPayload) {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) return { error: "Unauthorized" }
    
    // We expect data to basically be the completed session data
    // { start_time, end_time, planned_minutes, actual_minutes, ... }
    
    // Validate
    // Use schema if possible, but data here is from client timer state
    
    const { error } = await supabase.from("focus_sessions").insert({
        user_id: user.id,
        task_id: data.task_id || null,
        start_time: data.start_time,
        end_time: data.end_time,
        planned_minutes: data.planned_minutes,
        actual_minutes: data.actual_minutes,
        distraction_count: data.distraction_count,
        perceived_difficulty: data.perceived_difficulty,
        perceived_focus: data.perceived_focus,
        break_count: data.break_count,
        notes: data.notes
    })

    if (error) return { error: error.message }

    // Trigger recompute for the date of the session
    const timeZone = await getUserTimeZone()
    const date = localDateString(timeZone, new Date(data.start_time))
    await recomputeDailyMetrics(user.id, date, timeZone)

    revalidatePath("/")
    revalidatePath("/focus")
    revalidatePath("/insights")
    return { success: true }
}
