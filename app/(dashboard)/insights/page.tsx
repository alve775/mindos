import { InsightsView } from "@/components/insights/insights-view"

export const metadata = {
  title: "Insights — MindOS",
  description: "Visualize your mood, sleep, focus, and cognitive load trends over time.",
}

export default function InsightsPage() {
  return <InsightsView data={[]} guestMode />
}
