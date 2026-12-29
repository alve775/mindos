"use client"

import { createContext, useContext, type ReactNode } from "react"

const GuestModeContext = createContext(false)

/** Server and client rendering share the same decision, including server-only flags. */
export function GuestModeProvider({ guest, children }: { guest: boolean; children: ReactNode }) {
  return <GuestModeContext.Provider value={guest}>{children}</GuestModeContext.Provider>
}

export function useGuestMode() {
  return useContext(GuestModeContext)
}
