"use client"

import { toast } from "sonner"

// Keep the draft/selection unchanged unless the mutation actually committed.
export function tryGuestMutation<T>(mutation: () => T): { success: true; value: T } | { success: false } {
  try {
    return { success: true, value: mutation() }
  } catch (error) {
    toast.error(error instanceof Error ? error.message : "Could not save your changes. Please try again.")
    return { success: false }
  }
}
