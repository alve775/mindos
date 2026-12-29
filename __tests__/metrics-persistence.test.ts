import { beforeEach, describe, expect, it, vi } from "vitest"
import { recomputeDailyMetrics } from "@/lib/cognitive"

const state = vi.hoisted(() => ({
  checkinError: false,
  sessionsError: false,
  writeError: false,
  rejectRead: false,
  hasCheckin: true,
  stored: { load_score: 75, total_focus_minutes: 180 } as Record<string, unknown>,
}))

vi.mock("@/utils/supabase/server", () => ({
  createClient: async () => ({
    from: (table: string) => {
      const query = {
        select: () => query,
        eq: () => query,
        gte: () => query,
        maybeSingle: async () => {
          if (state.rejectRead) throw new Error("Connection interrupted")
          return state.checkinError
            ? { data: null, error: { message: "Check-in read failed" } }
            : { data: state.hasCheckin ? { stress: 7, sleep_hours: 6 } : null, error: null }
        },
        lt: async () => state.sessionsError
          ? { data: null, error: { message: "Session read failed" } }
          : { data: [{ actual_minutes: 60, perceived_difficulty: 8, perceived_focus: 6, distraction_count: 2 }], error: null },
        upsert: async (value: Record<string, unknown>) => {
          if (table !== "computed_daily_metrics") throw new Error("Unexpected write")
          if (state.writeError) return { error: { message: "Metric write failed" } }
          state.stored = value
          return { error: null }
        },
      }
      return query
    },
  }),
}))

beforeEach(() => {
  Object.assign(state, { checkinError: false, sessionsError: false, writeError: false, rejectRead: false, hasCheckin: true, stored: { load_score: 75, total_focus_minutes: 180 } })
})

describe("daily metric persistence", () => {
  it.each(["checkinError", "sessionsError", "rejectRead"] as const)("preserves the previous score after %s", async failure => {
    state[failure] = true
    const result = await recomputeDailyMetrics("user", "2026-09-30", "Asia/Dhaka")
    expect(result).toMatchObject({ success: false })
    expect(state.stored).toEqual({ load_score: 75, total_focus_minutes: 180 })
  })

  it("reports a failed metric write", async () => {
    state.writeError = true
    expect(await recomputeDailyMetrics("user", "2026-09-30", "Asia/Dhaka")).toMatchObject({ success: false })
    expect(state.stored.load_score).toBe(75)
  })

  it("stores the hand-calculated score when both reads succeed", async () => {
    expect(await recomputeDailyMetrics("user", "2026-09-30", "Asia/Dhaka")).toEqual({ success: true })
    expect(state.stored).toMatchObject({ user_id: "user", date: "2026-09-30", load_score: 48, total_focus_minutes: 60, avg_difficulty: 8, total_distractions: 2 })
  })

  it("uses baseline stress and sleep only for a successful read with no check-in", async () => {
    state.hasCheckin = false
    expect(await recomputeDailyMetrics("user", "2026-09-30", "Asia/Dhaka")).toEqual({ success: true })
    expect(state.stored.load_score).toBe(40)
  })
})
