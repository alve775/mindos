import type { ReactElement, ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

// Drive Today's real save callback and guest subscriptions without a DOM package.
// Native refs/focus and two physical browser tabs remain browser QA duties.
const host = vi.hoisted(() => ({
  cursor: 0, slots: [] as unknown[], changed: false, guest: true,
  effects: [] as (() => void)[], cleanups: [] as (() => void)[],
}))
const clock = vi.hoisted(() => ({ today: "2026-10-02" }))
vi.mock("@/components/guest-mode-provider", () => ({ useGuestMode: () => host.guest }))
vi.mock("react", async importOriginal => ({
  ...await importOriginal<typeof import("react")>(),
  useState: (initial: unknown) => {
    const i = host.cursor++
    const slots = host.slots
    if (!(i in slots)) slots[i] = typeof initial === "function" ? initial() : initial
    return [slots[i], (next: unknown) => {
      const value = typeof next === "function" ? next(slots[i]) : next
      if (!Object.is(value, slots[i])) { slots[i] = value; if (slots === host.slots) host.changed = true }
    }]
  },
  useSyncExternalStore: (subscribe: (listener: () => void) => () => void, snapshot: () => unknown) => {
    const i = host.cursor++
    if (!(i in host.slots)) {
      host.slots[i] = true
      host.effects.push(() => { host.cleanups.push(subscribe(render)) })
    }
    return snapshot()
  },
}))
vi.mock("@/components/shell/use-local-date", () => ({ useLocalDate: () => clock.today, getDeviceDate: () => clock.today }))
vi.mock("@/app/actions/checkin", () => ({ createCheckin: vi.fn() }))
vi.mock("@/app/actions/task", () => ({ toggleTaskStatus: vi.fn() }))
vi.mock("@/lib/metrics-feedback", () => ({ showMetricsWarning: vi.fn() }))

import type { DashboardView as ViewComponent } from "@/components/dashboard/dashboard-view"
import type { CheckinCard as CardComponent } from "@/components/dashboard/checkin-card"
import { buildWeek } from "@/lib/day-state"

type Props = Parameters<typeof ViewComponent>[0]
type NodeProps = {
  children?: ReactNode
  href?: string
  title?: string
  tasks?: Props["tasks"]
  labels?: { calm: string; sleep: string; focus: string }
} & Partial<Parameters<typeof CardComponent>[0]>
let DashboardView: typeof ViewComponent
let CheckinCard: typeof CardComponent
let store: typeof import("@/lib/dataStore")
let props: Props
let tree: ReactElement
let dayKey: string | null

function render() {
  const day = DashboardView(props) as ReactElement<Props & { today: string }>
  if (day.key !== dayKey) {
    host.cleanups.splice(0).forEach(cleanup => cleanup())
    host.slots = []; dayKey = day.key
  }
  for (let turns = 0; turns < 20; turns++) {
    host.cursor = 0; host.changed = false
    tree = (day.type as (values: typeof day.props) => ReactElement)(day.props)
    host.effects.splice(0).forEach(effect => effect())
    if (!host.changed) return
  }
  throw new Error("Today did not settle")
}
function nodes(node: ReactNode): ReactElement<NodeProps>[] {
  if (Array.isArray(node)) return node.flatMap(nodes)
  if (!node || typeof node !== "object" || !("props" in node)) return []
  const element = node as ReactElement<NodeProps>
  return [element, ...nodes(element.props.children)]
}
function card() { return nodes(tree).find(node => node.type === CheckinCard)!.props }
function ringLabels() { return nodes(tree).find(node => node.props.labels)!.props.labels! }
function gentle() { return nodes(tree).some(node => node.props.children === "Go gently today") }
function taskCount() { return nodes(tree).find(node => node.props.tasks)!.props.tasks!.length }
const hardAnswers = { mood: 2, energy: 5, stress: 9, sleep_hours: 6 }
const ordinaryAnswers = { mood: 7, energy: 8, stress: 3, sleep_hours: 8 }

beforeEach(async () => {
  host.guest = true
  clock.today = "2026-10-02"
  host.cursor = 0; host.slots = []; host.effects = []; host.cleanups = []; dayKey = null
  const saved = new Map<string, string>()
  vi.stubGlobal("window", Object.assign(new EventTarget(), { localStorage: {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => saved.set(key, value),
    removeItem: (key: string) => saved.delete(key),
  } }))
  vi.resetModules()
  store = await import("@/lib/dataStore")
  ;({ DashboardView } = await import("@/components/dashboard/dashboard-view"))
  ;({ CheckinCard } = await import("@/components/dashboard/checkin-card"))
  props = {
    user: { email: "test@example.com" }, serverToday: clock.today, checkin: null,
    metrics: { date: clock.today, load_score: 42, explanation: "A steady day." },
    tasks: Array.from({ length: 6 }, (_, i) => ({ id: String(i), title: `Task ${i}`, status: "todo", priority: i + 1 })),
    week: buildWeek(clock.today, {}, {}), streak: 0, checkinDates: [], focusMinutesToday: 25,
  }
  for (let i = 0; i < 6; i++) store.addTask({ title: `Task ${i}`, priority: "high", status: "open", dueDate: clock.today })
  render()
})
afterEach(() => {
  host.cleanups.forEach(cleanup => cleanup())
  vi.unstubAllGlobals(); vi.unstubAllEnvs()
})

function saveGuest() {
  // The real card calls its parent's callback only after this synchronous commit.
  const onSaved = card().onSaved!
  store.upsertTodayCheckin({ date: clock.today, mood: 2, energy: 5, stress: 9, sleepHours: 6 })
  expect(card().current).toEqual(hardAnswers)
  expect(card().focusSummaryOnMount).toBe(false)
  onSaved(hardAnswers, clock.today); render()
}

describe("Today saved check-in reconciliation", () => {
  it("follows a subscribed replacement after save across summary, hard state, rings and tasks", () => {
    saveGuest()
    expect(gentle()).toBe(true)
    expect(taskCount()).toBe(1)
    const incoming = { ...store.exportAll(), checkins: [{ date: clock.today, mood: 7, energy: 8, stress: 3, sleepHours: 8 }] }
    // Another tab commits the same snapshot key, then our mounted store receives its event.
    window.localStorage.setItem("mindos:data:v1", JSON.stringify(incoming))
    window.dispatchEvent(Object.assign(new Event("storage"), { key: "mindos:data:v1" }))
    expect(card().current).toEqual(ordinaryAnswers)
    expect(gentle()).toBe(false)
    expect(taskCount()).toBe(5)
    expect(ringLabels()).toEqual({ focus: "0 of 120 min", calm: "7 of 10", sleep: "8 h" })
    expect(nodes(tree).filter(node => node.props.href === "/focus?autostart=1&minutes=10")).toHaveLength(0)
  })

  it("returns to the empty check-in and missing rings when an import removes the saved record", () => {
    saveGuest()
    store.importAll({ ...store.exportAll(), checkins: [] })
    expect(card().current).toBeNull()
    expect(gentle()).toBe(false)
    expect(ringLabels()).toEqual({ focus: "0 of 120 min", calm: "Not logged", sleep: "Not logged" })
    expect(taskCount()).toBe(5)
  })

  it("keeps first-save summary focus separate from answers and consumes its marker", () => {
    saveGuest()
    expect(card().focusSummaryOnMount).toBe(true)
    card().onSummaryFocused!(); render()
    expect(card().focusSummaryOnMount).not.toBe(true)
    expect(card().current).toEqual(hardAnswers)
    store.resetAll()
    expect(card().current).toBeNull()
    expect(card().focusSummaryOnMount).not.toBe(true)
  })

  it("allows signed-in optimism until a refreshed check-in payload supersedes it", () => {
    host.guest = false; render()
    card().onSaved!(hardAnswers, clock.today); render()
    expect(card().current).toEqual(hardAnswers)
    expect(gentle()).toBe(true)
    expect(ringLabels().sleep).toBe("6 h")
    render()
    expect(card().current).toEqual(hardAnswers)
    props = { ...props, checkin: { date: clock.today, ...ordinaryAnswers }, week: buildWeek(clock.today, {}, { [clock.today]: 8 }) }
    render()
    expect(card().current).toEqual(props.checkin)
    expect(gentle()).toBe(false)
    expect(taskCount()).toBe(5)
    expect(ringLabels()).toEqual({ focus: "25 of 120 min", calm: "7 of 10", sleep: "8 h" })
  })

  it("retires signed-in optimism on a refreshed null payload and preserves missing dimensions", () => {
    host.guest = false; render()
    card().onSaved!(hardAnswers, clock.today); render()
    props = { ...props, week: buildWeek(clock.today, {}, {}) }; render()
    expect(card().current).toBeNull()
    expect(gentle()).toBe(false)
    props = { ...props, checkin: { date: clock.today, mood: 2, stress: null, energy: null, sleep_hours: null } }; render()
    expect(card().current).toEqual(props.checkin)
    expect(gentle()).toBe(false)
    expect(ringLabels()).toEqual({ focus: "25 of 120 min", calm: "Not logged", sleep: "Not logged" })
  })

  it("ignores mismatched dates and keeps a late prior-day callback isolated from the new day", () => {
    host.guest = false; render()
    const oldOnSaved = card().onSaved!
    oldOnSaved(hardAnswers, "2026-10-01"); render()
    expect(card().current).toBeNull()
    expect(card().focusSummaryOnMount).not.toBe(true)
    clock.today = "2026-10-03"; render()
    oldOnSaved(hardAnswers, "2026-10-02"); render()
    expect(card().current).toBeNull()
    expect(card().focusSummaryOnMount).not.toBe(true)
    expect(gentle()).toBe(false)
  })
})
