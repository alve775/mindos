"use server"

import { z } from "zod"
import { revalidatePath } from "next/cache"
import { createClient } from "@/utils/supabase/server"
import { recomputeDailyMetrics } from "@/lib/cognitive"
import { getUserTimeZone } from "@/lib/timezone-server"

// Retry only the derived score: the check-in or session has already been saved.
export async function retryDailyMetrics(date: string) {
  if (!z.iso.date().safeParse(date).success) return { error: "Invalid score date" }
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: "Unauthorized" }

  const result = await recomputeDailyMetrics(user.id, date, await getUserTimeZone())
  if (!result.success) return { error: result.error }

  revalidatePath("/")
  revalidatePath("/focus")
  revalidatePath("/insights")
  return { success: true }
}
