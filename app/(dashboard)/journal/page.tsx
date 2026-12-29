import { isGuestMode } from "@/lib/auth-mode-server"
import { createClient } from "@/utils/supabase/server"
import { redirect } from "next/navigation"
import { JournalView } from "@/components/journal/journal-view"

export const metadata = {
  title: "Journal — MindOS",
  description: "Write daily thoughts and reflections to track your mental wellbeing.",
}

export default async function JournalPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; days?: string; new?: string }>
}) {
  const { q, new: isNew } = await searchParams
  const authDisabled = isGuestMode()
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  
  if (!user && !authDisabled) redirect("/login")

  let query = supabase
    .from("journal_entries")
    .select("*")
    .eq("user_id", user?.id)
    .order("entry_date", { ascending: false })
    .order("created_at", { ascending: false })

  if (q) {
    // Search by content or tags. Supabase text search is user friendly if setup, but simple ilike is safer for now.
    // .or(`content.ilike.%${searchParams.q}%,tags.cs.{${searchParams.q}}`) // Simplification
    query = query.ilike('content', `%${q}%`)
  }

  const { data: entries } = user ? await query : { data: [] }

  return <JournalView initialEntries={entries || []} autoNew={isNew === "1"} />
}
