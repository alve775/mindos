"use client"

import { useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { createCheckin } from "@/app/actions/checkin"
import { toast } from "sonner"
import { upsertTodayCheckin } from "@/lib/dataStore"
import { Heart, Zap, Brain, Moon, Loader2 } from "lucide-react"

type CheckinData = {
  mood?: number | null
  stress?: number | null
  energy?: number | null
  sleep_hours?: number | null
}

const sliderConfig = [
  { name: "mood", label: "Mood", icon: Heart, color: "text-rose-500", bg: "bg-rose-500", track: "bg-rose-200 dark:bg-rose-900/40" },
  { name: "energy", label: "Energy", icon: Zap, color: "text-amber-500", bg: "bg-amber-500", track: "bg-amber-200 dark:bg-amber-900/40" },
  { name: "stress", label: "Stress", icon: Brain, color: "text-violet-500", bg: "bg-violet-500", track: "bg-violet-200 dark:bg-violet-900/40" },
  { name: "sleep_hours", label: "Sleep", icon: Moon, color: "text-indigo-500", bg: "bg-indigo-500", track: "bg-indigo-200 dark:bg-indigo-900/40", max: 12, step: 0.5, suffix: "hrs" },
]

export function CheckinCard({ initialData, onSaved }: { initialData?: CheckinData | null, onSaved?: () => void }) {
  const [loading, setLoading] = useState(false)
  const [values, setValues] = useState({
    mood: initialData?.mood ?? 5,
    energy: initialData?.energy ?? 5,
    stress: initialData?.stress ?? 5,
    sleep_hours: initialData?.sleep_hours ?? 7,
  })

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    const guest = process.env.NEXT_PUBLIC_AUTH_DISABLED === "true"
    if (guest) {
      upsertTodayCheckin({
        mood: Number(values.mood),
        energy: Number(values.energy),
        stress: Number(values.stress),
        sleepHours: Number(values.sleep_hours),
      })
      setLoading(false)
      toast.success("Check-in saved!")
      onSaved?.()
      return
    }
    const formData = new FormData()
    formData.append("mood", String(values.mood))
    formData.append("energy", String(values.energy))
    formData.append("stress", String(values.stress))
    formData.append("sleep_hours", String(values.sleep_hours))
    const result = await createCheckin(formData)
    setLoading(false)

    if (result.error) {
      toast.error(result.error)
    } else {
      toast.success("Check-in saved!")
      onSaved?.()
    }
  }

  return (
    <Card className="glass">
      <CardHeader>
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-lg bg-primary/10">
            <Heart className="h-4 w-4 text-primary" />
          </div>
          <div>
            <CardTitle>Daily Check-in</CardTitle>
            <CardDescription>How are you feeling today?</CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {sliderConfig.map((item) => {
              const max = item.max ?? 10
              const step = item.step ?? 1
              const key = item.name as keyof typeof values
              const val = values[key]
              const pct = ((Number(val) - (item.name === "sleep_hours" ? 0 : 1)) / (max - (item.name === "sleep_hours" ? 0 : 1))) * 100

              return (
                <div key={item.name} className="space-y-3">
                  <div className="flex items-center justify-between">
                    <Label className="flex items-center gap-2 text-sm font-medium">
                      <item.icon className={`h-4 w-4 ${item.color}`} />
                      {item.label}
                    </Label>
                    <span className={`text-lg font-bold ${item.color}`}>
                      {val}{item.suffix ? ` ${item.suffix}` : ""}
                    </span>
                  </div>
                  <div className="relative">
                    <div className={`absolute top-1/2 left-0 right-0 h-2 rounded-full ${item.track} -translate-y-1/2`} />
                    <div
                      className={`absolute top-1/2 left-0 h-2 rounded-full ${item.bg} -translate-y-1/2 transition-all duration-150`}
                      style={{ width: `${pct}%` }}
                    />
                    <input
                      type="range"
                      name={item.name}
                      min={item.name === "sleep_hours" ? 0 : 1}
                      max={max}
                      step={step}
                      value={val ?? 5}
                      onChange={(e) => setValues(prev => ({ ...prev, [key]: Number(e.target.value) }))}
                      className="relative w-full h-6 appearance-none bg-transparent cursor-pointer z-10
                        [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:h-5
                        [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:border-2
                        [&::-webkit-slider-thumb]:border-current [&::-webkit-slider-thumb]:shadow-md [&::-webkit-slider-thumb]:transition-transform
                        [&::-webkit-slider-thumb]:hover:scale-125
                        [&::-moz-range-thumb]:w-5 [&::-moz-range-thumb]:h-5 [&::-moz-range-thumb]:rounded-full
                        [&::-moz-range-thumb]:bg-white [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-current
                        [&::-moz-range-thumb]:shadow-md"
                      style={{ color: `var(--${item.bg.replace('bg-', '')})` }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
          
          <Button type="submit" disabled={loading} className="w-full md:w-auto">
            {loading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Saving...
              </>
            ) : (
              initialData ? "Update Check-in" : "Save Check-in"
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
