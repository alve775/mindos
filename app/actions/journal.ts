"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { getCloudSession } from "@/lib/neon/auth"
import { deleteJournalEntryRow, insertJournalEntry, logJournalError, updateJournalEntryRow, type JournalFields } from "@/lib/neon/journal"
import { getUserToday } from "@/lib/timezone-server"
import { journalSchema, type JournalInput } from "@/lib/validations"

type Failure = {
  error: string
  code: "SIGNED_OUT" | "ACCOUNT_CHANGED" | "UNAVAILABLE" | "INVALID" | "NOT_FOUND"
}
type Success = { success: true; error?: undefined; code?: undefined }

const UNAVAILABLE: Failure = { code: "UNAVAILABLE", error: "Your account can't be reached, so we couldn't confirm that change. Please try again." }
const NOT_FOUND: Failure = { code: "NOT_FOUND", error: "That entry no longer exists." }

// `accountId` is the account the open page was made for. Without it, a draft left in one tab would be saved
// to whichever account was logged in later from another tab.
async function authorize(accountId: unknown): Promise<{ userId: string; error?: undefined } | Failure> {
  const session = await getCloudSession({ refresh: true })
  if (session.status === "unavailable") return UNAVAILABLE
  if (session.status === "signed-out") {
    return { code: "SIGNED_OUT", error: "Your session has ended. Copy your text, then log in again." }
  }
  if (session.user.id !== accountId) {
    return { code: "ACCOUNT_CHANGED", error: "A different account is logged in now, so nothing was changed. Copy your text, then reload this page." }
  }
  return { userId: session.user.id }
}

function toFields(input: unknown): { fields: JournalFields; error?: undefined } | Failure {
  const parsed = journalSchema.safeParse(input)
  if (!parsed.success) return { code: "INVALID", error: parsed.error.issues[0]?.message ?? "Invalid entry" }
  return {
    fields: {
      title: parsed.data.title || null,
      content: parsed.data.content,
      tags: parsed.data.tags,
      mood: parsed.data.mood ?? null,
    },
  }
}

export async function createJournalEntry(accountId: string, input: JournalInput): Promise<(Success & { id: string }) | Failure> {
  const account = await authorize(accountId)
  if (account.error !== undefined) return account
  const entry = toFields(input)
  if (entry.error !== undefined) return entry

  let id: string
  try {
    // Multiple entries per day are allowed; entry_date is the user's local day
    id = await insertJournalEntry(account.userId, await getUserToday(), entry.fields)
  } catch (error) {
    logJournalError("create", error)
    return UNAVAILABLE
  }
  revalidatePath("/app/journal")
  return { success: true, id }
}

export async function updateJournalEntry(accountId: string, id: string, input: JournalInput): Promise<Success | Failure> {
  const account = await authorize(accountId)
  if (account.error !== undefined) return account
  const entryId = z.guid().safeParse(id)
  if (!entryId.success) return NOT_FOUND
  const entry = toFields(input)
  if (entry.error !== undefined) return entry

  let updated: boolean
  try {
    updated = await updateJournalEntryRow(account.userId, entryId.data, entry.fields)
  } catch (error) {
    logJournalError("update", error)
    return UNAVAILABLE
  }
  // Refresh the list after a miss too: it is showing an entry that has gone
  revalidatePath("/app/journal")
  return updated ? { success: true } : NOT_FOUND
}

export async function deleteJournalEntry(accountId: string, id: string): Promise<Success | Failure> {
  const account = await authorize(accountId)
  if (account.error !== undefined) return account
  const entryId = z.guid().safeParse(id)
  if (!entryId.success) return NOT_FOUND

  let deleted: boolean
  try {
    deleted = await deleteJournalEntryRow(account.userId, entryId.data)
  } catch (error) {
    logJournalError("delete", error)
    return UNAVAILABLE
  }
  revalidatePath("/app/journal")
  return deleted ? { success: true } : NOT_FOUND
}
