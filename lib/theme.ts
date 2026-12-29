// Appearance: Auto follows the time of day; Light and Dark keep one look all day.
// Saved under its own key, separate from guest data, so demo, personal and signed-in use share it.
import { getSkyPhase, isDarkPhase, type SkyPhase } from "@/lib/day-state"

export type ThemeChoice = "auto" | "light" | "dark"
export const THEME_KEY = "mindos:theme"

// The sky and the light/dark colours always change together, so a fixed choice also picks a matching sky.
export const FIXED_LIGHT_PHASE: SkyPhase = "afternoon"
export const FIXED_DARK_PHASE: SkyPhase = "evening"

export function phaseForTheme(choice: ThemeChoice, hour: number): SkyPhase {
  const phase = getSkyPhase(hour)
  if (choice === "light" && isDarkPhase(phase)) return FIXED_LIGHT_PHASE
  if (choice === "dark" && !isDarkPhase(phase)) return FIXED_DARK_PHASE
  return phase
}

const listeners = new Set<() => void>()
// Keeps the choice for this visit when browser storage is blocked or full
let unsavedChoice: ThemeChoice | null = null

export function getThemeChoice(): ThemeChoice {
  if (typeof window === "undefined") return "auto"
  if (unsavedChoice) return unsavedChoice
  try {
    const saved = window.localStorage.getItem(THEME_KEY)
    return saved === "light" || saved === "dark" ? saved : "auto"
  } catch {
    return "auto"
  }
}

export function applyTheme() {
  const phase = phaseForTheme(getThemeChoice(), new Date().getHours())
  const root = document.documentElement
  if (root.dataset.phase !== phase) root.dataset.phase = phase
  root.classList.toggle("dark", isDarkPhase(phase))
}

/** Applies the choice at once. Returns false if it could not be saved for next time. */
export function setThemeChoice(choice: ThemeChoice): boolean {
  unsavedChoice = null
  try {
    window.localStorage.setItem(THEME_KEY, choice)
  } catch {
    unsavedChoice = choice
  }
  applyTheme()
  listeners.forEach(listener => listener())
  return unsavedChoice === null
}

export function subscribeTheme(listener: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === THEME_KEY || event.key === null) listener()
  }
  listeners.add(listener)
  window.addEventListener("storage", onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener("storage", onStorage)
  }
}
