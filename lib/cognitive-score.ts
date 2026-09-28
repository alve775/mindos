// Pure cognitive load scoring — no I/O, so it can be unit tested and reused client-side.
//
// Every factor is normalized to 0–1 and the weights sum to 1, so the score spans the full 0–100 range.
//   workload      = min(total_focus_minutes / 240, 1)      // 4h of focused work saturates
//   difficulty    = avg_difficulty / 10                    // 0 when there were no sessions
//   stress        = stress / 10                            // 5 baseline when no check-in
//   sleep_penalty = clamp((7 - sleep_hours) / 4, 0, 1)     // 7h baseline, 3h or less saturates
//   distraction   = min(total_distractions / 10, 1)
//
//   load_score = round(100 * Σ weight_i * factor_i)

export const LOAD_WEIGHTS = {
  workload: 0.35,
  difficulty: 0.25,
  stress: 0.2,
  sleep: 0.15,
  distraction: 0.05,
} as const

export type LoadInputs = {
  totalFocusMinutes: number
  avgDifficulty: number
  stress: number
  sleepHours: number
  totalDistractions: number
}

export type LoadResult = {
  loadScore: number
  explanation: string
}

const clamp01 = (n: number) => Math.min(Math.max(n, 0), 1)

export function computeLoadScore(inputs: LoadInputs): LoadResult {
  const factors = {
    workload: clamp01(inputs.totalFocusMinutes / 240),
    difficulty: clamp01(inputs.avgDifficulty / 10),
    stress: clamp01(inputs.stress / 10),
    sleep: clamp01((7 - inputs.sleepHours) / 4),
    distraction: clamp01(inputs.totalDistractions / 10),
  }

  const contributions = [
    { score: LOAD_WEIGHTS.workload * factors.workload, desc: "high workload" },
    { score: LOAD_WEIGHTS.difficulty * factors.difficulty, desc: "task difficulty" },
    { score: LOAD_WEIGHTS.stress * factors.stress, desc: "high stress" },
    { score: LOAD_WEIGHTS.sleep * factors.sleep, desc: "lack of sleep" },
    { score: LOAD_WEIGHTS.distraction * factors.distraction, desc: "distractions" },
  ]

  const raw = contributions.reduce((sum, c) => sum + c.score, 0)
  const loadScore = Math.round(clamp01(raw) * 100)

  const [top, second] = [...contributions].sort((a, b) => b.score - a.score)
  let explanation = "Normal load."
  if (loadScore > 70) {
    explanation = `High load driven by ${top.desc}`
    if (second.score > 0.1) explanation += ` and ${second.desc}`
  } else if (loadScore > 40) {
    explanation = `Moderate load from ${top.desc}`
  } else if (loadScore < 20) {
    explanation = "Low cognitive load day."
  }

  return { loadScore, explanation }
}
