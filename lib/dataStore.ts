// Client-side data store wrapper for guest mode (localStorage).
// Personal data lives under `mindos:data:v1` (with legacy per-table keys still readable).
// Demo data lives under its own isolated `mindos:demo:v1` key with per-tab selection in sessionStorage.

import { format } from "date-fns"
import { computeLoadScore, summarizeSessions } from "@/lib/cognitive-score"
import { guestDataImportSchema, guestDataSchema } from "@/lib/guest-data-schema"
import { buildSampleData, type GuestSnapshot } from "@/lib/sample-data"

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
const DEMO_SNAPSHOT_KEY = `${NS}:demo:v1`
const DEMO_DATE_KEY = `${NS}:demo:date`
const TAB_MODE_KEY = `${NS}:tab-mode`
const keys = {
  checkins: `${NS}:checkins`,
  tasks: `${NS}:tasks`,
  journal: `${NS}:journal`,
  focusSessions: `${NS}:focusSessions`,
  settings: `${NS}:settings`,
}

type TabMode = "demo" | "personal"
export type GuestViewMode = "demo" | "personal" | "welcome" | "unreadable"
export type PersonalStorageStatus = "empty" | "has_data" | "unreadable"

type Listener = () => void
const listeners = new Set<Listener>()

let activeModeCache: TabMode | null = null
let urlDemoConsumed = false
let inMemoryDemoSnapshot: GuestSnapshot | null = null
let inMemoryDemoDate: string | null = null

// Internal caches to keep snapshot identity stable between renders
let cacheCheckins: Checkin[] | null = null
let cacheTasks: Task[] | null = null
let cacheJournal: JournalEntry[] | null = null
let cacheSessions: FocusSession[] | null = null
let cacheSettings: Settings | null = null

function clearCaches() {
  cacheCheckins = cacheTasks = cacheJournal = cacheSessions = null
  cacheSettings = null
}

function setCachesFromSnapshot(data: GuestSnapshot) {
  cacheCheckins = data.checkins
  cacheTasks = data.tasks
  cacheJournal = data.journal
  cacheSessions = data.focusSessions
  cacheSettings = data.settings
}

function safeSessionGet(key: string): string | null {
  try {
    return window.sessionStorage?.getItem(key) ?? null
  } catch {
    return null
  }
}

function safeSessionSet(key: string, value: string) {
  try {
    window.sessionStorage?.setItem(key, value)
  } catch {
    // Blocked sessionStorage still keeps the mode in memory for the current document.
  }
}

function hasDemoQueryParam(): boolean {
  try {
    const search = window.location?.search
    if (!search) return false
    return new URLSearchParams(search).get("demo") === "1"
  } catch {
    return false
  }
}

function stripDemoQueryParam() {
  try {
    const href = window.location?.href
    if (!href || !window.history?.replaceState) return
    const url = new URL(href)
    if (!url.searchParams.has("demo")) return
    url.searchParams.delete("demo")
    const next = `${url.pathname}${url.search}${url.hash}`
    // A null state tells the Next.js router to adopt the new address. With its own state reused, the
    // router puts ?demo=1 back.
    window.history.replaceState(null, "", next)
  } catch {
    // Ignore history API failures in restricted contexts.
  }
}

function resolveTabMode(): TabMode | null {
  if (typeof window === "undefined") return null
  if (!urlDemoConsumed && hasDemoQueryParam()) {
    urlDemoConsumed = true
    activeModeCache = "demo"
    safeSessionSet(TAB_MODE_KEY, "demo")
    clearCaches()
    return "demo"
  }
  if (activeModeCache) return activeModeCache
  const stored = safeSessionGet(TAB_MODE_KEY)
  if (stored === "demo" || stored === "personal") {
    activeModeCache = stored
    return stored
  }
  return null
}

export function isDemoMode(): boolean {
  return resolveTabMode() === "demo"
}

function ensureDemoSnapshot(today: string = format(new Date(), "yyyy-MM-dd")): GuestSnapshot {
  if (typeof window !== "undefined") {
    try {
      const storedDate = window.localStorage.getItem(DEMO_DATE_KEY)
      const raw = window.localStorage.getItem(DEMO_SNAPSHOT_KEY)
      if (storedDate === today && raw) {
        const parsed = guestDataSchema.safeParse(JSON.parse(raw))
        if (parsed.success) {
          inMemoryDemoSnapshot = parsed.data
          inMemoryDemoDate = today
          return parsed.data
        }
      }
    } catch {
      if (inMemoryDemoSnapshot && inMemoryDemoDate === today) return inMemoryDemoSnapshot
    }
  } else if (inMemoryDemoSnapshot && inMemoryDemoDate === today) {
    return inMemoryDemoSnapshot
  }

  const fresh = guestDataSchema.parse(buildSampleData(new Date()))
  inMemoryDemoSnapshot = fresh
  inMemoryDemoDate = today
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(DEMO_SNAPSHOT_KEY, JSON.stringify(fresh))
      window.localStorage.setItem(DEMO_DATE_KEY, today)
    } catch {
      // Blocked/full storage still lets the recruiter browse the in-memory sample dataset.
    }
  }
  return fresh
}

function isNonDefaultSettings(settings: Settings): boolean {
  const defaultPomo = DEFAULT_SETTINGS.pomodoro!
  const pomo = settings.pomodoro
  return (
    (settings.profileName !== undefined && settings.profileName !== DEFAULT_SETTINGS.profileName) ||
    (settings.theme !== undefined && settings.theme !== DEFAULT_SETTINGS.theme) ||
    (settings.weekStart !== undefined && settings.weekStart !== DEFAULT_SETTINGS.weekStart) ||
    (pomo !== undefined && (
      pomo.focus !== defaultPomo.focus ||
      pomo.short !== defaultPomo.short ||
      pomo.long !== defaultPomo.long
    ))
  )
}

export function inspectPersonalStorage(): PersonalStorageStatus {
  if (typeof window === "undefined") return "empty"
  try {
    const rawSnapshot = window.localStorage.getItem(SNAPSHOT_KEY)
    if (rawSnapshot !== null) {
      const parsed = guestDataSchema.safeParse(JSON.parse(rawSnapshot))
      if (!parsed.success) return "unreadable"
      const data = parsed.data
      const hasContent =
        data.checkins.length > 0 ||
        data.tasks.length > 0 ||
        data.journal.length > 0 ||
        data.focusSessions.length > 0 ||
        isNonDefaultSettings(data.settings)
      return hasContent ? "has_data" : "empty"
    }

    let hasLegacyData = false
    for (const key of Object.keys(keys) as Array<keyof typeof keys>) {
      const raw = window.localStorage.getItem(keys[key])
      if (raw === null) continue
      const parsed = guestDataSchema.shape[key].safeParse(JSON.parse(raw))
      if (!parsed.success) return "unreadable"
      if (Array.isArray(parsed.data)) {
        if (parsed.data.length > 0) hasLegacyData = true
      } else if (isNonDefaultSettings(parsed.data as Settings)) {
        hasLegacyData = true
      }
    }
    return hasLegacyData ? "has_data" : "empty"
  } catch {
    return "unreadable"
  }
}

export function getGuestViewMode(): GuestViewMode {
  if (typeof window === "undefined") return "personal"
  if (isDemoMode()) return "demo"
  const personalStatus = inspectPersonalStorage()
  if (personalStatus === "unreadable") return "unreadable"
  if (personalStatus === "has_data") return "personal"
  if (resolveTabMode() === "personal") return "personal"
  return "welcome"
}

// Grows on every switch between demo and personal data. Pages use it to start again from a clean
// state, and slow work (a file import) uses it to notice that the data underneath has changed.
let modeEpoch = 0
export function getModeEpoch() {
  return modeEpoch
}

// Pages register unfinished work here. `unsaved` names what would be lost, or returns null.
// `discard` runs before the switch, while the old store is still active, so an unfinished demo
// session is removed from the demo and never touches personal data.
export type ModeGuard = { unsaved: () => string | null; discard?: () => void }
const modeGuards = new Set<ModeGuard>()

export function registerModeGuard(guard: ModeGuard) {
  modeGuards.add(guard)
  return () => {
    modeGuards.delete(guard)
  }
}

export function unsavedBeforeSwitch(): string | null {
  for (const guard of modeGuards) {
    const unsaved = guard.unsaved()
    if (unsaved) return unsaved
  }
  return null
}

function switchMode(mode: TabMode) {
  modeGuards.forEach(guard => guard.discard?.())
  urlDemoConsumed = true
  activeModeCache = mode
  if (typeof window !== "undefined") {
    safeSessionSet(TAB_MODE_KEY, mode)
    if (mode === "personal") stripDemoQueryParam()
  }
  clearCaches()
  if (mode === "demo") setCachesFromSnapshot(ensureDemoSnapshot())
  modeEpoch++
  notify()
}

export function enterDemoMode() {
  switchMode("demo")
}

export function startPersonalMode() {
  switchMode("personal")
}

export function exitDemoMode() {
  switchMode("personal")
}

// Puts the sample data back and restarts the open page, which may be showing something now gone.
export function restoreDemo() {
  if (!isDemoMode()) return
  resetAll()
  modeGuards.forEach(guard => guard.discard?.())
  modeEpoch++
  notify()
}

export function refreshDemoIfStale(today: string) {
  if (!isDemoMode()) return
  if (typeof window !== "undefined") {
    try {
      const storedDate = window.localStorage.getItem(DEMO_DATE_KEY)
      if (storedDate === today && inMemoryDemoDate === today) return
      if (storedDate === today && window.localStorage.getItem(DEMO_SNAPSHOT_KEY)) return
    } catch {
      if (inMemoryDemoDate === today) return
    }
  } else if (inMemoryDemoDate === today) {
    return
  }
  const fresh = ensureDemoSnapshot(today)
  setCachesFromSnapshot(fresh)
  notify()
}

export function stripDemoParamFromUrl() {
  if (typeof window !== "undefined") stripDemoQueryParam()
}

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
  if (isDemoMode()) {
    return ensureDemoSnapshot()[key] as T
  }
  try {
    const snapshot = window.localStorage.getItem(SNAPSHOT_KEY)
    if (snapshot) return guestDataSchema.parse(JSON.parse(snapshot))[key] as T
    const raw = window.localStorage.getItem(keys[key])
    return raw ? guestDataSchema.shape[key].parse(JSON.parse(raw)) as T : fallback
  } catch {
    return fallback
  }
}

function handleStorageChange(event: StorageEvent) {
  if (event.storageArea && event.storageArea !== window.localStorage) return
  if (event.key !== null) {
    if (isDemoMode()) {
      if (event.key !== DEMO_SNAPSHOT_KEY && event.key !== DEMO_DATE_KEY) return
    } else {
      if (event.key !== SNAPSHOT_KEY && !Object.values(keys).includes(event.key)) return
    }
  }
  clearCaches()
  notify()
}

export class GuestStorageError extends Error {
  constructor() {
    super("Could not save to browser storage. Your changes have not been saved. Free some space or allow storage for this site, then try again.")
    this.name = "GuestStorageError"
  }
}

export class UnreadableDataError extends Error {
  constructor() {
    super("Your saved data can't be read, so nothing new was saved. Open Settings to download a copy, then reset.")
    this.name = "UnreadableDataError"
  }
}

// Publish new snapshots only after persistence succeeds. A failed write leaves caches and
// subscribers untouched, so callers can retain their draft and safely offer a retry.
function commit(updates: Partial<GuestSnapshot>) {
  const demo = isDemoMode()
  if (demo) {
    const today = format(new Date(), "yyyy-MM-dd")
    let current = ensureDemoSnapshot(today)
    if (typeof window !== "undefined") {
      try {
        const raw = window.localStorage.getItem(DEMO_SNAPSHOT_KEY)
        if (raw) {
          const parsedLatest = guestDataSchema.safeParse(JSON.parse(raw))
          if (parsedLatest.success) current = parsedLatest.data
        }
      } catch {
        throw new GuestStorageError()
      }
    }
    const parsed = guestDataSchema.safeParse({ ...current, ...updates })
    if (!parsed.success) throw new Error("Some values are invalid. Check your input and try again. Your changes have not been saved.")
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(DEMO_SNAPSHOT_KEY, JSON.stringify(parsed.data))
        window.localStorage.setItem(DEMO_DATE_KEY, today)
      } catch {
        throw new GuestStorageError()
      }
    }
    inMemoryDemoSnapshot = parsed.data
    inMemoryDemoDate = today
    setCachesFromSnapshot(parsed.data)
    notify()
    return
  }

  // Saving a new snapshot would hide older records that could not be read, so stop here instead.
  if (inspectPersonalStorage() === "unreadable") throw new UnreadableDataError()

  let current = exportAll()
  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(SNAPSHOT_KEY)
      // Merge with the latest persisted state so a task save cannot overwrite another
      // tab's journal or settings. Refuse to overwrite corrupt personal data.
      if (raw !== null) {
        current = guestDataSchema.parse(JSON.parse(raw))
      }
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
  setCachesFromSnapshot(parsed.data)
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

// The raw stored text, for when it can't be read as MindOS data. exportAll would return empty lists.
export function exportUnreadable() {
  const records: Record<string, string> = {}
  for (const key of [SNAPSHOT_KEY, ...Object.values(keys)]) {
    const raw = window.localStorage.getItem(key)
    if (raw !== null) records[key] = raw
  }
  return { format: "mindos-raw-copy", exportedAt: new Date().toISOString(), records }
}

export function importAll(data: unknown) {
  const parsed = guestDataImportSchema.safeParse(data)
  if (!parsed.success) {
    throw new Error("Invalid MindOS guest backup. Check the file's fields, dates and values. Your existing data has not been changed.")
  }
  commit(parsed.data)
}

export function resetAll() {
  if (isDemoMode()) {
    const today = format(new Date(), "yyyy-MM-dd")
    const fresh = guestDataSchema.parse(buildSampleData(new Date()))
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(DEMO_SNAPSHOT_KEY, JSON.stringify(fresh))
        window.localStorage.setItem(DEMO_DATE_KEY, today)
      } catch {
        throw new GuestStorageError()
      }
    }
    inMemoryDemoSnapshot = fresh
    inMemoryDemoDate = today
    setCachesFromSnapshot(fresh)
    notify()
    return
  }

  // Personal reset explicitly replaces unreadable or existing personal data without touching demo storage.
  // Keep this tab in personal mode so the user sees a clean empty state instead of jumping back to Welcome.
  urlDemoConsumed = true
  activeModeCache = "personal"
  if (typeof window !== "undefined") safeSessionSet(TAB_MODE_KEY, "personal")
  const empty = guestDataSchema.parse({
    checkins: [],
    tasks: [],
    journal: [],
    focusSessions: [],
    settings: DEFAULT_SETTINGS,
  })
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(empty))
    } catch {
      throw new GuestStorageError()
    }
  }
  setCachesFromSnapshot(empty)
  notify()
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
