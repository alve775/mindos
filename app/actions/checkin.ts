"use server"

import { createClient } from "@/utils/supabase/server"
import { revalidatePath } from "next/cache"
import { checkinSchema } from "@/lib/validations"
import { recomputeDailyMetrics } from "@/lib/cognitive"
import { getUserTimeZone } from "@/lib/timezone-server"
import { localDateString } from "@/lib/timezone"

export async function createCheckin(formData: FormData) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  
  if (!user) {
    return { error: "Unauthorized" }
  }

  const rawData = {
    mood: formData.get("mood"),
    stress: formData.get("stress"),
    energy: formData.get("energy"),
    sleep_hours: formData.get("sleep_hours"),
    anxiety: formData.get("anxiety") ?? undefined,
    tags: formData.get("tags") ?? undefined,
  }

  const parsed = checkinSchema.safeParse(rawData)
  if (!parsed.success) {
    return { error: parsed.error.message }
  }

  const timeZone = await getUserTimeZone()
  const date = localDateString(timeZone)
  
  // Transform tags to array if string
  const tagsArray = parsed.data.tags 
    ? parsed.data.tags.split(",").map(t => t.trim()).filter(Boolean) 
    : []

  const { error } = await supabase.from("daily_checkins").upsert({
    user_id: user.id,
    date,
    mood: parsed.data.mood,
    stress: parsed.data.stress,
    energy: parsed.data.energy,
    sleep_hours: parsed.data.sleep_hours,
    anxiety: parsed.data.anxiety || null,
    tags: tagsArray
  }, { onConflict: 'user_id, date' })

  if (error) {
    return { error: error.message }
  }

  // Recompute metrics
  const metrics = await recomputeDailyMetrics(user.id, date, timeZone)

  revalidatePath("/")
  revalidatePath("/insights")
  return metrics.success
    ? { success: true }
    : { success: true, warning: `Check-in saved. ${metrics.error} The score may be out of date.`, metricsDate: date }
}
