// Client-side data store wrapper for guest mode (localStorage)
// Simple JSON get/set with MindOS namespacing

import { format } from "date-fns"
import { computeLoadScore } from "@/lib/cognitive-score"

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
const keys = {
  checkins: `${NS}:checkins`,
  tasks: `${NS}:tasks`,
  journal: `${NS}:journal`,
  sessions: `${NS}:focusSessions`,
  settings: `${NS}:settings`,
}

type Listener = () => void
const listeners = new Set<Listener>()

export function subscribe(listener: Listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function notify() {
  listeners.forEach(l => l())
}

function read<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback
  try {
    const raw = window.localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

function write<T>(key: string, value: T) {
  if (typeof window === "undefined") return
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
    notify()
  } catch {
    // ignore
  }
}

// Internal caches to keep snapshot identity stable between renders
let cacheCheckins: Checkin[] | null = null
let cacheTasks: Task[] | null = null
let cacheJournal: JournalEntry[] | null = null
let cacheSessions: FocusSession[] | null = null
let cacheSettings: Settings | null = null

// Checkins
export function listCheckins(): Checkin[] {
  if (cacheCheckins) return cacheCheckins
  cacheCheckins = read<Checkin[]>(keys.checkins, [])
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
  if (idx >= 0) all[idx] = next
  else all.push(next)
  cacheCheckins = all
  write(keys.checkins, all)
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
  const { loadScore, explanation } = computeLoadScore({
    totalFocusMinutes: day.reduce((sum, s) => sum + (s.durationMinutes || 0), 0),
    avgDifficulty: 0, // guest mode doesn't collect perceived difficulty
    stress: checkin?.stress ?? 5,
    sleepHours: checkin?.sleepHours ?? 7,
    totalDistractions: day.reduce((sum, s) => sum + (s.distractions || 0), 0),
  })
  return { load: loadScore, explanation }
}

// Tasks
export function listTasks(): Task[] {
  if (cacheTasks) return cacheTasks
  cacheTasks = read<Task[]>(keys.tasks, [])
  return cacheTasks
}

function saveTasks(tasks: Task[]) {
  cacheTasks = tasks
  write(keys.tasks, tasks)
}

export function addTask(t: Omit<Task, "id" | "createdAt" | "updatedAt">) {
  const tasks = listTasks()
  const now = new Date().toISOString()
  const task: Task = { ...t, id: crypto.randomUUID(), createdAt: now, updatedAt: now }
  tasks.push(task)
  saveTasks(tasks)
  return task
}

export function updateTaskLocal(id: string, updates: Partial<Task>) {
  const tasks = listTasks()
  const idx = tasks.findIndex(t => t.id === id)
  if (idx < 0) return null
  tasks[idx] = { ...tasks[idx], ...updates, updatedAt: new Date().toISOString() }
  saveTasks(tasks)
  return tasks[idx]
}

export function deleteTaskLocal(id: string) {
  const tasks = listTasks().filter(t => t.id !== id)
  saveTasks(tasks)
}

export function toggleTaskStatusLocal(id: string) {
  const tasks = listTasks()
  const idx = tasks.findIndex(t => t.id === id)
  if (idx < 0) return null
  const status = tasks[idx].status === "done" ? "open" : "done"
  tasks[idx] = { ...tasks[idx], status, updatedAt: new Date().toISOString() }
  saveTasks(tasks)
  return tasks[idx]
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
  cacheJournal = read<JournalEntry[]>(keys.journal, [])
  return cacheJournal
}
export function saveJournal(entries: JournalEntry[]) {
  cacheJournal = entries
  write(keys.journal, entries)
}
export function addJournalEntry(e: Omit<JournalEntry, "id" | "createdAt">) {
  const all = listJournal()
  const entry: JournalEntry = { ...e, id: crypto.randomUUID(), createdAt: new Date().toISOString() }
  all.unshift(entry)
  saveJournal(all)
  return entry
}
export function updateJournalEntryLocal(id: string, updates: Partial<JournalEntry>) {
  const all = listJournal()
  const idx = all.findIndex(e => e.id === id)
  if (idx < 0) return null
  all[idx] = { ...all[idx], ...updates }
  saveJournal(all)
  return all[idx]
}
export function deleteJournalEntryLocal(id: string) {
  saveJournal(listJournal().filter(e => e.id !== id))
}

// Focus sessions
export function listSessions(): FocusSession[] {
  if (cacheSessions) return cacheSessions
  cacheSessions = read<FocusSession[]>(keys.sessions, [])
  return cacheSessions
}
function saveSessions(s: FocusSession[]) {
  cacheSessions = s
  write(keys.sessions, s)
}
export function startSessionLocal(s: Omit<FocusSession, "id" | "distractions">) {
  const all = listSessions()
  const created: FocusSession = { ...s, id: crypto.randomUUID(), distractions: 0 }
  all.unshift(created)
  saveSessions(all)
  return created
}
export function completeSessionLocal(id: string, endTime: string) {
  const all = listSessions()
  const idx = all.findIndex(s => s.id === id)
  if (idx < 0) return null
  all[idx] = { ...all[idx], endTime }
  saveSessions(all)
  return all[idx]
}
export function incrementDistractionLocal(id: string) {
  const all = listSessions()
  const idx = all.findIndex(s => s.id === id)
  if (idx < 0) return null
  all[idx] = { ...all[idx], distractions: (all[idx].distractions || 0) + 1 }
  saveSessions(all)
  return all[idx]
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

export function importAll(data: {
  checkins?: Checkin[]
  tasks?: Task[]
  journal?: JournalEntry[]
  focusSessions?: FocusSession[]
  settings?: Settings
}) {
  if (data.checkins) { cacheCheckins = data.checkins; write(keys.checkins, data.checkins) }
  if (data.tasks) { cacheTasks = data.tasks; write(keys.tasks, data.tasks) }
  if (data.journal) { cacheJournal = data.journal; write(keys.journal, data.journal) }
  if (data.focusSessions) { cacheSessions = data.focusSessions; write(keys.sessions, data.focusSessions) }
  if (data.settings) { cacheSettings = data.settings; write(keys.settings, data.settings) }
}

export function resetAll() {
  cacheCheckins = []
  cacheTasks = []
  cacheJournal = []
  cacheSessions = []
  cacheSettings = DEFAULT_SETTINGS
  write(keys.checkins, cacheCheckins)
  write(keys.tasks, cacheTasks)
  write(keys.journal, cacheJournal)
  write(keys.sessions, cacheSessions)
  write(keys.settings, cacheSettings)
}

export function getSettings() {
  if (typeof window === "undefined") return DEFAULT_SETTINGS
  if (cacheSettings) return cacheSettings
  cacheSettings = read<Settings>(keys.settings, DEFAULT_SETTINGS)
  return cacheSettings
}

export function updateSettings(updates: Partial<Settings>) {
  const current = getSettings()
  cacheSettings = { ...current, ...updates }
  write(keys.settings, cacheSettings)
  return cacheSettings
}
