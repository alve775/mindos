import { describe, expect, it } from "vitest"
import { computeLoadScore, LOAD_WEIGHTS, type LoadInputs } from "@/lib/cognitive-score"

// A day with no data: no sessions, neutral stress check-in, baseline sleep, no distractions.
const BASELINE: LoadInputs = {
  totalFocusMinutes: 0,
  avgDifficulty: 0,
  stress: 5,
  sleepHours: 7,
  totalDistractions: 0,
}

const score = (overrides: Partial<LoadInputs>) => computeLoadScore({ ...BASELINE, ...overrides })

describe("LOAD_WEIGHTS", () => {
  it("sums to 1", () => {
    const total = Object.values(LOAD_WEIGHTS).reduce((a, b) => a + b, 0)
    expect(total).toBeCloseTo(1, 10)
  })
})

describe("computeLoadScore bounds and baselines", () => {
  it("returns 100 when every factor is at its maximum", () => {
    const r = computeLoadScore({
      totalFocusMinutes: 240,
      avgDifficulty: 10,
      stress: 10,
      sleepHours: 3,
      totalDistractions: 10,
    })
    expect(r.loadScore).toBe(100)
  })

  it("returns 0 when every factor is at its minimum", () => {
    const r = computeLoadScore({
      totalFocusMinutes: 0,
      avgDifficulty: 0,
      stress: 0,
      sleepHours: 9,
      totalDistractions: 0,
    })
    expect(r.loadScore).toBe(0)
    expect(r.explanation).toBe("Low cognitive load day.")
  })

  it("returns 10 for the no-data baseline (stress 5, sleep 7, rest 0)", () => {
    // 0.2 * (5 / 10) = 0.1
    const r = computeLoadScore(BASELINE)
    expect(r.loadScore).toBe(10)
    expect(r.explanation).toBe("Low cognitive load day.")
  })
})

describe("computeLoadScore saturation", () => {
  it("saturates focus minutes at 240", () => {
    expect(score({ totalFocusMinutes: 240 }).loadScore).toBe(score({ totalFocusMinutes: 600 }).loadScore)
    expect(score({ totalFocusMinutes: 240 }).loadScore).toBeGreaterThan(score({ totalFocusMinutes: 120 }).loadScore)
  })

  it("saturates the sleep penalty at 3 hours", () => {
    expect(score({ sleepHours: 3 }).loadScore).toBe(score({ sleepHours: 0 }).loadScore)
    expect(score({ sleepHours: 3 }).loadScore).toBeGreaterThan(score({ sleepHours: 5 }).loadScore)
  })

  it("saturates distractions at 10", () => {
    expect(score({ totalDistractions: 10 }).loadScore).toBe(score({ totalDistractions: 50 }).loadScore)
  })

  it("gives no sleep penalty at or above 7 hours", () => {
    expect(score({ sleepHours: 7 }).loadScore).toBe(score({ sleepHours: 12 }).loadScore)
  })
})

describe("computeLoadScore range invariant", () => {
  it("always returns an integer in [0, 100], even for out-of-range inputs", () => {
    const focus = [-100, 0, 60, 240, 5000]
    const difficulty = [-3, 0, 5, 10, 25]
    const stress = [-2, 0, 5, 10, 15]
    const sleep = [-4, 0, 3, 7, 9, 24]
    const distractions = [-5, 0, 4, 10, 100]

    for (const totalFocusMinutes of focus)
      for (const avgDifficulty of difficulty)
        for (const s of stress)
          for (const sleepHours of sleep)
            for (const totalDistractions of distractions) {
              const { loadScore } = computeLoadScore({
                totalFocusMinutes,
                avgDifficulty,
                stress: s,
                sleepHours,
                totalDistractions,
              })
              expect(Number.isInteger(loadScore)).toBe(true)
              expect(loadScore).toBeGreaterThanOrEqual(0)
              expect(loadScore).toBeLessThanOrEqual(100)
            }
  })
})

describe("computeLoadScore explanation", () => {
  it("matches the documented worked example", () => {
    // workload .75*.35=.2625, difficulty .7*.25=.175, stress .8*.2=.16, sleep .5*.15=.075, distraction .4*.05=.02
    // total .6925 -> 69; top contributor is workload
    const r = computeLoadScore({
      totalFocusMinutes: 180,
      avgDifficulty: 7,
      stress: 8,
      sleepHours: 5,
      totalDistractions: 4,
    })
    expect(r).toEqual({ loadScore: 69, explanation: "Moderate load from high workload" })
  })

  it("names the top two factors when load is high (workload + difficulty)", () => {
    // everything maxed: 100, top workload .35, second difficulty .25
    const r = computeLoadScore({
      totalFocusMinutes: 240,
      avgDifficulty: 10,
      stress: 10,
      sleepHours: 3,
      totalDistractions: 10,
    })
    expect(r.explanation).toBe("High load driven by high workload and task difficulty")
  })

  it("picks the second factor by contribution size", () => {
    // workload .35, difficulty 0, stress .2, sleep .15, distraction .05 = .75 -> 75; second is stress
    const r = score({ totalFocusMinutes: 240, avgDifficulty: 0, stress: 10, sleepHours: 3, totalDistractions: 10 })
    expect(r.loadScore).toBe(75)
    expect(r.explanation).toBe("High load driven by high workload and high stress")
  })

  it("can be driven by a non-workload factor", () => {
    // difficulty .25, stress .2, sleep .15, distraction .05, workload 0 = .65 -> 65 (moderate)
    const r = score({ totalFocusMinutes: 0, avgDifficulty: 10, stress: 10, sleepHours: 3, totalDistractions: 10 })
    expect(r.loadScore).toBe(65)
    expect(r.explanation).toBe("Moderate load from task difficulty")
  })

  it("switches from moderate to high above 70", () => {
    // 70: .35 + .1 + .2 + .05 = .70 -> moderate
    const at70 = score({ totalFocusMinutes: 240, avgDifficulty: 4, stress: 10, totalDistractions: 10 })
    expect(at70.loadScore).toBe(70)
    expect(at70.explanation).toBe("Moderate load from high workload")

    // 71: difficulty 4.4 -> .11, total .71
    const at71 = score({ totalFocusMinutes: 240, avgDifficulty: 4.4, stress: 10, totalDistractions: 10 })
    expect(at71.loadScore).toBe(71)
    expect(at71.explanation).toBe("High load driven by high workload and high stress")
  })

  it("reports 'Normal load.' for scores 20-40 inclusive", () => {
    // stress 10 only: .2 -> 20
    const at20 = score({ stress: 10 })
    expect(at20.loadScore).toBe(20)
    expect(at20.explanation).toBe("Normal load.")

    // workload .35 + distraction .05, stress 0 -> .40 -> 40
    const at40 = score({ totalFocusMinutes: 240, stress: 0, totalDistractions: 10 })
    expect(at40.loadScore).toBe(40)
    expect(at40.explanation).toBe("Normal load.")
  })

  it("switches to moderate at 41", () => {
    // .35 + .05 + stress 0.5 -> .01 = .41 -> 41
    const r = score({ totalFocusMinutes: 240, stress: 0.5, totalDistractions: 10 })
    expect(r.loadScore).toBe(41)
    expect(r.explanation).toBe("Moderate load from high workload")
  })

  it("reports low load below 20", () => {
    // stress 9 only: .18 -> 18
    const r = score({ stress: 9 })
    expect(r.loadScore).toBe(18)
    expect(r.explanation).toBe("Low cognitive load day.")
  })
})
