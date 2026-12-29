"use client"

import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"
import { JournalView, type JournalViewProps } from "@/components/journal/journal-view"
import { Button } from "@/components/ui/button"

type Entries = JournalViewProps["initialEntries"]

type Props = {
  accountId: string | null
  initialEntries: Entries | null
  serverToday: string
  serverCheckin: JournalViewProps["serverCheckin"]
}

function Unavailable({ retrying, onRetry }: { retrying: boolean; onRetry: () => void }) {
  return (
    <section aria-labelledby="unavailable-heading" className="panel max-w-lg p-7 sm:p-10">
      <h1 id="unavailable-heading" className="text-[28px] leading-tight sm:text-[34px]">
        Your account journal can&apos;t be reached
      </h1>
      <p className="mt-4 text-base leading-relaxed text-muted-foreground">
        This is a connection problem. Your saved entries have not been changed. Please try again in a moment.
      </p>
      <div className="mt-7">
        <Button type="button" size="lg" onClick={onRetry} disabled={retrying}>
          {retrying ? "Trying again…" : "Try again"}
        </Button>
      </div>
    </section>
  )
}

// Shown when a change was refused and nothing unsaved was open, so there is no draft to hold
function AccountChanged() {
  return (
    <section aria-labelledby="account-changed-heading" className="panel max-w-lg p-7 sm:p-10">
      <h1 id="account-changed-heading" className="text-[28px] leading-tight sm:text-[34px]">
        A different account is logged in
      </h1>
      <p className="mt-4 text-base leading-relaxed text-muted-foreground">
        Nothing was changed. Reload to open the current account&apos;s journal.
      </p>
      <Button type="button" size="lg" className="mt-7" onClick={() => window.location.reload()}>Reload</Button>
    </section>
  )
}

// Keeps an open editor mounted across server refreshes, including an outage on reload. An outage keeps
// the loaded account. A new account id starts a fresh editor from its own entries, unless the open one has
// unsaved text: that draft is then held on screen, alone and read-only, until the page is reloaded.
export function AccountJournal({ accountId, initialEntries, serverToday, serverCheckin }: Props) {
  const router = useRouter()
  const [retrying, startRetrying] = useTransition()
  const [unsaved, setUnsaved] = useState(false)
  // The account a refused save or delete belonged to. Naming it means a late answer can't block a newer one.
  const [refusedId, setRefusedId] = useState<string | null>(null)
  const [loaded, setLoaded] = useState<{ accountId: string | null; entries: Entries | null; held?: boolean }>({
    accountId,
    entries: initialEntries,
  })

  let current = loaded
  const refused = loaded.accountId !== null && loaded.accountId === refusedId
  const otherAccount = accountId !== null && accountId !== loaded.accountId
  if (loaded.held) {
    // Nothing the server sends replaces a held draft
  } else if (loaded.accountId !== null && unsaved && (otherAccount || refused)) {
    current = { accountId: loaded.accountId, entries: [], held: true }
    setLoaded(current)
  } else if (otherAccount) {
    current = { accountId, entries: initialEntries }
    setLoaded(current)
    setRefusedId(null)
  } else if (accountId !== null && initialEntries !== null && initialEntries !== loaded.entries) {
    current = { accountId: loaded.accountId, entries: initialEntries }
    setLoaded(current)
  }

  function retry() {
    startRetrying(() => {
      try {
        router.refresh()
      } catch {
        // Keep the current editor and error state; a later retry can still succeed.
      }
    })
  }

  const unavailable = accountId === null || initialEntries === null
  if (current.accountId === null || current.entries === null) {
    return <Unavailable retrying={retrying} onRetry={retry} />
  }
  if (refused && !current.held && !otherAccount) return <AccountChanged />

  return (
    <JournalView
      key={current.accountId}
      accountId={current.accountId}
      initialEntries={current.entries}
      serverToday={serverToday}
      serverCheckin={serverCheckin}
      syncError={unavailable}
      retrying={retrying}
      onRetry={retry}
      held={current.held}
      onUnsavedChange={setUnsaved}
      onAccountChanged={setRefusedId}
    />
  )
}
