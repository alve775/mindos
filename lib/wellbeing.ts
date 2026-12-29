export type WellbeingInput = {
  tags?: readonly string[]
  journalMood?: number | null
  checkin?: {
    mood?: number | null
    energy?: number | null
    stress?: number | null
    sleepHours?: number | null
  } | null
  focusMinutes?: number
}

type Suggestion = { id: string; title: string; detail: string; reason: string }

const ideas = {
  rest: { id: "rest", title: "Take a short rest", detail: "If you can, step away from your work for a few minutes and get comfortable." },
  simplify: { id: "simplify", title: "Give yourself some room", detail: "Is there one thing on today’s list that could wait until tomorrow?" },
  connect: { id: "connect", title: "Reach out to someone", detail: "You could send someone you trust a short message like “Do you have a few minutes to talk?”" },
  move: { id: "move", title: "Get a change of scene", detail: "Try a few minutes outside, or settle by a window for a change of view." },
  support: { id: "support", title: "Talk with a qualified professional", detail: "Consider contacting a mental health professional or a primary care provider for support." },
  pause: { id: "pause", title: "Take a quiet pause", detail: "Try sitting somewhere comfortable and taking a few slow breaths, if that feels helpful." },
  reflect: { id: "reflect", title: "Check in with yourself", detail: "Take a moment to notice what you need most right now and write it down if you like." },
} as const

export const SUPPORT_TAG = "Want professional support"
export const QUICK_TAGS = ["Tired", "Overwhelmed", "Lonely", "Restless", SUPPORT_TAG] as const

const validScale = (value: number | null | undefined): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 10

const validSleep = (value: number | null | undefined): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 24

// Tags are matched exactly against a small set of known values. Reasons never include journal text.
export function getSuggestions(input: WellbeingInput): Suggestion[] {
  const tags = new Set((input.tags ?? []).map(tag => tag.trim().toLowerCase()))
  if (tags.has(SUPPORT_TAG.toLowerCase())) {
    return [{ ...ideas.support, reason: `You tagged this entry with “${SUPPORT_TAG}”.` }]
  }

  const suggestions: Suggestion[] = []
  const add = (idea: Omit<Suggestion, "reason">, reason: string) => {
    if (!suggestions.some(item => item.id === idea.id)) suggestions.push({ ...idea, reason })
  }

  if (tags.has("tired")) add(ideas.rest, "You tagged this entry with “Tired”.")
  if (tags.has("overwhelmed")) add(ideas.simplify, "You tagged this entry with “Overwhelmed”.")
  if (tags.has("lonely")) add(ideas.connect, "You tagged this entry with “Lonely”.")
  if (tags.has("restless")) add(ideas.move, "You tagged this entry with “Restless”.")

  if (validScale(input.journalMood) && input.journalMood <= 3) {
    add(ideas.connect, "Your journal mood rating was low.")
  }
  const checkin = input.checkin
  const lowEnergy = validScale(checkin?.energy) && checkin.energy <= 3
  const shortSleep = validSleep(checkin?.sleepHours) && checkin.sleepHours < 6
  if (lowEnergy || shortSleep) {
    const reason = lowEnergy && shortSleep ? "Your check-in reports low energy and fewer than six hours of sleep."
      : lowEnergy ? "Your check-in reports low energy." : "Your check-in reports fewer than six hours of sleep."
    add(ideas.rest, reason)
  }
  if (validScale(checkin?.stress) && checkin.stress >= 8) {
    add(ideas.pause, "Your check-in reports high stress.")
  }
  if (validScale(checkin?.mood) && checkin.mood <= 3) {
    add(ideas.connect, "Your check-in mood rating was low.")
  }
  if (typeof input.focusMinutes === "number" && Number.isFinite(input.focusMinutes) &&
    input.focusMinutes >= 120 && input.focusMinutes <= 1440) {
    add(ideas.rest, "You have logged at least two hours of focus time.")
  }

  // Offer a broadly useful alternative, including when there are no recorded signals.
  if (suggestions.length < 2) add(ideas.simplify, "This is a general suggestion for making a little time for yourself.")
  if (suggestions.length < 2) add(ideas.reflect, "This is a general prompt you can try on any day.")
  return suggestions
}
