"use client"

import { useRef, useSyncExternalStore, useState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { toast } from "sonner"
import { exportAll, getSettings, importAll, resetAll, subscribe, updateSettings } from "@/lib/dataStore"
import { useTheme } from "next-themes"

type SettingsUser = {
  email?: string | null
}

export function SettingsView({ user }: { user: SettingsUser }) {
  const settings = useSyncExternalStore(subscribe, getSettings, getSettings)
  const [localName, setLocalName] = useState(settings.profileName || "")
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const { setTheme } = useTheme()
  const theme = settings.theme || "light"

  function handleExport() {
    const data = exportAll()
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `mindos-export-${new Date().toISOString()}.json`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    toast.success("Export downloaded")
  }

  function handleImport(file: File) {
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result))
        importAll(data)
        toast.success("Data imported")
      } catch {
        toast.error("Invalid file")
      }
    }
    reader.readAsText(file)
  }

  function handleReset() {
    if (confirm("Reset all MindOS data? This cannot be undone.")) {
      resetAll()
      toast.success("Data reset")
    }
  }

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      <h1 className="text-3xl font-bold">Settings</h1>

      <Card>
        <CardHeader>
          <CardTitle>Profile</CardTitle>
          <CardDescription>Personalize your guest profile.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Display name</Label>
            <div className="flex gap-2">
              <Input
                value={localName}
                placeholder="guest"
                onChange={e => setLocalName(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    updateSettings({ profileName: localName })
                    toast.success("Profile name updated")
                  }
                }}
              />
              <Button 
                variant="secondary" 
                onClick={() => {
                  updateSettings({ profileName: localName })
                  toast.success("Profile name updated")
                }}
              >
                Save
              </Button>
            </div>
          </div>
          <div className="space-y-2">
            <Label>Theme</Label>
            <Select 
              value={theme} 
              onValueChange={(v) => {
                const newTheme = v as "light" | "dark"
                updateSettings({ theme: newTheme })
                setTheme(newTheme)
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="light">Light</SelectItem>
                <SelectItem value="dark">Dark</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>App preferences</CardTitle>
          <CardDescription>Customize your default focus durations.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-3">
          {(() => {
            const base = settings.pomodoro || { focus: 25, short: 5, long: 15 }
            return (
              <>
          <div className="space-y-2">
            <Label>Focus</Label>
            <Input
              type="number"
              min="1"
              value={settings.pomodoro?.focus ?? 25}
              onChange={e => updateSettings({ pomodoro: { ...base, focus: Number(e.target.value) } })}
            />
          </div>
          <div className="space-y-2">
            <Label>Short break</Label>
            <Input
              type="number"
              min="1"
              value={settings.pomodoro?.short ?? 5}
              onChange={e => updateSettings({ pomodoro: { ...base, short: Number(e.target.value) } })}
            />
          </div>
          <div className="space-y-2">
            <Label>Long break</Label>
            <Input
              type="number"
              min="1"
              value={settings.pomodoro?.long ?? 15}
              onChange={e => updateSettings({ pomodoro: { ...base, long: Number(e.target.value) } })}
            />
          </div>
              </>
            )
          })()}
          <div className="space-y-2 md:col-span-3">
            <Label>Week starts on</Label>
            <Select value={settings.weekStart || "monday"} onValueChange={v => updateSettings({ weekStart: v as "sunday" | "monday" })}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="sunday">Sunday</SelectItem>
                <SelectItem value="monday">Monday</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Data</CardTitle>
          <CardDescription>Manage your local guest data.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Button onClick={handleExport} variant="outline">Export my data</Button>
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              className="hidden"
              onChange={e => {
                const file = e.target.files?.[0]
                if (file) handleImport(file)
                if (fileInputRef.current) fileInputRef.current.value = ""
              }}
            />
            <Button onClick={() => fileInputRef.current?.click()} variant="outline">Import data</Button>
          </div>
          <Button onClick={handleReset} variant="destructive">Reset all data</Button>
        </CardContent>
      </Card>

      <div className="text-sm text-muted-foreground">Signed in as {user?.email || "guest"}</div>
    </div>
  )
}
