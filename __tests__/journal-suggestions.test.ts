import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"
import JournalPage from "@/app/(dashboard)/journal/page"
import { JournalView } from "@/components/journal/journal-view"
import { getSuggestions, type WellbeingInput } from "@/lib/wellbeing"

const session = vi.hoisted(() => ({ guest: false, today: "2026-10-02", selectedId: null as string | null }))
vi.mock("@/components/guest-mode-provider", () => ({ useGuestMode: () => session.guest }))
vi.mock("@/lib/timezone-server", () => ({ getUserToday: async () => "2026-10-02" }))
vi.mock("@/components/shell/use-local-date", () => ({ useLocalDate: () => session.today }))
vi.mock("@/app/actions/journal", () => ({}))
// Render the real page and editor, exposing the dialog's first option without a DOM.
vi.mock("@/components/wellbeing/suggestion", () => ({
  Suggestion: ({ input }: { input: WellbeingInput }) => getSuggestions(input)[0].title,
  SupportLink: () => null,
}))
vi.mock("react", async importOriginal => {
  const actual = await importOriginal<typeof import("react")>()
  return {
    ...actual,
    useState: (initial: unknown) => {
      if (session.selectedId !== null && initial === null) return [session.selectedId, () => {}]
      return actual.useState(initial)
    },
  }
})

const renderSignedIn = (sleep_hours: number | string) => renderToStaticMarkup(createElement(JournalView, {
  accountId: "sample", initialEntries: [], serverToday: "2026-10-02",
  serverCheckin: { date: "2026-10-02", mood: 6, stress: 4, energy: 6, sleep_hours },
}))

describe("Journal suggestion inputs", () => {
  beforeEach(() => {
    session.guest = false
    session.today = "2026-10-02"
    session.selectedId = null
    vi.clearAllMocks()
  })

  it("drops the signed-in check-in at midnight", () => {
    expect(renderSignedIn(4)).toContain("Take a short rest")
    session.today = "2026-10-03"
    expect(renderSignedIn(4)).not.toContain("Take a short rest")
  })

  it("converts numeric-string sleep_hours from Postgres before applying rest rules", () => {
    expect(renderSignedIn("4.5")).toContain("Take a short rest")
  })

  it("doesn't claim to use a check-in when an account has none", () => {
    const markup = renderToStaticMarkup(createElement(JournalView, {
      accountId: "sample", initialEntries: [], serverToday: "2026-10-02", serverCheckin: null,
    }))
    expect(markup).not.toContain("today’s check-in")
  })

  it("omits today's check-in when viewing an older entry, but includes it for today's entry", () => {
    const entries = [
      { id: "old", entry_date: "2026-09-28", created_at: "2026-09-28T10:00:00.000Z", title: "Old", content: "Old note", tags: [], mood: null },
      { id: "today", entry_date: "2026-10-02", created_at: "2026-10-02T10:00:00.000Z", title: "Today", content: "Today note", tags: [], mood: null },
    ]
    const checkin = { date: "2026-10-02", mood: 6, energy: 6, stress: 4, sleep_hours: 4 }

    session.selectedId = "old"
    const oldMarkup = renderToStaticMarkup(
      createElement(JournalView, { initialEntries: entries, serverToday: "2026-10-02", serverCheckin: checkin })
    )
    expect(oldMarkup).not.toContain("Take a short rest")
    expect(oldMarkup).toContain("Uses this entry’s tags and mood. No text analysis.")

    session.selectedId = "today"
    const todayMarkup = renderToStaticMarkup(
      createElement(JournalView, { initialEntries: entries, serverToday: "2026-10-02", serverCheckin: checkin })
    )
    expect(todayMarkup).toContain("Take a short rest")
    expect(todayMarkup).toContain("plus today’s check-in")
  })

  it("shows the browser-only journal without an account", async () => {
    session.guest = true
    expect(renderToStaticMarkup(await JournalPage())).toContain("Quick tags")
  })
})
