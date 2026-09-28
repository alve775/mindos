"use server"

import { createClient } from "@/utils/supabase/server"
import { revalidatePath } from "next/cache"
import { journalSchema, type JournalInput } from "@/lib/validations"
import { getUserToday } from "@/lib/timezone-server"

function toRow(input: JournalInput) {
    const parsed = journalSchema.safeParse(input)
    if (!parsed.success) {
        return { error: parsed.error.issues[0]?.message ?? "Invalid entry" } as const
    }
    return {
        row: {
            title: parsed.data.title || null,
            content: parsed.data.content,
            tags: parsed.data.tags,
            mood: parsed.data.mood ?? null,
        },
    } as const
}

export async function createJournalEntry(input: JournalInput) {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) return { error: "Unauthorized" }

    const result = toRow(input)
    if ("error" in result) return { error: result.error }

    // Multiple entries per day are allowed; entry_date is the user's local day
    const { data, error } = await supabase.from("journal_entries").insert({
        user_id: user.id,
        entry_date: await getUserToday(),
        ...result.row,
    }).select("id").single()

    if (error) return { error: error.message }

    revalidatePath("/")
    revalidatePath("/journal")
    return { success: true, id: data.id as string }
}

export async function updateJournalEntry(id: string, input: JournalInput) {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) return { error: "Unauthorized" }

    const result = toRow(input)
    if ("error" in result) return { error: result.error }

    const { error } = await supabase.from("journal_entries")
        .update(result.row)
        .eq('id', id).eq('user_id', user.id)

    if (error) return { error: error.message }

    revalidatePath("/journal")
    return { success: true }
}

export async function deleteJournalEntry(id: string) {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) return { error: "Unauthorized" }

    const { error } = await supabase.from("journal_entries").delete().eq('id', id).eq('user_id', user.id)

    if (error) return { error: error.message }

    revalidatePath("/")
    revalidatePath("/journal")
    return { success: true }
}
