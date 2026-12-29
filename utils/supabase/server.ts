import type { SupabaseClient } from "@supabase/supabase-js"

/**
 * Supabase is switched off. The check-in, task, focus, metrics and settings actions still call this, and
 * Server Actions can be requested directly even when no page uses them, so they all stop here.
 * They move to Neon in a later phase.
 */
export async function createClient(): Promise<SupabaseClient> {
  throw new Error("This feature is not available for accounts yet.")
}
