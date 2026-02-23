"use server"

import { createClient } from "@/utils/supabase/server"
import { revalidatePath } from "next/cache"
import { journalSchema } from "@/lib/validations"
import { format } from "date-fns"

export async function createJournalEntry(content: string) {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) return { error: "Unauthorized" }

    const date = format(new Date(), "yyyy-MM-dd")
    
    // Check if entry exists for today? Requirements say "List entries", implies multiple per day?
    // "Create entry, edit entry, delete entry"
    // Schema allows multiple entries per day (PK is UUID).
    // "Quick journal (create journal entry for today)"

    const { error } = await supabase.from("journal_entries").insert({
        user_id: user.id,
        entry_date: date,
        content: content,
        tags: []
    })

    if (error) return { error: error.message }


    revalidatePath("/")
    revalidatePath("/journal")
    return { success: true }
}

export async function updateJournalEntry(id: string, content: string) {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) return { error: "Unauthorized" }

    const { error } = await supabase.from("journal_entries").update({
        content: content,
        updated_at: new Date().toISOString()
    }).eq('id', id).eq('user_id', user.id)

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

    revalidatePath("/journal")
    return { success: true }
}
