"use server"

import { createClient } from "@/utils/supabase/server"
import { revalidatePath } from "next/cache"
import { z } from "zod"
import { recomputeDailyMetrics } from "@/lib/cognitive"
import { getUserTimeZone } from "@/lib/timezone-server"
import { localDateString } from "@/lib/timezone"
import { focusSessionCreateSchema, sessionRatingSchema, type SessionRating } from "@/lib/validations"

type FocusSessionPayload = {
    task_id?: string | null
    start_time: string
    end_time: string
    planned_minutes: number
    actual_minutes: number
    distraction_count: number
    break_count: number
    notes?: string | null
}

function revalidateFocusPaths() {
    revalidatePath("/")
    revalidatePath("/focus")
    revalidatePath("/insights")
}

// Saves a finished focus session with no ratings yet (see rateFocusSession).
// Only focus sessions belong here — breaks must not be saved, or they'd count as focus time.
export async function createFocusSession(data: FocusSessionPayload) {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) return { error: "Unauthorized" }

    const parsed = focusSessionCreateSchema.safeParse(data)
    if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid session" }

    const { data: row, error } = await supabase.from("focus_sessions").insert({
        user_id: user.id,
        task_id: parsed.data.task_id ?? null,
        start_time: parsed.data.start_time,
        end_time: parsed.data.end_time,
        planned_minutes: parsed.data.planned_minutes,
        actual_minutes: parsed.data.actual_minutes,
        distraction_count: parsed.data.distraction_count,
        break_count: parsed.data.break_count,
        notes: parsed.data.notes ?? null,
    }).select("id").single()

    if (error) return { error: error.message }

    const timeZone = await getUserTimeZone()
    const date = localDateString(timeZone, new Date(parsed.data.start_time))
    const metrics = await recomputeDailyMetrics(user.id, date, timeZone)

    revalidateFocusPaths()
    return metrics.success
        ? { success: true, id: row.id as string }
        : { success: true, id: row.id as string, warning: `Session saved. ${metrics.error} The score may be out of date.`, metricsDate: date }
}

// Adds the user's difficulty/focus ratings to a saved session and refreshes that day's score
export async function rateFocusSession(id: string, ratings: SessionRating) {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) return { error: "Unauthorized" }

    // Reject malformed ids here so the database never sees them (and never echoes back a raw parse error)
    if (!z.uuid().safeParse(id).success) return { error: "Session not found" }

    const parsed = sessionRatingSchema.safeParse(ratings)
    if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid rating" }

    const { data: session, error } = await supabase.from("focus_sessions")
        .update(parsed.data)
        .eq("id", id).eq("user_id", user.id)
        .select("start_time")
        .maybeSingle()

    if (error) return { error: error.message }
    if (!session) return { error: "Session not found" }

    const timeZone = await getUserTimeZone()
    const date = localDateString(timeZone, new Date(session.start_time))
    const metrics = await recomputeDailyMetrics(user.id, date, timeZone)

    revalidateFocusPaths()
    return metrics.success
        ? { success: true }
        : { success: true, warning: `Rating saved. ${metrics.error} The score may be out of date.`, metricsDate: date }
}
