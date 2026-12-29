// Client-side data store wrapper for guest mode (localStorage)
// One persisted snapshot makes imports atomic; legacy per-table keys remain readable.

import { format } from "date-fns"
import { computeLoadScore, summarizeSessions } from "@/lib/cognitive-score"
import { guestDataImportSchema, guestDataSchema } from "@/lib/guest-data-schema"

export type Checkin = {
  date: string
  mood: number
  energy: number
  stress: number
  sleepHours: number
}

export type Task = {
  id: string
  title: string
  description?: string
  priority: "low" | "med" | "high"
  dueDate?: string | null
  status: "open" | "done"
  estimatedMinutes?: number | null
  createdAt: string
  updatedAt: string
}

export type JournalEntry = {
  id: string
  createdAt: string
  title?: string
  body: string
  tags?: string[]
  mood?: number
}

export type FocusSession = {
  id: string
  startTime: string
  endTime?: string
  durationMinutes: number
  type: "focus" | "short" | "long"
  taskId?: string
  notes?: string
  distractions: number
  // 1-10, set when the user rates the session after it ends (undefined = unrated)
  perceivedDifficulty?: number
  perceivedFocus?: number
}

export type Settings = {
  profileName?: string
  theme?: "light" | "dark"
  pomodoro?: {
    focus: number
    short: number
    long: number
  }
  weekStart?: "sunday" | "monday"
}

const DEFAULT_SETTINGS: Settings = {
  profileName: "guest",
  theme: "light",
  pomodoro: { focus: 25, short: 5, long: 15 },
  weekStart: "monday",
}

const NS = "mindos"
const SNAPSHOT_KEY = `${NS}:data:v1`
const keys = {
  checkins: `${NS}:checkins`,
  tasks: `${NS}:tasks`,
  journal: `${NS}:journal`,
  focusSessions: `${NS}:focusSessions`,
  settings: `${NS}:settings`,
}

type Listener = () => void
const listeners = new Set<Listener>()

export function subscribe(listener: Listener) {
  const first = listeners.size === 0
  listeners.add(listener)
  if (first && typeof window !== "undefined") window.addEventListener?.("storage", handleStorageChange)
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0 && typeof window !== "undefined") window.removeEventListener?.("storage", handleStorageChange)
  }
}

function notify() {
  listeners.forEach(l => l())
}

function read<T>(key: keyof typeof keys, fallback: T): T {
  if (typeof window === "undefined") return fallback
  try {
    const snapshot = window.localStorage.getItem(SNAPSHOT_KEY)
    if (snapshot) return guestDataSchema.parse(JSON.parse(snapshot))[key] as T
    const raw = window.localStorage.getItem(keys[key])
    return raw ? guestDataSchema.shape[key].parse(JSON.parse(raw)) as T : fallback
  } catch {
    return fallback
  }
}

// Internal caches to keep snapshot identity stable between renders
let cacheCheckins: Checkin[] | null = null
let cacheTasks: Task[] | null = null
let cacheJournal: JournalEntry[] | null = null
let cacheSessions: FocusSession[] | null = null
let cacheSettings: Settings | null = null

function handleStorageChange(event: StorageEvent) {
  if (event.storageArea && event.storageArea !== window.localStorage) return
  if (event.key !== null && event.key !== SNAPSHOT_KEY && !Object.values(keys).includes(event.key)) return
  cacheCheckins = cacheTasks = cacheJournal = cacheSessions = null
  cacheSettings = null
  notify()
}

export class GuestStorageError extends Error {
  constructor() {
    super("Could not save to browser storage. Your changes have not been saved. Free some space or allow storage for this site, then try again.")
    this.name = "GuestStorageError"
  }
}

// Publish new snapshots only after persistence succeeds. A failed write leaves caches and
// subscribers untouched, so callers can retain their draft and safely offer a retry.
function commit(updates: Partial<ReturnType<typeof exportAll>>) {
  let current = exportAll()
  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(SNAPSHOT_KEY)
      // Merge with the latest persisted state so a task save cannot overwrite another
      // tab's journal or settings. The merged result is validated before any write.
      if (raw) current = { ...current, ...JSON.parse(raw) }
    } catch {
      throw new GuestStorageError()
    }
  }
  const parsed = guestDataSchema.safeParse({ ...current, ...updates })
  if (!parsed.success) throw new Error("Some values are invalid. Check your input and try again. Your changes have not been saved.")
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(parsed.data))
    } catch {
      throw new GuestStorageError()
    }
  }
  cacheCheckins = parsed.data.checkins
  cacheTasks = parsed.data.tasks
  cacheJournal = parsed.data.journal
  cacheSessions = parsed.data.focusSessions
  cacheSettings = parsed.data.settings
  notify()
}

// Checkins
export function listCheckins(): Checkin[] {
  if (cacheCheckins) return cacheCheckins
  cacheCheckins = read<Checkin[]>("checkins", [])
  return cacheCheckins
}

export function upsertTodayCheckin(c: Omit<Checkin, "date"> & { date?: string }) {
  const date = c.date ?? format(new Date(), "yyyy-MM-dd")
  const all = listCheckins()
  const idx = all.findIndex(x => x.date === date)
  const next: Checkin = {
    date,
    mood: c.mood,
    energy: c.energy,
    stress: c.stress,
    sleepHours: c.sleepHours,
  }
  // New array each time: useSyncExternalStore only re-renders when the snapshot's identity changes
  const updated = idx >= 0 ? all.map((x, i) => (i === idx ? next : x)) : [...all, next]
  commit({ checkins: updated })
  return next
}

export function getTodayCheckin(): Checkin | undefined {
  const date = format(new Date(), "yyyy-MM-dd")
  return listCheckins().find(x => x.date === date)
}

// Guest-mode load score: same formula as signed-in mode (lib/cognitive-score.ts).
// `date` is a local "yyyy-MM-dd"; completed focus sessions (those with an endTime) are matched by local start day.
// Completed focus-type sessions (no breaks, no unfinished) that started on local day `date`
export function completedFocusSessionsOn(date: string, sessions: FocusSession[]) {
  return sessions.filter(
    s => s.type === "focus" && !!s.endTime && format(new Date(s.startTime), "yyyy-MM-dd") === date
  )
}

export function computeGuestLoad(date: string, checkin: Checkin | undefined, sessions: FocusSession[]) {
  const day = completedFocusSessionsOn(date, sessions)
  if (!checkin && day.length === 0) return { load: 0, explanation: "No data yet" }
  const summary = summarizeSessions(
    day.map(s => ({
      minutes: s.durationMinutes || 0,
      difficulty: s.perceivedDifficulty,
      focus: s.perceivedFocus,
      distractions: s.distractions || 0,
    }))
  )
  const { loadScore, explanation } = computeLoadScore({
    totalFocusMinutes: summary.totalFocusMinutes,
    avgDifficulty: summary.avgDifficulty,
    stress: checkin?.stress ?? 5,
    sleepHours: checkin?.sleepHours ?? 7,
    totalDistractions: summary.totalDistractions,
  })
  return { load: loadScore, explanation }
}

// Tasks
export function listTasks(): Task[] {
  if (cacheTasks) return cacheTasks
  cacheTasks = read<Task[]>("tasks", [])
  return cacheTasks
}

function saveTasks(tasks: Task[]) {
  commit({ tasks })
}

export function addTask(t: Omit<Task, "id" | "createdAt" | "updatedAt">) {
  const tasks = listTasks()
  const now = new Date().toISOString()
  const task: Task = { ...t, id: crypto.randomUUID(), createdAt: now, updatedAt: now }
  saveTasks([...tasks, task])
  return task
}

export function updateTaskLocal(id: string, updates: Partial<Task>) {
  const tasks = listTasks()
  const idx = tasks.findIndex(t => t.id === id)
  if (idx < 0) return null
  const updated = { ...tasks[idx], ...updates, updatedAt: new Date().toISOString() }
  saveTasks(tasks.map((t, i) => (i === idx ? updated : t)))
  return updated
}

export function deleteTaskLocal(id: string) {
  const tasks = listTasks().filter(t => t.id !== id)
  saveTasks(tasks)
}

export function toggleTaskStatusLocal(id: string) {
  const tasks = listTasks()
  const idx = tasks.findIndex(t => t.id === id)
  if (idx < 0) return null
  const status: Task["status"] = tasks[idx].status === "done" ? "open" : "done"
  const updated = { ...tasks[idx], status, updatedAt: new Date().toISOString() }
  saveTasks(tasks.map((t, i) => (i === idx ? updated : t)))
  return updated
}

export function topTasksForToday(limit = 3): Task[] {
  const today = format(new Date(), "yyyy-MM-dd")
  const tasks = listTasks()
  const filtered = tasks.filter(t => t.status === "open" && t.dueDate && t.dueDate <= today)
  filtered.sort((a, b) => {
    const prio = (p: Task["priority"]) => (p === "high" ? 1 : p === "med" ? 2 : 3)
    const d = prio(a.priority) - prio(b.priority)
    if (d !== 0) return d
    return (a.dueDate || "").localeCompare(b.dueDate || "")
  })
  return filtered.slice(0, limit)
}

// Journal
export function listJournal(): JournalEntry[] {
  if (cacheJournal) return cacheJournal
  cacheJournal = read<JournalEntry[]>("journal", [])
  return cacheJournal
}
export function saveJournal(entries: JournalEntry[]) {
  commit({ journal: entries })
}
export function addJournalEntry(e: Omit<JournalEntry, "id" | "createdAt">) {
  const all = listJournal()
  const entry: JournalEntry = { ...e, id: crypto.randomUUID(), createdAt: new Date().toISOString() }
  saveJournal([entry, ...all])
  return entry
}
export function updateJournalEntryLocal(id: string, updates: Partial<JournalEntry>) {
  const all = listJournal()
  const idx = all.findIndex(e => e.id === id)
  if (idx < 0) return null
  const updated = { ...all[idx], ...updates }
  saveJournal(all.map((x, i) => (i === idx ? updated : x)))
  return updated
}
export function deleteJournalEntryLocal(id: string) {
  saveJournal(listJournal().filter(e => e.id !== id))
}

// Focus sessions
export function listSessions(): FocusSession[] {
  if (cacheSessions) return cacheSessions
  cacheSessions = read<FocusSession[]>("focusSessions", [])
  return cacheSessions
}
function saveSessions(s: FocusSession[]) {
  commit({ focusSessions: s })
}
export function startSessionLocal(s: Omit<FocusSession, "id" | "distractions">) {
  const created: FocusSession = { ...s, id: crypto.randomUUID(), distractions: 0 }
  saveSessions([created, ...listSessions()])
  return created
}

// Replaces one session with an updated copy in a NEW array, so useSyncExternalStore subscribers re-render
function updateSessionLocal(id: string, update: (s: FocusSession) => FocusSession) {
  const all = listSessions()
  const idx = all.findIndex(s => s.id === id)
  if (idx < 0) return null
  const updated = update(all[idx])
  saveSessions(all.map((s, i) => (i === idx ? updated : s)))
  return updated
}
export function completeSessionLocal(id: string, endTime: string) {
  return updateSessionLocal(id, s => ({ ...s, endTime }))
}
export function incrementDistractionLocal(id: string) {
  return updateSessionLocal(id, s => ({ ...s, distractions: (s.distractions || 0) + 1 }))
}
export function rateSessionLocal(id: string, ratings: { perceivedDifficulty: number; perceivedFocus: number }) {
  return updateSessionLocal(id, s => ({ ...s, ...ratings }))
}

export function deleteSessionLocal(id: string) {
  saveSessions(listSessions().filter(s => s.id !== id))
}

// Settings export/import/reset
export function exportAll() {
  return {
    checkins: listCheckins(),
    tasks: listTasks(),
    journal: listJournal(),
    focusSessions: listSessions(),
    settings: getSettings(),
  }
}

export function importAll(data: unknown) {
  const parsed = guestDataImportSchema.safeParse(data)
  if (!parsed.success) {
    throw new Error("Invalid MindOS guest backup. Check the file's fields, dates and values. Your existing data has not been changed.")
  }
  commit(parsed.data)
}

export function resetAll() {
  commit({ checkins: [], tasks: [], journal: [], focusSessions: [], settings: DEFAULT_SETTINGS })
  // The empty snapshot is already committed. Also erase records left by older versions.
  if (typeof window !== "undefined") {
    try {
      Object.values(keys).forEach(key => window.localStorage.removeItem(key))
    } catch {
      throw new Error("Your data was reset, but older browser records could not be erased. Clear this site's stored data in your browser to finish.")
    }
  }
}

export function getSettings() {
  if (typeof window === "undefined") return DEFAULT_SETTINGS
  if (cacheSettings) return cacheSettings
  cacheSettings = read<Settings>("settings", DEFAULT_SETTINGS)
  return cacheSettings
}

export function updateSettings(updates: Partial<Settings>) {
  const current = getSettings()
  commit({ settings: { ...current, ...updates } })
  return cacheSettings
}
