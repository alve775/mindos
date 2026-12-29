import type { ReactElement, ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

// No DOM test package is installed. Drive the real component's callbacks/effects with
// a small hook host; native layout, refs and keyboard focus remain browser QA duties.
const host = vi.hoisted(() => ({
  cursor: 0, slots: [] as unknown[], changed: false, guest: true,
  effects: [] as (() => void)[], cleanups: [] as (void | (() => void))[],
  serverSettings: false,
}))
vi.mock("@/components/guest-mode-provider", () => ({ useGuestMode: () => host.guest }))
vi.mock("react", async importOriginal => ({
  ...await importOriginal<typeof import("react")>(),
  useState: (initial: unknown) => {
    const i = host.cursor++
    if (!(i in host.slots)) host.slots[i] = typeof initial === "function" ? initial() : initial
    return [host.slots[i], (next: unknown) => {
      const value = typeof next === "function" ? next(host.slots[i]) : next
      if (!Object.is(value, host.slots[i])) { host.slots[i] = value; host.changed = true }
    }]
  },
  useRef: (initial: unknown) => {
    const i = host.cursor++
    return host.slots[i] ??= { current: initial }
  },
  useCallback: (callback: unknown) => { host.cursor++; return callback },
  useEffect: (effect: () => void | (() => void), deps?: unknown[]) => {
    const i = host.cursor++
    const previous = host.slots[i] as unknown[] | undefined
    if (!deps || !previous || deps.some((value, index) => !Object.is(value, previous[index]))) {
      host.effects.push(() => { host.cleanups[i]?.(); host.cleanups[i] = effect() })
      host.slots[i] = deps
    }
  },
  useSyncExternalStore: (_subscribe: unknown, snapshot: () => unknown) => {
    host.cursor++
    const value = snapshot()
    return host.serverSettings && value && typeof value === "object" && "pomodoro" in value
      ? { pomodoro: { focus: 25, short: 5, long: 15 } } : value
  },
}))
vi.mock("@/app/actions/focus", () => ({ createFocusSession: vi.fn(), rateFocusSession: vi.fn() }))
vi.mock("@/lib/metrics-feedback", () => ({ showMetricsWarning: vi.fn() }))
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

import type { FocusTimer as TimerComponent } from "@/components/focus/timer"

type NodeProps = { children?: ReactNode; onClick?: () => void; onChange?: (event: unknown) => void; onCheckedChange?: (checked: boolean) => void; onSave?: (rating: { difficulty: number; focus: number }) => void; disabled?: boolean; time?: string }
let tree: ReactElement
let store: typeof import("@/lib/dataStore")
let failWrites: boolean
let FocusTimer: typeof TimerComponent
let Dial: typeof import("@/components/focus/dial").Dial
let SessionRating: typeof import("@/components/focus/session-rating").SessionRating
let props: Parameters<typeof TimerComponent>[0]

function render() {
  for (let turns = 0; turns < 20; turns++) {
    host.cursor = 0; host.changed = false
    tree = FocusTimer(props)
    host.effects.splice(0).forEach(effect => effect())
    if (!host.changed) return
  }
  throw new Error("Timer did not settle")
}
function nodes(node: ReactNode): ReactElement<NodeProps>[] {
  if (Array.isArray(node)) return node.flatMap(nodes)
  if (!node || typeof node !== "object" || !("props" in node)) return []
  const element = node as ReactElement<NodeProps>
  return [element, ...nodes(element.props.children)]
}
function click(label: string) {
  const button = nodes(tree).find(node => node.props.children === label && node.props.onClick)
  if (!button || button.props.disabled) throw new Error(`No enabled ${label} control`)
  button.props.onClick!(); render()
}
function time() { return nodes(tree).find(node => node.type === Dial)?.props.time }

beforeEach(async () => {
  vi.useFakeTimers(); host.guest = true
  host.cursor = 0; host.slots = []; host.effects = []; host.cleanups = []; host.serverSettings = false
  const saved = new Map<string, string>()
  failWrites = false
  const storage = {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => { if (failWrites) throw new DOMException("Storage full", "QuotaExceededError"); saved.set(key, value) },
    removeItem: (key: string) => saved.delete(key),
  }
  vi.stubGlobal("window", Object.assign(new EventTarget(), { localStorage: storage }))
  const body = {}
  vi.stubGlobal("document", { body, activeElement: body })
  vi.resetModules()
  store = await import("@/lib/dataStore")
  ;({ FocusTimer } = await import("@/components/focus/timer"))
  ;({ Dial } = await import("@/components/focus/dial"))
  ;({ SessionRating } = await import("@/components/focus/session-rating"))
  store.updateSettings({ pomodoro: { focus: 37, short: 7, long: 19 } })
  props = { tasks: [] }
})
afterEach(() => {
  host.cleanups.forEach(cleanup => cleanup?.())
  vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs()
})

describe("Focus timer lifecycle", () => {
  it("autostarts once with hydrated custom duration even while the render sees server defaults", () => {
    host.serverSettings = true
    props.autoStart = true
    render(); render()
    expect(time()).toBe("37:00")
    expect(store.listSessions()).toHaveLength(1)
    expect(store.listSessions()[0].durationMinutes).toBe(37)
  })

  it("keeps the override and ID on pause/resume, then reset uses the configured duration", () => {
    props.minutesOverride = 10
    render(); click("Start")
    const id = store.listSessions()[0].id
    vi.advanceTimersByTime(1000); render()
    expect(time()).toBe("09:59")
    click("Pause"); vi.advanceTimersByTime(3000); render()
    expect(time()).toBe("09:59")
    click("Resume")
    expect(store.listSessions().map(session => session.id)).toEqual([id])
    expect(store.listSessions()[0].durationMinutes).toBe(10)
    click("Pause"); click("Reset")
    expect(store.listSessions()).toHaveLength(0)
    expect(time()).toBe("37:00")
    click("Start")
    expect(store.listSessions()[0].durationMinutes).toBe(37)
    expect(store.listSessions()[0].id).not.toBe(id)
  })

  it("finishes one override, rates its ID and starts the next session at the configured duration", () => {
    props.minutesOverride = 1
    render(); click("Start")
    const id = store.listSessions()[0].id
    vi.advanceTimersByTime(60000); render()
    expect(time()).toBe("00:00")
    expect(store.listSessions()[0].endTime).toBeDefined()
    nodes(tree).find(node => node.type === SessionRating)!.props.onSave!({ difficulty: 4, focus: 8 }); render()
    expect(store.listSessions()[0]).toMatchObject({ id, perceivedDifficulty: 4, perceivedFocus: 8 })
    click("Start")
    expect(time()).toBe("37:00")
    expect(store.listSessions()).toHaveLength(2)
    expect(store.listSessions()[0].durationMinutes).toBe(37)
  })

  it("preserves the completed override and notes through a failed save and same-session retry", () => {
    props.minutesOverride = 1
    render()
    const notes = nodes(tree).find(node => node.props.onChange)
    notes!.props.onChange!({ target: { value: "Keep these notes" } }); render()
    click("Start")
    const id = store.listSessions()[0].id
    failWrites = true
    vi.advanceTimersByTime(60000); render()
    expect(store.listSessions()[0].endTime).toBeUndefined()
    expect(nodes(tree).find(node => node.props.children === "Start")?.props.disabled).toBe(true)
    expect(nodes(tree).find(node => node.props.children === "Reset")?.props.disabled).toBe(true)
    failWrites = false; click("Retry saving session")
    expect(store.listSessions()).toHaveLength(1)
    expect(store.listSessions()[0]).toMatchObject({ id, notes: "Keep these notes" })
    expect(store.listSessions()[0].endTime).toBeDefined()
  })

  it("retains the first override after a failed start, and type changes use current settings", () => {
    props.minutesOverride = 10
    render(); failWrites = true; click("Start")
    expect(store.listSessions()).toHaveLength(0)
    expect(time()).toBe("10:00")
    failWrites = false; click("Start")
    expect(store.listSessions()[0].durationMinutes).toBe(10)
    click("Pause"); click("Short break")
    expect(time()).toBe("07:00")
    expect(store.listSessions()).toHaveLength(0)
    click("Long break"); expect(time()).toBe("19:00")
    click("Focus"); expect(time()).toBe("37:00")
  })

  it("auto-starts a configured break after completion and keeps the focus rating attached", () => {
    props.minutesOverride = 1
    render()
    nodes(tree).find(node => node.props.onCheckedChange)!.props.onCheckedChange!(true); render()
    click("Start")
    const focusId = store.listSessions()[0].id
    vi.advanceTimersByTime(60000); render()
    expect(time()).toBe("07:00")
    expect(store.listSessions()).toHaveLength(2)
    expect(store.listSessions()[0]).toMatchObject({ type: "short", durationMinutes: 7 })
    expect(store.listSessions()[1].endTime).toBeDefined()
    click("Pause")
    nodes(tree).find(node => node.type === SessionRating)!.props.onSave!({ difficulty: 3, focus: 9 }); render()
    expect(store.listSessions().find(session => session.id === focusId)).toMatchObject({ perceivedDifficulty: 3, perceivedFocus: 9 })
    expect(store.listSessions()[0].perceivedFocus).toBeUndefined()
  })

  it("drops an unfinished session on unmount while completed history survives", () => {
    props.minutesOverride = 1
    render(); click("Start"); vi.advanceTimersByTime(60000); render(); click("Start")
    host.cleanups.forEach(cleanup => cleanup?.()); host.cleanups = []
    expect(store.listSessions()).toHaveLength(1)
    expect(store.listSessions()[0].endTime).toBeDefined()
  })

  it("cleans up a demo timer in the demo when switching, so nothing reaches personal data", () => {
    vi.setSystemTime(new Date(2026, 11, 29, 12))
    props.minutesOverride = 1
    store.enterDemoMode()
    const sample = store.listSessions().length
    render()
    nodes(tree).find(node => node.props.onCheckedChange)!.props.onCheckedChange!(true); render()
    expect(store.unsavedBeforeSwitch()).toBeNull()
    click("Start")
    expect(store.listSessions()).toHaveLength(sample + 1)
    expect(store.unsavedBeforeSwitch()).toBe("Your unfinished timer")

    store.exitDemoMode()
    // ModeBoundary removes the page after a switch
    host.cleanups.forEach(cleanup => cleanup?.()); host.cleanups = []
    vi.advanceTimersByTime(120000)
    expect(store.listSessions()).toEqual([])
    store.enterDemoMode()
    expect(store.listSessions()).toHaveLength(sample)
  })

  it("does not claim to save a session that no longer exists", async () => {
    const { toast } = await import("sonner")
    vi.mocked(toast.error).mockClear()
    props.minutesOverride = 1
    render(); click("Start")
    store.deleteSessionLocal(store.listSessions()[0].id)
    vi.advanceTimersByTime(60000); render()
    expect(store.listSessions()).toEqual([])
    expect(toast.error).toHaveBeenCalledWith(expect.stringContaining("no longer exists"))
    expect(nodes(tree).some(node => node.type === SessionRating)).toBe(false)
  })
})
