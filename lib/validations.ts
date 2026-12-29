import { z } from "zod"

export const checkinSchema = z.object({
  mood: z.coerce.number().min(1).max(10),
  stress: z.coerce.number().min(1).max(10),
  energy: z.coerce.number().min(1).max(10),
  sleep_hours: z.coerce.number().min(0).max(24),
  anxiety: z.coerce.number().min(1).max(10).optional(),
  tags: z.string().optional(), // We'll parse comma-separated strings to array
})

export const journalSchema = z.object({
  title: z.string().trim().max(200, "Title is too long. Keep it to 200 characters or fewer.").optional(),
  content: z.string().trim().min(1, "Entry cannot be empty").max(50_000, "Entry is too long. Keep it under 50,000 characters."),
  tags: z
    .array(z.string().trim().min(1, "Tags can't be empty.").max(50, "A tag is too long. Keep each one to 50 characters or fewer."))
    .max(20, "Too many tags. Use 20 or fewer.")
    .default([]),
  mood: z.number().int().min(1).max(10).optional(),
})

export type JournalInput = z.input<typeof journalSchema>

export const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email())
export const passwordSchema = z.string().min(8).max(128)
export const verificationCodeSchema = z.string().trim().regex(/^\d{4,10}$/)
export const resetTokenSchema = z.string().max(512).regex(/^[\w-]+$/)

export const taskSchema = z.object({
  title: z.string().min(1, "Title is required"),
  category: z.string().optional(),
  priority: z.coerce.number().min(1).max(3).default(2),
  due_date: z.string().optional(),
  estimated_minutes: z.coerce.number().optional(),
  status: z.enum(["todo", "doing", "done"]).default("todo"),
})

// Partial update for an existing task. Only these keys may be written; unknown keys (user_id, id, ...) are rejected.
// Defaults are removed so omitted fields stay untouched, and clearable columns accept null.
export const taskUpdateSchema = z
  .object({
    title: taskSchema.shape.title,
    category: z.string().nullable(),
    // No coercion here: callers pass real numbers, and the columns are ints
    priority: z.number().int().min(1).max(3),
    due_date: z.iso.date().nullable(),
    estimated_minutes: z.number().int().nonnegative().nullable(),
    status: taskSchema.shape.status.removeDefault(),
  })
  .partial()
  .strict()

export const focusSessionSchema = z.object({
  task_id: z.string().optional(),
  planned_minutes: z.number().positive(),
})

// A finished focus session as reported by the timer. Ratings are not part of it: they're added
// afterwards with sessionRatingSchema, and may never be.
export const focusSessionCreateSchema = z
  .object({
    task_id: z.uuid().nullable().optional(),
    start_time: z.iso.datetime(),
    end_time: z.iso.datetime(),
    planned_minutes: z.number().int().positive().max(24 * 60),
    actual_minutes: z.number().int().positive().max(24 * 60),
    distraction_count: z.number().int().min(0).max(1000),
    break_count: z.number().int().min(0).max(1000),
    notes: z.string().max(2000).nullable().optional(),
  })
  .refine(s => Date.parse(s.end_time) >= Date.parse(s.start_time), {
    message: "Session cannot end before it starts",
    path: ["end_time"],
  })

// How hard the work was and how focused the user felt, each 1 (low) to 10 (high)
export const sessionRatingSchema = z.object({
  perceived_difficulty: z.number().int().min(1).max(10),
  perceived_focus: z.number().int().min(1).max(10),
})

export type SessionRating = z.infer<typeof sessionRatingSchema>

export const focusSessionCompleteSchema = z.object({
  distraction_count: z.coerce.number().min(0),
  perceived_difficulty: z.coerce.number().min(1).max(10),
  perceived_focus: z.coerce.number().min(1).max(10),
  break_count: z.coerce.number().min(0),
  notes: z.string().optional(),
})
