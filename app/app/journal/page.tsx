import { redirect } from "next/navigation"
import { AccountBar } from "@/components/cloud/account-bar"
import { AccountJournal } from "@/components/cloud/account-journal"
import { GuestModeProvider } from "@/components/guest-mode-provider"
import { Sky } from "@/components/shell/sky"
import { getCloudSession } from "@/lib/neon/auth"
import { listJournalEntries, logJournalError } from "@/lib/neon/journal"
import { getUserToday } from "@/lib/timezone-server"

export const metadata = {
  title: "Account journal — MindOS",
  description: "Your MindOS journal, saved to your account.",
}

async function loadEntries(userId: string) {
  try {
    return await listJournalEntries(userId)
  } catch (error) {
    logJournalError("list", error)
    return null
  }
}

export default async function AccountJournalPage() {
  const session = await getCloudSession()
  if (session.status === "signed-out") redirect("/login?message=session-ended")

  const user = session.status === "signed-in" ? session.user : null
  const entries = user && await loadEntries(user.id)

  return (
    <GuestModeProvider guest={false}>
      <main className="relative min-h-screen min-w-0">
        <Sky className="dashboard-sky h-[560px]" />
        <div className="relative mx-auto max-w-[1160px] px-[18px] py-7 md:px-10 lg:py-11">
          <AccountBar email={user?.email} />
          <AccountJournal
            accountId={user?.id ?? null}
            initialEntries={entries ?? null}
            serverToday={await getUserToday()}
            serverCheckin={null}
          />
        </div>
      </main>
    </GuestModeProvider>
  )
}
