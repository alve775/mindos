import { getUserToday } from "@/lib/timezone-server"
import { DashboardView } from "@/components/dashboard/dashboard-view"
import { buildWeek } from "@/lib/day-state"

export const metadata = {
  title: "Today — MindOS",
  description: "Your daily overview: check-in, cognitive load score, focus progress, and upcoming tasks.",
}

export default async function DashboardPage() {
  const today = await getUserToday()
  return (
    <DashboardView
      user={{ email: "guest" }}
      checkin={null}
      tasks={[]}
      metrics={null}
      week={buildWeek(today, {}, {})}
      streak={0}
      focusMinutesToday={0}
      serverToday={today}
      checkinDates={[]}
    />
  )
}
