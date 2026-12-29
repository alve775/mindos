import { neon, type NeonQueryFunctionInTransaction, type NeonQueryInTransaction } from "@neondatabase/serverless"
import { runtimeDatabaseUrl } from "@/lib/neon/env"

export type CloudJournalEntry = {
  id: string
  entry_date: string
  created_at: string
  title: string | null
  content: string
  tags: string[]
  mood: number | null
}

export type JournalFields = Pick<CloudJournalEntry, "title" | "content" | "tags" | "mood">

/**
 * Runs one query as a verified user. The identity lasts only for this transaction, so a pooled connection
 * can't carry it into someone else's request. Queries also filter by user_id, as a second check beside RLS.
 */
async function queryAsUser<Row>(
  userId: string,
  query: (sql: NeonQueryFunctionInTransaction<false, false>) => NeonQueryInTransaction,
): Promise<Row[]> {
  const sql = neon(runtimeDatabaseUrl(), { fetchOptions: { cache: "no-store" } })
  const [, rows] = await sql.transaction(txn => [
    txn`select set_config('app.user_id', ${userId}, true)`,
    query(txn),
  ])
  return rows as Row[]
}

/** Database errors can quote the rejected row, which is private journal text. Log only the error code. */
export function logJournalError(operation: string, error: unknown) {
  const code = error && typeof error === "object" && "code" in error ? String(error.code) : "unknown"
  console.error(`[journal] ${operation} failed:`, code)
}

// Dates are returned as text: the driver would turn them into Date objects in the server's timezone.
export function listJournalEntries(userId: string) {
  return queryAsUser<CloudJournalEntry>(userId, sql => sql`
    select id, entry_date::text as entry_date, title, content, tags, mood,
      to_char(created_at at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as created_at
    from public.journal_entries
    where user_id = ${userId}::uuid
    order by journal_entries.entry_date desc, journal_entries.created_at desc
  `)
}

export async function insertJournalEntry(userId: string, entryDate: string, entry: JournalFields): Promise<string> {
  const rows = await queryAsUser<{ id: string }>(userId, sql => sql`
    insert into public.journal_entries (user_id, entry_date, title, content, mood, tags)
    values (${userId}::uuid, ${entryDate}::date, ${entry.title}, ${entry.content}, ${entry.mood}::int, ${entry.tags}::text[])
    returning id
  `)
  if (rows.length !== 1) throw new Error("Journal entry was not created")
  return rows[0].id
}

/** False when the entry doesn't exist or isn't this user's. */
export async function updateJournalEntryRow(userId: string, id: string, entry: JournalFields): Promise<boolean> {
  const rows = await queryAsUser<{ id: string }>(userId, sql => sql`
    update public.journal_entries
    set title = ${entry.title}, content = ${entry.content}, mood = ${entry.mood}::int, tags = ${entry.tags}::text[]
    where id = ${id}::uuid and user_id = ${userId}::uuid
    returning id
  `)
  return rows.length === 1
}

/** False when the entry doesn't exist or isn't this user's. */
export async function deleteJournalEntryRow(userId: string, id: string): Promise<boolean> {
  const rows = await queryAsUser<{ id: string }>(userId, sql => sql`
    delete from public.journal_entries
    where id = ${id}::uuid and user_id = ${userId}::uuid
    returning id
  `)
  return rows.length === 1
}
