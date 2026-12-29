import type { ReactElement, ReactNode } from "react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

// Drives the real editor's callbacks without a DOM package, like focus-timer.test.ts.
const host = vi.hoisted(() => ({ cursor: 0, slots: [] as unknown[], effects: [] as (() => void)[] }))
vi.mock("@/components/guest-mode-provider", () => ({ useGuestMode: () => true }))
vi.mock("@/app/actions/journal", () => ({}))
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }))
vi.mock("react", async importOriginal => ({
  ...await importOriginal<typeof import("react")>(),
  useState: (initial: unknown) => {
    const i = host.cursor++
    if (!(i in host.slots)) host.slots[i] = initial
    return [host.slots[i], (next: unknown) => { host.slots[i] = next }]
  },
  useRef: (initial: unknown) => {
    const i = host.cursor++
    return host.slots[i] ??= { current: initial }
  },
  useMemo: (make: () => unknown) => make(),
  useEffect: (effect: () => void, deps?: unknown[]) => {
    const i = host.cursor++
    if (!deps || !(i in host.slots)) host.effects.push(effect)
    host.slots[i] = true
  },
  useSyncExternalStore: (_subscribe: unknown, snapshot: () => unknown) => snapshot(),
  useTransition: () => [false, (run: () => void) => run()],
}))

type Props = { children?: ReactNode; id?: string; value?: string; onClick?: () => void; onChange?: (event: unknown) => void }
let store: typeof import("@/lib/dataStore")
let JournalView: typeof import("@/components/journal/journal-view").JournalView
let tree: ReactElement

function nodes(node: ReactNode): ReactElement<Props>[] {
  if (Array.isArray(node)) return node.flatMap(nodes)
  if (!node || typeof node !== "object" || !("props" in node)) return []
  const element = node as ReactElement<Props>
  return [element, ...nodes(element.props.children)]
}
function render() {
  host.cursor = 0
  tree = JournalView({ initialEntries: [], serverToday: "2026-10-02", serverCheckin: null })
  host.effects.splice(0).forEach(effect => effect())
}
const body = () => nodes(tree).find(node => node.props.id === "journal-body")!
function type(text: string) { body().props.onChange!({ target: { value: text } }); render() }
function save() { nodes(tree).find(node => node.props.children === "Save")!.props.onClick!(); render() }

beforeEach(async () => {
  host.slots = []; host.effects = []
  const saved = new Map<string, string>()
  vi.stubGlobal("window", Object.assign(new EventTarget(), { localStorage: {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => { saved.set(key, value) },
    removeItem: (key: string) => { saved.delete(key) },
  } }))
  vi.resetModules()
  store = await import("@/lib/dataStore")
  ;({ JournalView } = await import("@/components/journal/journal-view"))
})
afterEach(() => vi.unstubAllGlobals())

it("reports unsaved text only while there is some", () => {
  render()
  expect(store.unsavedBeforeSwitch()).toBeNull()
  type("A draft")
  expect(store.unsavedBeforeSwitch()).toBe("Your unsaved journal text")
  save()
  expect(store.unsavedBeforeSwitch()).toBeNull()
  type("A draft, edited")
  expect(store.unsavedBeforeSwitch()).toBe("Your unsaved journal text")
})

it("never says a missing entry was updated, and keeps the text so it can be saved again", async () => {
  const { toast } = await import("sonner")
  render(); type("First version"); save()
  store.deleteJournalEntryLocal(store.listJournal()[0].id)
  render(); type("Edited version")
  vi.mocked(toast.success).mockClear()
  save()
  expect(toast.success).not.toHaveBeenCalled()
  expect(toast.error).toHaveBeenCalledWith(expect.stringContaining("no longer exists"))
  expect(body().props.value).toBe("Edited version")
  save()
  expect(store.listJournal().map(entry => entry.body)).toEqual(["Edited version"])
})
