
import Link from "next/link"
import { createClient } from "@/utils/supabase/server"
import { JournalView } from "@/components/journal/journal-view"

export default async function JournalPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; days?: string; new?: string }>
}) {
  const { q, new: isNew } = await searchParams
  const authDisabled =
    process.env.AUTH_DISABLED === "true" ||
    process.env.NEXT_PUBLIC_AUTH_DISABLED === "true"
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  
  if (!user && !authDisabled) {
    return (
      <p className="text-muted-foreground">
        Please <Link href="/login" className="text-primary underline underline-offset-4">log in</Link> to see your journal.
      </p>
    )
  }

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
