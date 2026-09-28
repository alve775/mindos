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
  title: z.string().trim().max(200).optional(),
  content: z.string().trim().min(1, "Entry cannot be empty"),
  tags: z.array(z.string().trim().min(1).max(50)).max(20).default([]),
  mood: z.number().int().min(1).max(10).optional(),
})

export type JournalInput = z.input<typeof journalSchema>

export const taskSchema = z.object({
  title: z.string().min(1, "Title is required"),
  category: z.string().optional(),
  priority: z.coerce.number().min(1).max(3).default(2),
  due_date: z.string().optional(),
  estimated_minutes: z.coerce.number().optional(),
  status: z.enum(["todo", "doing", "done"]).default("todo"),
})

export const focusSessionSchema = z.object({
  task_id: z.string().optional(),
  planned_minutes: z.number().positive(),
})

export const focusSessionCompleteSchema = z.object({
  distraction_count: z.coerce.number().min(0),
  perceived_difficulty: z.coerce.number().min(1).max(10),
  perceived_focus: z.coerce.number().min(1).max(10),
  break_count: z.coerce.number().min(0),
  notes: z.string().optional(),
})
