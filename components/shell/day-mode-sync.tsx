"use client"

import { useGuestMode } from "@/components/guest-mode-provider"
import { useEffect, useRef, useSyncExternalStore } from "react"
import { useRouter } from "next/navigation"
import { isHardDay } from "@/lib/day-state"
import { listCheckins, subscribe, type Checkin } from "@/lib/dataStore"
import { useLocalDate } from "@/components/shell/use-local-date"

const EMPTY: Checkin[] = []

type DatedServerCheckin = {
  date: string
  mood?: number | null
  stress?: number | null
  sleep_hours?: number | null
}

// A dated payload cannot keep yesterday's hard mode alive while fresh server data is loading.
export function DayModeSync({ serverCheckin, serverToday }: { serverCheckin: DatedServerCheckin | null; serverToday: string }) {
  const guest = useGuestMode()
  const router = useRouter()
  const checkins = useSyncExternalStore(subscribe, listCheckins, () => EMPTY)
  const today = useLocalDate(serverToday)
  const guestCheckin = checkins.find(c => c.date === today)
  const checkin = guest ? guestCheckin : serverCheckin?.date === today ? {
    mood: serverCheckin.mood,
    stress: serverCheckin.stress,
    sleepHours: serverCheckin.sleep_hours == null ? null : Number(serverCheckin.sleep_hours),
  } : null
  const hard = isHardDay(checkin)
  const refreshedDate = useRef(serverToday)

  useEffect(() => {
    document.documentElement.dataset.day = hard ? "hard" : "ordinary"
  }, [hard])

  useEffect(() => {
    if (guest || refreshedDate.current === today) return
    refreshedDate.current = today
    router.refresh()
  }, [guest, today, router])

  useEffect(() => () => {
    delete document.documentElement.dataset.day
  }, [])

  return null
}
