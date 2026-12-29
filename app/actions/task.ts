"use server"

import { createClient } from "@/utils/supabase/server"
import { revalidatePath } from "next/cache"
import { taskSchema, taskUpdateSchema } from "@/lib/validations"

type TaskStatus = "todo" | "doing" | "done"

type TaskUpdate = {
    title?: string
    category?: string | null
    priority?: number
    due_date?: string | null
    estimated_minutes?: number | null
    status?: TaskStatus
}

export async function createTask(formData: FormData) {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) return { error: "Unauthorized" }

    const getOptionalString = (key: string) => {
        const value = formData.get(key)
        if (typeof value !== "string") return undefined
        const trimmed = value.trim()
        return trimmed.length > 0 ? trimmed : undefined
    }

    const rawTitle = formData.get("title")
    const rawData = {
        title: typeof rawTitle === "string" ? rawTitle.trim() : "",
        category: getOptionalString("category"),
        priority: formData.get("priority") ?? undefined,
        due_date: getOptionalString("due_date"),
        estimated_minutes: getOptionalString("estimated_minutes"),
        status: "todo"
    }

    const parsed = taskSchema.safeParse(rawData)
    if (!parsed.success) {
        return { error: parsed.error.issues.map(i => i.message).join(", ") }
    }
  
    const { error } = await supabase.from("tasks").insert({
        user_id: user.id,
        title: parsed.data.title,
        category: parsed.data.category || 'general',
        priority: parsed.data.priority,
        due_date: parsed.data.due_date || null,
        estimated_minutes: parsed.data.estimated_minutes ?? null,
        status: parsed.data.status
    })

    if (error) return { error: error.message }

    revalidatePath("/")
    revalidatePath("/tasks")
    return { success: true }
}

export async function toggleTaskStatus(taskId: string, currentStatus: TaskStatus) {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) return { error: "Unauthorized" }

    const newStatus = currentStatus === 'done' ? 'todo' : 'done'

    const { error } = await supabase.from("tasks").update({
        status: newStatus
    }).eq('id', taskId).eq('user_id', user.id)

    if (error) return { error: error.message }

    revalidatePath("/")
    revalidatePath("/tasks")
    return { success: true }
}

export async function updateTask(id: string, updates: TaskUpdate) {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) return { error: "Unauthorized" }

    const parsed = taskUpdateSchema.safeParse(updates)
    if (!parsed.success) {
        return { error: parsed.error.issues.map(i => i.message).join(", ") }
    }

    const { error } = await supabase.from("tasks").update(parsed.data).eq('id', id).eq('user_id', user.id)

    if (error) return { error: error.message }

    revalidatePath("/")
    revalidatePath("/tasks")
    return { success: true }
}

export async function deleteTask(id: string) {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) return { error: "Unauthorized" }

    const { error } = await supabase.from("tasks").delete().eq('id', id).eq('user_id', user.id)

    if (error) return { error: error.message }

    revalidatePath("/")
    revalidatePath("/tasks")
    return { success: true }
}
