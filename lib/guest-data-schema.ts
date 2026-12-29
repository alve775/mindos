import { z } from "zod"

const rating = z.number().int().min(1).max(10)
const timestamp = z.iso.datetime({ offset: true })

export const guestDataSchema = z.object({
  checkins: z.array(z.object({
    date: z.iso.date(),
    mood: rating,
    energy: rating,
    stress: rating,
    sleepHours: z.number().min(0).max(24),
  }).strict()),
  tasks: z.array(z.object({
    id: z.string().min(1),
    title: z.string().min(1),
    description: z.string().optional(),
    priority: z.enum(["low", "med", "high"]),
    dueDate: z.iso.date().nullable().optional(),
    status: z.enum(["open", "done"]),
    estimatedMinutes: z.number().nonnegative().nullable().optional(),
    createdAt: timestamp,
    updatedAt: timestamp,
  }).strict()),
  journal: z.array(z.object({
    id: z.string().min(1),
    createdAt: timestamp,
    title: z.string().optional(),
    body: z.string(),
    tags: z.array(z.string()).optional(),
    mood: rating.optional(),
  }).strict()),
  focusSessions: z.array(z.object({
    id: z.string().min(1),
    startTime: timestamp,
    endTime: timestamp.optional(),
    durationMinutes: z.number().int().positive().max(1440),
    type: z.enum(["focus", "short", "long"]),
    taskId: z.string().optional(),
    notes: z.string().optional(),
    distractions: z.number().int().nonnegative(),
    perceivedDifficulty: rating.optional(),
    perceivedFocus: rating.optional(),
  }).strict().refine(s => !s.endTime || Date.parse(s.endTime) >= Date.parse(s.startTime), {
    message: "A session cannot end before it starts",
  })),
  settings: z.object({
    profileName: z.string().optional(),
    theme: z.enum(["light", "dark"]).optional(),
    // A cleared duration input is stored as zero; the timer already applies a safe fallback.
    pomodoro: z.object({
      focus: z.number().min(0).max(1440),
      short: z.number().min(0).max(1440),
      long: z.number().min(0).max(1440),
    }).strict().optional(),
    weekStart: z.enum(["sunday", "monday"]).optional(),
  }).strict(),
}).strict()

// Partial guest exports remain supported, but an unrelated JSON object is never an import.
export const guestDataImportSchema = guestDataSchema.partial().refine(
  data => Object.values(data).some(value => value !== undefined),
  { message: "The file contains no MindOS guest data" },
)
