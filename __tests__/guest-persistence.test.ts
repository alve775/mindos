import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const task = {
  id: "f563946d-79a5-4cba-b185-48cccfdd051c",
  title: "Keep this task",
  priority: "med",
  status: "open",
  createdAt: "2026-09-30T09:00:00.000Z",
  updatedAt: "2026-09-30T09:00:00.000Z",
}
const checkin = { date: "2026-09-30", mood: 6, energy: 5, stress: 4, sleepHours: 7 }

let saved: Map<string, string>
let failWrites: boolean
let storage: Storage

beforeEach(() => {
  vi.resetModules()
  saved = new Map()
  failWrites = false
  storage = {
    get length() { return saved.size },
    clear: () => saved.clear(),
    getItem: key => saved.get(key) ?? null,
    key: i => [...saved.keys()][i] ?? null,
    removeItem: key => { saved.delete(key) },
    setItem: (key, value) => {
      if (failWrites) throw new DOMException("Storage is full", "QuotaExceededError")
      saved.set(key, value)
    },
  }
  vi.stubGlobal("window", Object.assign(new EventTarget(), { localStorage: storage }))
})

afterEach(() => vi.unstubAllGlobals())

describe("guest persistence", () => {
  it("keeps the old snapshot and stored data when a save fails, then lets the same input be retried", async () => {
    const store = await import("@/lib/dataStore")
    const existing = store.addTask({ title: "Existing", priority: "med", status: "open" })
    const before = store.listTasks()
    const beforeStorage = new Map(saved)
    let notifications = 0
    store.subscribe(() => { notifications++ })

    failWrites = true
    expect(() => store.addTask({ title: "Draft to retry", priority: "high", status: "open" })).toThrow(/save|storage/i)
    expect(store.listTasks()).toBe(before)
    expect(store.listTasks()).toEqual([existing])
    expect(saved).toEqual(beforeStorage)
    expect(notifications).toBe(0)

    failWrites = false
    store.addTask({ title: "Draft to retry", priority: "high", status: "open" })
    expect(store.listTasks().map(t => t.title)).toEqual(["Existing", "Draft to retry"])
    expect(notifications).toBe(1)
    vi.resetModules()
    expect((await import("@/lib/dataStore")).listTasks().map(t => t.title)).toEqual(["Existing", "Draft to retry"])
  })

  it("does not replace a check-in or settings in memory after failed writes", async () => {
    const store = await import("@/lib/dataStore")
    store.upsertTodayCheckin(checkin)
    store.updateSettings({ profileName: "Existing name" })
    const oldCheckins = store.listCheckins()
    const oldSettings = store.getSettings()
    failWrites = true
    expect(() => store.upsertTodayCheckin({ ...checkin, mood: 9 })).toThrow()
    expect(() => store.updateSettings({ profileName: "Unsaved name" })).toThrow()
    expect(store.listCheckins()).toBe(oldCheckins)
    expect(store.getSettings()).toBe(oldSettings)
  })

  it("keeps an unfinished session retryable when completion cannot be saved", async () => {
    const store = await import("@/lib/dataStore")
    const session = store.startSessionLocal({ startTime: task.createdAt, durationMinutes: 25, type: "focus" })
    failWrites = true
    expect(() => store.completeSessionLocal(session.id, "2026-09-30T09:25:00.000Z")).toThrow()
    expect(store.listSessions()[0].endTime).toBeUndefined()
    failWrites = false
    store.completeSessionLocal(session.id, "2026-09-30T09:25:00.000Z")
    expect(store.listSessions()[0].endTime).toBe("2026-09-30T09:25:00.000Z")
  })

  it("reads existing per-table storage and preserves it through a save and reload", async () => {
    saved.set("mindos:tasks", JSON.stringify([task]))
    saved.set("mindos:checkins", JSON.stringify([checkin]))
    const store = await import("@/lib/dataStore")
    expect(store.listTasks()[0].title).toBe(task.title)
    store.addJournalEntry({ body: "New journal entry" })
    vi.resetModules()
    const reloaded = await import("@/lib/dataStore")
    expect(reloaded.listTasks()[0].title).toBe(task.title)
    expect(reloaded.listCheckins()).toEqual([checkin])
    expect(reloaded.listJournal()[0].body).toBe("New journal entry")
  })

  it("does not overwrite another tab's journal while saving tasks", async () => {
    const firstTab = await import("@/lib/dataStore")
    firstTab.addTask({ title: "One", priority: "med", status: "open" })
    vi.resetModules()
    const secondTab = await import("@/lib/dataStore")
    secondTab.addJournalEntry({ body: "Saved in another tab" })
    firstTab.addTask({ title: "Two", priority: "med", status: "open" })
    vi.resetModules()
    expect((await import("@/lib/dataStore")).listJournal()[0]?.body).toBe("Saved in another tab")
  })

  it("rejects invalid settings without making the whole saved snapshot unreadable", async () => {
    const store = await import("@/lib/dataStore")
    store.addTask({ title: "Keep this", priority: "med", status: "open" })
    const beforeStorage = new Map(saved)
    expect(() => store.updateSettings({ pomodoro: { focus: -1, short: 5, long: 15 } })).toThrow()
    expect(saved).toEqual(beforeStorage)
    vi.resetModules()
    expect((await import("@/lib/dataStore")).listTasks()[0].title).toBe("Keep this")
  })

  it("refreshes subscribed snapshots when another tab changes the data", async () => {
    const firstTab = await import("@/lib/dataStore")
    firstTab.addTask({ title: "One", priority: "med", status: "open" })
    let notifications = 0
    const unsubscribe = firstTab.subscribe(() => { notifications++ })
    vi.resetModules()
    const secondTab = await import("@/lib/dataStore")
    secondTab.addTask({ title: "Two", priority: "med", status: "open" })
    const event = new Event("storage")
    Object.defineProperty(event, "key", { value: [...saved.keys()][0] })
    window.dispatchEvent(event)
    expect(firstTab.listTasks().map(t => t.title)).toEqual(["One", "Two"])
    expect(notifications).toBe(1)
    unsubscribe()
  })
})

describe("guest imports", () => {
  it.each([
    null,
    [],
    {},
    { unknown: [] },
    { tasks: {} },
    { tasks: [{ ...task, priority: "urgent" }] },
    { tasks: [{ ...task, dueDate: "2026-02-30" }] },
    { tasks: [{ ...task, createdAt: "yesterday" }] },
    { checkins: [{ ...checkin, mood: 99 }] },
    { checkins: [{ ...checkin, date: "2026-02-30" }] },
    { journal: [{ id: task.id, createdAt: task.createdAt, body: 42 }] },
    { focusSessions: [{ id: task.id, startTime: task.createdAt, durationMinutes: 25, type: "other", distractions: 0 }] },
    { settings: { pomodoro: { focus: -1, short: 5, long: 15 } } },
    { settings: { theme: "unknown" } },
  ].map(input => [input]))("rejects malformed data without changing existing data: %j", async input => {
    const store = await import("@/lib/dataStore")
    store.addTask({ title: "Keep this", priority: "med", status: "open" })
    const before = store.listTasks()
    const beforeStorage = new Map(saved)
    expect(() => store.importAll(input as never)).toThrow()
    expect(store.listTasks()).toBe(before)
    expect(saved).toEqual(beforeStorage)
  })

  it("validates the entire file before replacing any valid section", async () => {
    const store = await import("@/lib/dataStore")
    store.upsertTodayCheckin(checkin)
    const beforeStorage = new Map(saved)
    expect(() => store.importAll({ checkins: [{ ...checkin, mood: 9 }], tasks: {} } as never)).toThrow()
    expect(store.listCheckins()[0].mood).toBe(6)
    expect(saved).toEqual(beforeStorage)
  })

  it("leaves every section unchanged when an import cannot be persisted", async () => {
    const store = await import("@/lib/dataStore")
    store.upsertTodayCheckin(checkin)
    store.addTask({ title: "Keep this", priority: "med", status: "open" })
    const before = store.exportAll()
    const beforeStorage = new Map(saved)
    failWrites = true
    expect(() => store.importAll({ checkins: [{ ...checkin, mood: 9 }], tasks: [task] } as never)).toThrow()
    expect(store.exportAll()).toEqual(before)
    expect(saved).toEqual(beforeStorage)
  })

  it("restores an export, including optional and unfinished session fields", async () => {
    const store = await import("@/lib/dataStore")
    store.addTask({ title: "Original", priority: "low", status: "open", dueDate: null })
    store.startSessionLocal({ startTime: task.createdAt, durationMinutes: 25, type: "focus", notes: "" })
    store.addJournalEntry({ title: "", body: "Reflection", tags: [] })
    const exported = store.exportAll()
    store.resetAll()
    store.importAll(JSON.parse(JSON.stringify(exported)))
    vi.resetModules()
    expect((await import("@/lib/dataStore")).exportAll()).toEqual(exported)
  })
})
