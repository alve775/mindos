import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"
import JournalPage from "@/app/(dashboard)/journal/page"
import { getSuggestions, type WellbeingInput } from "@/lib/wellbeing"
import { createClient } from "@/utils/supabase/server"

const session = vi.hoisted(() => ({ guest: false, today: "2026-10-02" }))
vi.mock("@/lib/auth-mode-server", () => ({ isGuestMode: () => session.guest }))
vi.mock("@/components/guest-mode-provider", () => ({ useGuestMode: () => session.guest }))
vi.mock("@/lib/timezone-server", () => ({ getUserToday: async () => "2026-10-02" }))
vi.mock("@/components/shell/use-local-date", () => ({ useLocalDate: () => session.today }))
vi.mock("@/utils/supabase/server", () => ({ createClient: vi.fn() }))
vi.mock("@/app/actions/journal", () => ({}))
// Render the real page and editor, exposing the dialog's first option without a DOM.
vi.mock("@/components/wellbeing/suggestion", () => ({
  Suggestion: ({ input }: { input: WellbeingInput }) => getSuggestions(input)[0].title,
  SupportLink: () => null,
}))

const render = async () => renderToStaticMarkup(await JournalPage({ searchParams: Promise.resolve({}) }))

describe("Journal suggestion inputs", () => {
  beforeEach(() => {
    session.guest = false
    session.today = "2026-10-02"
    vi.clearAllMocks()
  })

  it("limits the signed-in check-in to the current user and local date, dropping it at midnight", async () => {
    const checkin = {
      select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(),
      maybeSingle: async () => ({ data: { date: "2026-10-02", mood: 6, stress: 4, energy: 6, sleep_hours: 4 } }),
    }
    const entries = { select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), order: vi.fn().mockReturnThis(), data: [] }
    vi.mocked(createClient).mockResolvedValue({
      auth: { getUser: async () => ({ data: { user: { id: "sample" } } }) },
      from: (table: string) => table === "daily_checkins" ? checkin : entries,
    } as unknown as Awaited<ReturnType<typeof createClient>>)

    expect(await render()).toContain("Take a short rest")
    expect(checkin.eq.mock.calls).toEqual([["user_id", "sample"], ["date", "2026-10-02"]])
    expect(entries.eq).toHaveBeenCalledWith("user_id", "sample")
    session.today = "2026-10-03"
    expect(await render()).not.toContain("Take a short rest")
  })

  it("does not query account data for the guest journal", async () => {
    session.guest = true
    expect(await render()).toContain("Quick tags")
    expect(createClient).not.toHaveBeenCalled()
  })
})
