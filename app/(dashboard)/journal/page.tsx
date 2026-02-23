
import { createClient } from "@/utils/supabase/server"
import { JournalView } from "@/components/journal/journal-view"

export default async function JournalPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; days?: string }>
}) {
  const { q } = await searchParams
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  
  if (!user) return <div>Please login</div>

  let query = supabase
    .from("journal_entries")
    .select("*")
    .eq("user_id", user.id)
    .order("entry_date", { ascending: false })
    .order("created_at", { ascending: false })

  if (q) {
    // Search by content or tags. Supabase text search is user friendly if setup, but simple ilike is safer for now.
    // .or(`content.ilike.%${searchParams.q}%,tags.cs.{${searchParams.q}}`) // Simplification
    query = query.ilike('content', `%${q}%`)
  }

  const { data: entries } = await query

  return <JournalView initialEntries={entries || []} />
}
