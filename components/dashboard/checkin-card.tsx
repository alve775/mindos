"use client"

import { useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { createCheckin } from "@/app/actions/checkin"
import { toast } from "sonner"
import { upsertTodayCheckin } from "@/lib/dataStore"

type CheckinData = {
  mood?: number | null
  stress?: number | null
  energy?: number | null
  sleep_hours?: number | null
}
// Slider component was not manually created, I need to check if I need to create it.
// I installed dependencies for slider? No, I didn't see slider in my install list.
// I will need to create slider component or use inputs for now.
// I'll use simple Number inputs for simplicity unless I create Slider.
// Requirements said "shadcn/ui components". Slider is one.
// I'll skip slider for now and use Select or Input for speed, or create Slider.
// Let's use Input type="range" or just custom styled input.

export function CheckinCard({ initialData, onSaved }: { initialData?: CheckinData | null, onSaved?: () => void }) {
  const [loading, setLoading] = useState(false)
  
  async function handleSubmit(formData: FormData) {
    setLoading(true)
    const guest = process.env.NEXT_PUBLIC_AUTH_DISABLED === "true"
    if (guest) {
      const mood = Number(formData.get("mood"))
      const energy = Number(formData.get("energy"))
      const stress = Number(formData.get("stress"))
      const sleepHours = Number(formData.get("sleep_hours"))
      upsertTodayCheckin({ mood, energy, stress, sleepHours })
      setLoading(false)
      toast.success("Check-in saved!")
      onSaved?.()
      return
    }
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
    <Card className="bg-white/70 dark:bg-muted/40 backdrop-blur supports-[backdrop-filter]:bg-white/50">
      <CardHeader>
        <CardTitle>Daily Check-in</CardTitle>
        <CardDescription>How are you feeling today?</CardDescription>
      </CardHeader>
      <CardContent>
        <form action={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="mood">Mood (1-10)</Label>
              <Input 
                id="mood" 
                name="mood" 
                type="number" 
                min="1" 
                max="10" 
                defaultValue={initialData?.mood ?? 5} 
                required 
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="energy">Energy (1-10)</Label>
              <Input 
                 id="energy" 
                 name="energy" 
                 type="number" 
                 min="1" 
                 max="10" 
                 defaultValue={initialData?.energy ?? 5} 
                 required 
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="stress">Stress (1-10)</Label>
              <Input 
                 id="stress" 
                 name="stress" 
                 type="number" 
                 min="1" 
                 max="10" 
                 defaultValue={initialData?.stress ?? 5} 
                 required 
              />
            </div>
             <div className="space-y-2">
              <Label htmlFor="sleep_hours">Sleep (Hours)</Label>
              <Input 
                 id="sleep_hours" 
                 name="sleep_hours" 
                 type="number" 
                 step="0.1"
                 min="0" 
                 max="12" 
                 defaultValue={initialData?.sleep_hours ?? 7} 
                 required 
              />
            </div>
          </div>
          
          <Button type="submit" disabled={loading}>
            {loading ? "Saving..." : initialData ? "Update Check-in" : "Save Check-in"}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
