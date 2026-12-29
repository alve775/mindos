export type SessionType = "focus" | "short" | "long"

const DEFAULT_MINUTES = { focus: 25, short: 5, long: 15 }

// Resolve both the idle readout and a new session from the same settings. URL overrides
// belong only to focus; the timer consumes them after a successful first start.
export function sessionMinutes(
  pomodoro: Partial<Record<SessionType, number>> | undefined,
  type: SessionType,
  override?: number | null,
) {
  if (type === "focus" && override != null && Number.isInteger(override) && override >= 1 && override <= 120) return override
  const value = pomodoro?.[type]
  if (value === undefined || !Number.isFinite(value) || value < 1) return DEFAULT_MINUTES[type]
  return Math.min(Math.round(value), 1440)
}
