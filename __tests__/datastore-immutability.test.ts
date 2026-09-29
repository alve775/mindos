import { beforeEach, describe, expect, it } from "vitest"
import {
  addJournalEntry,
  addTask,
  listCheckins,
  listJournal,
  listTasks,
  resetAll,
  toggleTaskStatusLocal,
  updateJournalEntryLocal,
  updateTaskLocal,
  upsertTodayCheckin,
} from "@/lib/dataStore"

// useSyncExternalStore re-renders only when the snapshot's identity changes, so every write to the
// guest store must produce a NEW array. Mutating in place saved the data but left lists stale on screen.
beforeEach(() => resetAll())

const task = { title: "Write", priority: "med" as const, status: "open" as const, dueDate: null }

describe("guest store gives subscribers a new snapshot after each write", () => {
  it("addTask", () => {
    const before = listTasks()
    const t = addTask(task)
    expect(listTasks()).not.toBe(before)
    expect(listTasks()).toEqual([t])
    expect(before).toHaveLength(0) // the old snapshot was not modified
  })

  it("updateTaskLocal", () => {
    const t = addTask(task)
    const before = listTasks()
    updateTaskLocal(t.id, { title: "Renamed" })
    expect(listTasks()).not.toBe(before)
    expect(listTasks()[0].title).toBe("Renamed")
    expect(before[0].title).toBe("Write")
  })

  it("toggleTaskStatusLocal", () => {
    const t = addTask(task)
    const before = listTasks()
    toggleTaskStatusLocal(t.id)
    expect(listTasks()).not.toBe(before)
    expect(listTasks()[0].status).toBe("done")
    expect(before[0].status).toBe("open")
    toggleTaskStatusLocal(t.id)
    expect(listTasks()[0].status).toBe("open")
  })

  it("addJournalEntry puts the newest first", () => {
    const first = addJournalEntry({ body: "one" })
    const before = listJournal()
    const second = addJournalEntry({ body: "two" })
    expect(listJournal()).not.toBe(before)
    expect(listJournal().map(e => e.id)).toEqual([second.id, first.id])
    expect(before).toHaveLength(1)
  })

  it("updateJournalEntryLocal", () => {
    const e = addJournalEntry({ body: "draft" })
    const before = listJournal()
    updateJournalEntryLocal(e.id, { body: "final" })
    expect(listJournal()).not.toBe(before)
    expect(listJournal()[0].body).toBe("final")
    expect(before[0].body).toBe("draft")
  })

  it("upsertTodayCheckin inserts, then replaces the same day", () => {
    const empty = listCheckins()
    upsertTodayCheckin({ date: "2026-09-29", mood: 5, energy: 5, stress: 5, sleepHours: 7 })
    const one = listCheckins()
    expect(one).not.toBe(empty)
    expect(one).toHaveLength(1)

    upsertTodayCheckin({ date: "2026-09-29", mood: 8, energy: 5, stress: 5, sleepHours: 7 })
    const replaced = listCheckins()
    expect(replaced).not.toBe(one)
    expect(replaced).toHaveLength(1)
    expect(replaced[0].mood).toBe(8)
    expect(one[0].mood).toBe(5)
  })

  it("returns null and leaves the snapshot alone for an unknown id", () => {
    addTask(task)
    const before = listTasks()
    expect(updateTaskLocal("nope", { title: "x" })).toBeNull()
    expect(toggleTaskStatusLocal("nope")).toBeNull()
    expect(listTasks()).toBe(before)
  })
})
