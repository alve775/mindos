import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { getSkyPhase, isDarkPhase } from "@/lib/day-state"
import { PHASE_SCRIPT } from "@/lib/phase-script"

let saved: Map<string, string>
let blocked: boolean
let root: { dataset: Record<string, string>; classList: { toggle: (name: string, on: boolean) => void }; dark: boolean }

beforeEach(() => {
  vi.resetModules()
  saved = new Map(); blocked = false
  root = { dataset: {}, dark: false, classList: { toggle: (_name, on) => { root.dark = on } } }
  const localStorage = {
    getItem: (key: string) => { if (blocked) throw new Error("blocked"); return saved.get(key) ?? null },
    setItem: (key: string, value: string) => { if (blocked) throw new Error("blocked"); saved.set(key, value) },
  }
  vi.stubGlobal("window", Object.assign(new EventTarget(), { localStorage }))
  vi.stubGlobal("localStorage", localStorage)
  vi.stubGlobal("document", { documentElement: root })
  vi.useFakeTimers()
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

const at = (hour: number) => vi.setSystemTime(new Date(2026, 11, 29, hour, 0, 0))

describe("appearance", () => {
  it("lets Auto follow the clock and keeps Light and Dark all day, with a matching sky", async () => {
    const { phaseForTheme } = await import("@/lib/theme")
    for (let hour = 0; hour < 24; hour++) {
      expect(phaseForTheme("auto", hour)).toBe(getSkyPhase(hour))
      expect(isDarkPhase(phaseForTheme("light", hour))).toBe(false)
      expect(isDarkPhase(phaseForTheme("dark", hour))).toBe(true)
    }
  })

  it("draws the same look before first paint as after, for every hour and choice", async () => {
    const theme = await import("@/lib/theme")
    for (const choice of [null, "auto", "light", "dark", "nonsense"]) {
      if (choice === null) saved.delete(theme.THEME_KEY)
      else saved.set(theme.THEME_KEY, choice)
      for (let hour = 0; hour < 24; hour++) {
        at(hour)
        new Function(PHASE_SCRIPT)()
        const first = [root.dataset.phase, root.dark]
        theme.applyTheme()
        expect([root.dataset.phase, root.dark]).toEqual(first)
      }
    }
  })

  it("turns dark at 17:00 in Auto but not in Light", async () => {
    const theme = await import("@/lib/theme")
    at(16); theme.applyTheme(); expect(root.dark).toBe(false)
    at(17); theme.applyTheme(); expect(root.dark).toBe(true)
    theme.setThemeChoice("light"); expect(root.dark).toBe(false)
    at(23); theme.applyTheme(); expect(root.dark).toBe(false)
    theme.setThemeChoice("auto"); expect(root.dataset.phase).toBe("night")
  })

  it("still applies the choice when storage is blocked, and says it was not saved", async () => {
    const theme = await import("@/lib/theme")
    at(12); blocked = true
    new Function(PHASE_SCRIPT)()
    expect(root.dataset.phase).toBe("afternoon")
    expect(theme.setThemeChoice("dark")).toBe(false)
    expect(root.dark).toBe(true)
    theme.applyTheme(); expect(root.dark).toBe(true)
    blocked = false
    expect(theme.setThemeChoice("light")).toBe(true)
    expect(theme.getThemeChoice()).toBe("light")
  })
})
