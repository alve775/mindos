import { FocusTimer } from "@/components/focus/timer"
import { FocusHistory } from "@/components/focus/focus-history"
import { parseMinutesOverride } from "@/lib/day-state"

export const metadata = {
  title: "Focus — MindOS",
  description: "Start a Pomodoro focus session, track distractions, and rate your concentration.",
}

export default async function FocusPage({
  searchParams,
}: {
  searchParams: Promise<{ autostart?: string | string[]; minutes?: string | string[] }>
}) {
  const { autostart, minutes } = await searchParams
  const minutesOverride = parseMinutesOverride(typeof minutes === "string" ? minutes : undefined)
  return (
    <FocusTimer
      tasks={[]}
      autoStart={autostart === "1"}
      minutesOverride={minutesOverride}
      heading={<h1 className="text-[34px] sm:text-[44px]">Focus</h1>}
      history={<FocusHistory />}
    />
  )
}
