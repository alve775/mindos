"use client"

import { useSyncExternalStore } from "react"
import { format } from "date-fns"

const listeners = new Set<() => void>()
let timer: ReturnType<typeof setTimeout> | undefined
let previousDate = ""

export function getDeviceDate() {
  return format(new Date(), "yyyy-MM-dd")
}

function checkDate() {
  const date = getDeviceDate()
  if (date === previousDate) return
  previousDate = date
  listeners.forEach(listener => listener())
}

function schedule() {
  // Align to the wall clock so midnight is caught at its first minute boundary.
  timer = setTimeout(() => {
    checkDate()
    schedule()
  }, 60_000 - (Date.now() % 60_000))
}

function wake() {
  checkDate()
  clearTimeout(timer)
  schedule()
}

// All consumers share a timer. Sleeping/background tabs catch up on focus or visibility.
export function subscribeLocalDate(listener: () => void) {
  listeners.add(listener)
  if (listeners.size === 1) {
    previousDate = getDeviceDate()
    schedule()
    window.addEventListener("focus", wake)
    document.addEventListener("visibilitychange", wake)
  }
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) {
      clearTimeout(timer)
      timer = undefined
      window.removeEventListener("focus", wake)
      document.removeEventListener("visibilitychange", wake)
    }
  }
}

// SSR uses getUserToday's cookie-based date; hydration then adopts the device's date.
export function useLocalDate(serverDate: string) {
  return useSyncExternalStore(subscribeLocalDate, getDeviceDate, () => serverDate)
}
