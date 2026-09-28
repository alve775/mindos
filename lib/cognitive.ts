import { createClient } from "@/utils/supabase/server"
import { computeLoadScore } from "@/lib/cognitive-score"
import { localDayRangeUtc } from "@/lib/timezone"

// Recompute and store the cognitive load score for a user's local calendar day.
// `date` is "YYYY-MM-DD" in `timeZone`; focus sessions are matched by start_time within that local day.
// Missing inputs fall back to baselines: stress 5, sleep 7h, no sessions.
export async function recomputeDailyMetrics(userId: string, date: string, timeZone: string) {
  const supabase = await createClient()

  const { data: checkin } = await supabase
    .from("daily_checkins")
    .select("stress, sleep_hours")
    .eq("user_id", userId)
    .eq("date", date)
    .maybeSingle()

  const { start, end } = localDayRangeUtc(date, timeZone)

  const { data: sessions } = await supabase
    .from("focus_sessions")
    .select("actual_minutes, perceived_difficulty, perceived_focus, distraction_count")
    .eq("user_id", userId)
    .gte("start_time", start)
    .lt("start_time", end)

  let total_focus_minutes = 0
  let total_distractions = 0
  let total_difficulty = 0
  let total_focus_rating = 0
  const sessionCount = sessions?.length || 0

  sessions?.forEach(s => {
    total_focus_minutes += s.actual_minutes
    total_distractions += s.distraction_count || 0
    total_difficulty += s.perceived_difficulty
    total_focus_rating += s.perceived_focus
  })

  const avg_difficulty = sessionCount > 0 ? total_difficulty / sessionCount : 0
  const avg_focus = sessionCount > 0 ? total_focus_rating / sessionCount : 0

  const { loadScore, explanation } = computeLoadScore({
    totalFocusMinutes: total_focus_minutes,
    avgDifficulty: avg_difficulty,
    stress: checkin?.stress ?? 5,
    sleepHours: checkin?.sleep_hours ?? 7,
    totalDistractions: total_distractions,
  })

  const { error } = await supabase
    .from("computed_daily_metrics")
    .upsert({
        user_id: userId,
        date: date,
        total_focus_minutes,
        avg_difficulty,
        avg_focus,
        total_distractions,
        load_score: loadScore,
        explanation,
        updated_at: new Date().toISOString()
    }, { onConflict: 'user_id, date' })

  if (error) {
    console.error("Error updating metrics:", error)
  }
}
