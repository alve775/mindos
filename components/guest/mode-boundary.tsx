"use client"

import { Fragment, useEffect, useState, useSyncExternalStore, type ReactNode } from "react"
import { usePathname, useRouter } from "next/navigation"
import { getModeEpoch, subscribe } from "@/lib/dataStore"

const serverEpoch = () => 0

function GoToToday() {
  const router = useRouter()
  useEffect(() => router.replace("/"), [router])
  return <div className="min-h-[70vh]" />
}

// Switching between demo and personal data starts again on Today with a fresh page. Otherwise a
// draft, dialog or timer opened in one could be saved into the other. The old page is removed
// straight away, so a link such as /focus?autostart=1 cannot start a second timer.
export function ModeBoundary({ children }: { children: ReactNode }) {
  const epoch = useSyncExternalStore(subscribe, getModeEpoch, serverEpoch)
  const pathname = usePathname()
  const [settledEpoch, setSettledEpoch] = useState(epoch)

  if (epoch !== settledEpoch) {
    if (pathname !== "/" && pathname !== "/dashboard") return <GoToToday />
    setSettledEpoch(epoch)
  }
  return <Fragment key={epoch}>{children}</Fragment>
}
