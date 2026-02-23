
import { createClient } from "@/utils/supabase/server"

// Recompute cognitive load score for a given user and date
// Inputs:
// - total_focus_minutes = sum(actual_minutes)
// - avg_difficulty = avg(perceived_difficulty)  // if none, treat as 0
// - stress = daily_checkins.stress (1–10)      // if none, treat as 5 baseline
// - sleep_hours = daily_checkins.sleep_hours   // if none, treat as 7 baseline
// - total_distractions = sum(distraction_count)

// Formula (implement exactly with safe defaults and clamping):
// workload = min(total_focus_minutes / 120, 2)
// difficulty = (avg_difficulty / 10)
// stress_n = (stress / 10)
// sleep_penalty = max(0, (7 - sleep_hours) / 3)
// distraction = min(total_distractions / 10, 1)

// raw = 0.35*workload + 0.25*difficulty + 0.20*stress_n + 0.15*sleep_penalty + 0.05*distraction
// load_score = round( min(max(raw / 2, 0), 1) * 100 )

export async function recomputeDailyMetrics(userId: string, date: string) {
  const supabase = await createClient()

  // 1. Fetch Daily Check-in
  const { data: checkin } = await supabase
    .from("daily_checkins")
    .select("stress, sleep_hours")
    .eq("user_id", userId)
    .eq("date", date)
    .single()

  // 2. Fetch Focus Sessions
  // Need to filter by start_time contained within the date (in user's timezone? or UTC?)
  // Requirement says "date date not null" for metrics and checkins.
  // We assume the date passed is YYYY-MM-DD.
  // We should query focus sessions that started on this date.
  // Since focus_sessions stores timestamptz, we need to be careful.
  // For MVP, let's assume UTC or just day matching.
  // To be safe, let's query the range [date 00:00:00, date 23:59:59]
  
  const startOfDay = `${date}T00:00:00.000Z`
  const endOfDay = `${date}T23:59:59.999Z`

  const { data: sessions } = await supabase
    .from("focus_sessions")
    .select("actual_minutes, perceived_difficulty, perceived_focus, distraction_count")
    .eq("user_id", userId)
    .gte("start_time", startOfDay)
    .lte("start_time", endOfDay)

  const stress = checkin?.stress ?? 5
  const sleep_hours = checkin?.sleep_hours ?? 7
  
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

  // Calculation
  const workload = Math.min(total_focus_minutes / 120, 2)
  const difficulty = avg_difficulty / 10
  const stress_n = stress / 10
  const sleep_penalty = Math.max(0, (7 - sleep_hours) / 3)
  const distraction = Math.min(total_distractions / 10, 1)

  const raw = 
    0.35 * workload + 
    0.25 * difficulty + 
    0.20 * stress_n + 
    0.15 * sleep_penalty + 
    0.05 * distraction

  const load_score = Math.round(Math.min(Math.max(raw / 2, 0), 1) * 100)

  // Generate Explanation
  const factors = [
    { name: "workload", score: 0.35 * workload, desc: "high workload" },
    { name: "difficulty", score: 0.25 * difficulty, desc: "task difficulty" },
    { name: "stress", score: 0.20 * stress_n, desc: "high stress" },
    { name: "sleep", score: 0.15 * sleep_penalty, desc: "lack of sleep" },
    { name: "distraction", score: 0.05 * distraction, desc: "distractions" }
  ].sort((a, b) => b.score - a.score)
  
  const topFactor = factors[0]
  let explanation = "Normal load."
  if (load_score > 70) {
      explanation = `High load driven by ${topFactor.desc}`
      if (factors[1].score > 0.1) {
          explanation += ` and ${factors[1].desc}`
      }
  } else if (load_score > 40) {
      explanation = `Moderate load from ${topFactor.desc}`
  } else if (load_score < 20) {
      explanation = "Low cognitive load day."
  }

  // Update or Insert Computed Metrics
  const { error } = await supabase
    .from("computed_daily_metrics")
    .upsert({
        user_id: userId,
        date: date,
        total_focus_minutes,
        avg_difficulty,
        avg_focus,
        total_distractions,
        load_score,
        explanation,
        updated_at: new Date().toISOString()
    }, { onConflict: 'user_id, date' })

    if (error) {
        console.error("Error updating metrics:", error)
    }
}
