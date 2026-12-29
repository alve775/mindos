import { createClient } from "@/utils/supabase/server"
import { computeLoadScore, summarizeSessions } from "@/lib/cognitive-score"
import { localDayRangeUtc } from "@/lib/timezone"

// Recompute and store the cognitive load score for a user's local calendar day.
// `date` is "YYYY-MM-DD" in `timeZone`; focus sessions are matched by start_time within that local day.
// Missing inputs fall back to baselines: stress 5, sleep 7h, no sessions.
export type MetricsResult = { success: true } | { success: false; error: string }

export async function recomputeDailyMetrics(userId: string, date: string, timeZone: string): Promise<MetricsResult> {
  try {
    const supabase = await createClient()

    const { data: checkin, error: checkinError } = await supabase
      .from("daily_checkins")
      .select("stress, sleep_hours")
      .eq("user_id", userId)
      .eq("date", date)
      .maybeSingle()

    if (checkinError) return { success: false, error: "Could not read your check-in to update the score. Please try again." }

    const { start, end } = localDayRangeUtc(date, timeZone)

    const { data: sessions, error: sessionsError } = await supabase
      .from("focus_sessions")
      .select("actual_minutes, perceived_difficulty, perceived_focus, distraction_count")
      .eq("user_id", userId)
      .gte("start_time", start)
      .lt("start_time", end)

    if (sessionsError) return { success: false, error: "Could not read your focus sessions to update the score. Please try again." }

    const summary = summarizeSessions(
      (sessions ?? []).map(s => ({
        minutes: s.actual_minutes,
        difficulty: s.perceived_difficulty,
        focus: s.perceived_focus,
        distractions: s.distraction_count || 0,
      }))
    )
    const { totalFocusMinutes: total_focus_minutes, totalDistractions: total_distractions } = summary
    const avg_difficulty = summary.avgDifficulty
    const avg_focus = summary.avgFocus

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
      return { success: false, error: "Could not save your updated score. Please try again." }
    }
    return { success: true }
  } catch {
    return { success: false, error: "Could not update your score. Check your connection and try again." }
  }
}
