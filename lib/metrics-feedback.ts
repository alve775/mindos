"use client"

import { toast } from "sonner"
import { retryDailyMetrics } from "@/app/actions/metrics"

export function showMetricsWarning(message: string, date: string) {
  toast.warning(message, {
    duration: Infinity,
    action: {
      label: "Retry score",
      onClick: async () => {
        try {
          const result = await retryDailyMetrics(date)
          if (result.error) showMetricsWarning(result.error, date)
          else toast.success("Score updated")
        } catch {
          showMetricsWarning("Could not update the score. Check your connection and try again.", date)
        }
      },
    },
  })
}
