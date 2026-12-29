import { JournalView } from "@/components/journal/journal-view"
import { getUserToday } from "@/lib/timezone-server"

export const metadata = {
  title: "Journal — MindOS",
  description: "Write daily thoughts and reflections to track your mental wellbeing.",
}

export default async function JournalPage() {
  return <JournalView initialEntries={[]} serverToday={await getUserToday()} serverCheckin={null} />
}
