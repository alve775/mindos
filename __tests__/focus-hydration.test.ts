import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, expect, it, vi } from "vitest"
import { FocusTimer } from "@/components/focus/timer"
import { updateSettings } from "@/lib/dataStore"

vi.mock("@/app/actions/focus", () => ({ createFocusSession: vi.fn(), rateFocusSession: vi.fn() }))
vi.mock("@/lib/metrics-feedback", () => ({ showMetricsWarning: vi.fn() }))
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs() })

it("uses the same server snapshot before and during hydration despite custom browser settings", () => {
  vi.stubEnv("NEXT_PUBLIC_AUTH_DISABLED", "true")
  const saved = new Map<string, string>()
  vi.stubGlobal("window", Object.assign(new EventTarget(), { localStorage: {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => saved.set(key, value),
  } }))
  updateSettings({ pomodoro: { focus: 37, short: 7, long: 19 } })
  // React's server renderer calls getServerSnapshot even with browser globals available.
  // Hydration must agree with the server's default; its next client render can show 37.
  const markup = renderToStaticMarkup(createElement(FocusTimer, { tasks: [] }))
  expect(markup).toContain(">25:00</div>")
  expect(markup).not.toContain(">37:00</div>")
})
