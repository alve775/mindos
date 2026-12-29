import { beforeEach, describe, expect, it, vi } from "vitest"
import { createCheckin } from "@/app/actions/checkin"
import { createFocusSession, rateFocusSession } from "@/app/actions/focus"

const state = vi.hoisted(() => ({ writes: [] as { table: string; value: unknown }[], metricsFail: true, authenticated: true }))
const id = "f563946d-79a5-4cba-b185-48cccfdd051c"

vi.mock("next/cache", () => ({ revalidatePath: () => {} }))
vi.mock("@/lib/timezone-server", () => ({ getUserTimeZone: async () => "Asia/Dhaka" }))
vi.mock("@/lib/cognitive", () => ({
  recomputeDailyMetrics: async () => state.metricsFail
    ? { success: false, error: "Could not update your score. Please try again." }
    : { success: true },
}))
vi.mock("@/utils/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: state.authenticated ? { id: "user" } : null }, error: null }) },
    from: (table: string) => {
      const query = {
        insert: (value: unknown) => { state.writes.push({ table, value }); return query },
        update: (value: unknown) => { state.writes.push({ table, value }); return query },
        upsert: async (value: unknown) => { state.writes.push({ table, value }); return { error: null } },
        eq: () => query,
        select: () => query,
        single: async () => ({ data: { id }, error: null }),
        maybeSingle: async () => ({ data: { start_time: "2026-09-30T09:00:00.000Z" }, error: null }),
      }
      return query
    },
  }),
}))

beforeEach(() => { state.writes = []; state.metricsFail = true; state.authenticated = true })

describe("saved records with an unsuccessful score update", () => {
  it("keeps check-in success separate from the score warning, including omitted optional fields", async () => {
    const form = new FormData()
    for (const [key, value] of Object.entries({ mood: "6", stress: "7", energy: "5", sleep_hours: "6" })) form.set(key, value)
    const result = await createCheckin(form)
    expect(result).toMatchObject({ success: true, warning: expect.any(String) })
    expect("error" in result).toBe(false)
    expect(state.writes).toHaveLength(1)
    expect(state.writes[0]).toMatchObject({ table: "daily_checkins", value: { mood: 6, stress: 7, sleep_hours: 6 } })
  })

  it("returns the saved session id even when its score update fails", async () => {
    const result = await createFocusSession({ start_time: "2026-09-30T09:00:00.000Z", end_time: "2026-09-30T09:25:00.000Z", planned_minutes: 25, actual_minutes: 25, distraction_count: 0, break_count: 0 })
    expect(result).toMatchObject({ success: true, id, warning: expect.any(String) })
    expect("error" in result).toBe(false)
    expect(state.writes).toHaveLength(1)
  })

  it("confirms saved ratings and returns a separate score warning", async () => {
    const result = await rateFocusSession(id, { perceived_difficulty: 8, perceived_focus: 6 })
    expect(result).toMatchObject({ success: true, warning: expect.any(String) })
    expect(state.writes).toEqual([{ table: "focus_sessions", value: { perceived_difficulty: 8, perceived_focus: 6 } }])
  })

  it("omits the warning when recalculation succeeds", async () => {
    state.metricsFail = false
    const result = await rateFocusSession(id, { perceived_difficulty: 8, perceived_focus: 6 })
    expect(result).toEqual({ success: true })
  })

  it("retries the score without creating another focus session", async () => {
    await createFocusSession({ start_time: "2026-09-30T09:00:00.000Z", end_time: "2026-09-30T09:25:00.000Z", planned_minutes: 25, actual_minutes: 25, distraction_count: 0, break_count: 0 })
    state.metricsFail = false
    const { retryDailyMetrics } = await import("@/app/actions/metrics")
    expect(await retryDailyMetrics("2026-09-30")).toEqual({ success: true })
    expect(state.writes).toHaveLength(1)
  })

  it("rejects an invalid date before retrying metrics", async () => {
    const { retryDailyMetrics } = await import("@/app/actions/metrics")
    expect(await retryDailyMetrics("2026-02-30")).toMatchObject({ error: expect.any(String) })
    expect(state.writes).toHaveLength(0)
  })

  it("requires authentication before retrying the score", async () => {
    state.authenticated = false
    const { retryDailyMetrics } = await import("@/app/actions/metrics")
    expect(await retryDailyMetrics("2026-09-30")).toEqual({ error: "Unauthorized" })
    expect(state.writes).toHaveLength(0)
  })

  it("reports another failed retry without writing source records", async () => {
    const { retryDailyMetrics } = await import("@/app/actions/metrics")
    expect(await retryDailyMetrics("2026-09-30")).toEqual({ error: "Could not update your score. Please try again." })
    expect(state.writes).toHaveLength(0)
  })
})
