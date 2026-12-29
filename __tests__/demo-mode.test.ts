import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { format, subDays } from "date-fns"
import { guestDataSchema } from "@/lib/guest-data-schema"
import { buildSampleData } from "@/lib/sample-data"

const personalTask = {
  id: "f563946d-79a5-4cba-b185-48cccfdd051c",
  title: "Personal secret task",
  priority: "high" as const,
  status: "open" as const,
  dueDate: "2026-12-29",
  createdAt: "2026-12-28T09:00:00.000Z",
  updatedAt: "2026-12-28T09:00:00.000Z",
}

const personalSnapshot = {
  checkins: [{ date: "2026-12-29", mood: 4, energy: 4, stress: 7, sleepHours: 6 }],
  tasks: [personalTask],
  journal: [{ id: "p-j-1", createdAt: "2026-12-29T08:00:00.000Z", body: "Personal journal entry" }],
  focusSessions: [],
  settings: { profileName: "PersonalUser", theme: "light" as const, pomodoro: { focus: 25, short: 5, long: 15 }, weekStart: "monday" as const },
}

let localMap: Map<string, string>
let sessionMap: Map<string, string>
let readLog: string[]
let writeLog: string[]
let deleteLog: string[]
let windowLocation: { search: string; href: string }
let historyReplace: ReturnType<typeof vi.fn>

function makeStorage(map: Map<string, string>, track: boolean): Storage {
  return {
    get length() { return map.size },
    clear: () => map.clear(),
    getItem: key => {
      if (track) readLog.push(key)
      return map.get(key) ?? null
    },
    key: i => [...map.keys()][i] ?? null,
    removeItem: key => {
      if (track) deleteLog.push(key)
      map.delete(key)
    },
    setItem: (key, value) => {
      if (track) writeLog.push(key)
      map.set(key, value)
    },
  }
}

function stubBrowser(search = "") {
  windowLocation = { search, href: `http://127.0.0.1:3000/${search}` }
  historyReplace = vi.fn((_state: unknown, _title: string, nextUrl: string) => {
    const parsed = new URL(nextUrl, "http://127.0.0.1:3000")
    windowLocation.search = parsed.search
    windowLocation.href = parsed.toString()
  })
  vi.stubGlobal(
    "window",
    Object.assign(new EventTarget(), {
      localStorage: makeStorage(localMap, true),
      sessionStorage: makeStorage(sessionMap, false),
      location: windowLocation,
      history: { state: null, replaceState: historyReplace },
    }),
  )
}

beforeEach(() => {
  vi.resetModules()
  localMap = new Map()
  sessionMap = new Map()
  readLog = []
  writeLog = []
  deleteLog = []
  stubBrowser("")
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe("buildSampleData", () => {
  it.each([
    ["mid-day", new Date(2026, 11, 29, 14, 30, 0)],
    ["00:02 AM", new Date(2026, 11, 29, 0, 2, 0)],
    ["00:20 AM", new Date(2026, 11, 29, 0, 20, 0)],
  ])("produces a valid 7-day dataset with no future timestamps at %s", (_label, now) => {
    const sample = buildSampleData(now)
    expect(guestDataSchema.safeParse(sample).success).toBe(true)

    const expectedDates = Array.from({ length: 7 }, (_, i) => format(subDays(now, 6 - i), "yyyy-MM-dd"))
    expect(sample.checkins.map(c => c.date)).toEqual(expectedDates)

    const nowMs = now.getTime()
    for (const entry of sample.journal) {
      expect(Date.parse(entry.createdAt)).toBeLessThanOrEqual(nowMs)
    }
    for (const session of sample.focusSessions) {
      expect(Date.parse(session.startTime)).toBeLessThanOrEqual(nowMs)
      expect(session.endTime).toBeTruthy()
      expect(Date.parse(session.endTime!)).toBeLessThanOrEqual(nowMs)
      expect(Date.parse(session.endTime!)).toBeGreaterThanOrEqual(Date.parse(session.startTime))
    }
    for (const task of sample.tasks) {
      expect(Date.parse(task.createdAt)).toBeLessThanOrEqual(nowMs)
      expect(Date.parse(task.updatedAt)).toBeLessThanOrEqual(nowMs)
    }
  })

  it("includes varied sleep, mood, stress and rated focus sessions", () => {
    const sample = buildSampleData(new Date(2026, 11, 29, 14, 30, 0))
    const moods = sample.checkins.map(c => c.mood)
    const sleeps = sample.checkins.map(c => c.sleepHours)
    expect(Math.max(...moods) - Math.min(...moods)).toBeGreaterThanOrEqual(4)
    expect(Math.max(...sleeps) - Math.min(...sleeps)).toBeGreaterThanOrEqual(2.5)
    expect(sample.focusSessions.every(s => s.perceivedDifficulty != null && s.perceivedFocus != null)).toBe(true)
  })
})

describe("demo mode isolation", () => {
  it("enters demo directly from /?demo=1 without ever reading or exposing personal data", async () => {
    localMap.set("mindos:data:v1", JSON.stringify(personalSnapshot))
    localMap.set("mindos:tasks", JSON.stringify([personalTask]))
    stubBrowser("?demo=1")

    const store = await import("@/lib/dataStore")
    expect(store.getGuestViewMode()).toBe("demo")
    expect(store.listTasks().map(t => t.title)).not.toContain(personalTask.title)
    expect(store.listJournal().map(e => e.body)).not.toContain("Personal journal entry")
    expect(store.getSettings().profileName).toBe("Alex")
    expect(readLog).not.toContain("mindos:data:v1")
    expect(readLog).not.toContain("mindos:tasks")
    expect(writeLog).not.toContain("mindos:data:v1")
    expect(deleteLog).not.toContain("mindos:data:v1")
    expect(deleteLog).not.toContain("mindos:tasks")
  })

  it("never modifies personal or legacy keys across demo mutations, imports, settings and reset", async () => {
    localMap.set("mindos:data:v1", JSON.stringify(personalSnapshot))
    localMap.set("mindos:tasks", JSON.stringify([personalTask]))
    const originalPersonal = localMap.get("mindos:data:v1")
    const originalLegacy = localMap.get("mindos:tasks")

    const store = await import("@/lib/dataStore")
    store.enterDemoMode()
    writeLog = []
    deleteLog = []

    store.addTask({ title: "Demo edit task", priority: "low", status: "open" })
    store.addJournalEntry({ body: "Demo note" })
    store.updateSettings({ profileName: "DemoName" })
    store.importAll({ checkins: [{ date: "2026-12-29", mood: 9, energy: 9, stress: 1, sleepHours: 9 }] })
    expect(store.listCheckins()).toHaveLength(1)

    // Resetting demo restores the original 7-day sample data instead of leaving it empty.
    store.resetAll()
    expect(store.listCheckins()).toHaveLength(7)
    expect(store.getSettings().profileName).toBe("Alex")
    expect(store.listTasks().map(t => t.title)).not.toContain("Demo edit task")

    expect(localMap.get("mindos:data:v1")).toBe(originalPersonal)
    expect(localMap.get("mindos:tasks")).toBe(originalLegacy)
    expect(writeLog.every(key => key.startsWith("mindos:demo:"))).toBe(true)
    expect(deleteLog).toEqual([])
  })

  it("keeps demo data untouched when personal reset runs", async () => {
    const store = await import("@/lib/dataStore")
    store.enterDemoMode()
    const demoBefore = localMap.get("mindos:demo:v1")
    store.exitDemoMode()
    store.addTask({ title: "My real task", priority: "med", status: "open" })
    store.resetAll()
    expect(localMap.get("mindos:demo:v1")).toBe(demoBefore)
    expect(store.listTasks()).toEqual([])
  })

  it("clears in-memory caches on mode switches and ignores storage events from the other store", async () => {
    localMap.set("mindos:data:v1", JSON.stringify(personalSnapshot))
    const store = await import("@/lib/dataStore")
    expect(store.listTasks()[0].title).toBe(personalTask.title)

    store.enterDemoMode()
    expect(store.listTasks().every(t => t.title !== personalTask.title)).toBe(true)

    let notifications = 0
    const unsub = store.subscribe(() => { notifications++ })
    const personalEvent = new Event("storage")
    Object.defineProperty(personalEvent, "key", { value: "mindos:data:v1" })
    window.dispatchEvent(personalEvent)
    expect(notifications).toBe(0)

    const demoEvent = new Event("storage")
    Object.defineProperty(demoEvent, "key", { value: "mindos:demo:v1" })
    window.dispatchEvent(demoEvent)
    expect(notifications).toBe(1)
    unsub()

    store.exitDemoMode()
    expect(store.listTasks()[0].title).toBe(personalTask.title)
  })

  it("rebuilds demo data when the stored demo date is from an earlier day", async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 28, 12, 0, 0))
    const dayOne = await import("@/lib/dataStore")
    dayOne.enterDemoMode()
    expect(localMap.get("mindos:demo:date")).toBe("2026-12-28")

    vi.resetModules()
    vi.setSystemTime(new Date(2026, 11, 29, 12, 0, 0))
    stubBrowser("")
    sessionMap.set("mindos:tab-mode", "demo")
    const dayTwo = await import("@/lib/dataStore")
    expect(dayTwo.listCheckins().at(-1)?.date).toBe("2026-12-29")
    expect(localMap.get("mindos:demo:date")).toBe("2026-12-29")
  })

  it("treats unreadable personal snapshot or legacy data as unreadable and refuses overwrite", async () => {
    localMap.set("mindos:data:v1", "{not valid json")
    const store = await import("@/lib/dataStore")
    expect(store.inspectPersonalStorage()).toBe("unreadable")
    expect(store.getGuestViewMode()).toBe("unreadable")
    expect(() => store.addTask({ title: "Do not overwrite", priority: "low", status: "open" })).toThrow()
    expect(localMap.get("mindos:data:v1")).toBe("{not valid json")

    vi.resetModules()
    localMap.clear()
    localMap.set("mindos:tasks", JSON.stringify([{ bad: true }]))
    const legacyStore = await import("@/lib/dataStore")
    expect(legacyStore.inspectPersonalStorage()).toBe("unreadable")
    expect(legacyStore.getGuestViewMode()).toBe("unreadable")
  })

  it("removes ?demo=1 from the address in a way the router keeps, and leaves other parameters", async () => {
    stubBrowser("?demo=1&minutes=10")
    const store = await import("@/lib/dataStore")
    expect(store.getGuestViewMode()).toBe("demo")
    store.stripDemoParamFromUrl()
    expect(historyReplace).toHaveBeenCalledWith(null, "", "/?minutes=10")
    expect(store.getGuestViewMode()).toBe("demo")
  })

  it("discards unfinished work in the old store before switching, and counts each switch", async () => {
    const store = await import("@/lib/dataStore")
    store.enterDemoMode()
    const before = store.getModeEpoch()
    const seen: boolean[] = []
    const unregister = store.registerModeGuard({ unsaved: () => "Your draft", discard: () => { seen.push(store.isDemoMode()) } })
    expect(store.unsavedBeforeSwitch()).toBe("Your draft")
    store.exitDemoMode()
    expect(seen).toEqual([true])
    expect(store.isDemoMode()).toBe(false)
    expect(store.getModeEpoch()).toBe(before + 1)
    unregister()
    expect(store.unsavedBeforeSwitch()).toBeNull()
  })

  it("restores the demo without touching personal data, and does nothing outside the demo", async () => {
    localMap.set("mindos:data:v1", JSON.stringify(personalSnapshot))
    const store = await import("@/lib/dataStore")
    store.restoreDemo()
    expect(store.listTasks()[0].title).toBe(personalTask.title)
    store.enterDemoMode()
    store.addTask({ title: "Extra", priority: "low", status: "open" })
    const epoch = store.getModeEpoch()
    store.restoreDemo()
    expect(store.getModeEpoch()).toBe(epoch + 1)
    expect(store.listTasks().map(t => t.title)).not.toContain("Extra")
    expect(localMap.get("mindos:data:v1")).toBe(JSON.stringify(personalSnapshot))
  })

  it("blocks saves over unreadable older data, offers a raw copy, and saves again after a reset", async () => {
    const broken = JSON.stringify([{ bad: true }])
    localMap.set("mindos:tasks", broken)
    const store = await import("@/lib/dataStore")
    expect(() => store.updateSettings({ profileName: "New" })).toThrow(/can't be read/)
    expect(() => store.addJournalEntry({ body: "New" })).toThrow(/can't be read/)
    expect(localMap.has("mindos:data:v1")).toBe(false)
    expect(localMap.get("mindos:tasks")).toBe(broken)
    expect(store.getGuestViewMode()).toBe("unreadable")
    expect(store.exportUnreadable().records).toEqual({ "mindos:tasks": broken })

    store.resetAll()
    store.addJournalEntry({ body: "Fresh start" })
    expect(store.listJournal()[0].body).toBe("Fresh start")
  })
})

describe("sample wording", () => {
  it("never names a day, because the dates move", () => {
    const { tasks, journal, focusSessions } = buildSampleData(new Date(2026, 11, 29, 14, 30, 0))
    expect(JSON.stringify([tasks, journal, focusSessions]))
      .not.toMatch(/\b(mon|tues|wednes|thurs|fri|satur|sun)day|weekend|midweek/i)
  })
})
