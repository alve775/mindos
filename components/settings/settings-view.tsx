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
import { Download, HardDrive, Palette, Save, Timer, Trash2, Upload, User } from "lucide-react"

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
    <div className="space-y-6 max-w-2xl mx-auto animate-fade-in-up">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
        <p className="text-muted-foreground mt-1">Customize your MindOS experience.</p>
      </div>

      {/* Profile */}
      <Card className="glass">
        <CardHeader>
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-primary/10">
              <User className="h-4 w-4 text-primary" />
            </div>
            <div>
              <CardTitle className="text-base">Profile</CardTitle>
              <CardDescription>Personalize your guest profile.</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label className="text-xs uppercase tracking-wider text-muted-foreground">Display Name</Label>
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
                className="rounded-xl"
              />
              <Button 
                variant="secondary" 
                onClick={() => {
                  updateSettings({ profileName: localName })
                  toast.success("Profile name updated")
                }}
                className="rounded-xl"
              >
                <Save className="mr-2 h-4 w-4" />
                Save
              </Button>
            </div>
          </div>
          <div className="space-y-2">
            <Label className="text-xs uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <Palette className="h-3.5 w-3.5" />
              Theme
            </Label>
            <Select 
              value={theme} 
              onValueChange={(v) => {
                const newTheme = v as "light" | "dark"
                updateSettings({ theme: newTheme })
                setTheme(newTheme)
              }}
            >
              <SelectTrigger className="rounded-xl">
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

      {/* App Preferences */}
      <Card className="glass">
        <CardHeader>
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-amber-500/10">
              <Timer className="h-4 w-4 text-amber-500" />
            </div>
            <div>
              <CardTitle className="text-base">Focus Durations</CardTitle>
              <CardDescription>Customize your default Pomodoro timers.</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-3">
          {(() => {
            const base = settings.pomodoro || { focus: 25, short: 5, long: 15 }
            return (
              <>
                <div className="space-y-2">
                  <Label className="text-xs uppercase tracking-wider text-muted-foreground">Focus (min)</Label>
                  <Input
                    type="number"
                    min="1"
                    value={settings.pomodoro?.focus ?? 25}
                    onChange={e => updateSettings({ pomodoro: { ...base, focus: Number(e.target.value) } })}
                    className="rounded-xl"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs uppercase tracking-wider text-muted-foreground">Short Break (min)</Label>
                  <Input
                    type="number"
                    min="1"
                    value={settings.pomodoro?.short ?? 5}
                    onChange={e => updateSettings({ pomodoro: { ...base, short: Number(e.target.value) } })}
                    className="rounded-xl"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs uppercase tracking-wider text-muted-foreground">Long Break (min)</Label>
                  <Input
                    type="number"
                    min="1"
                    value={settings.pomodoro?.long ?? 15}
                    onChange={e => updateSettings({ pomodoro: { ...base, long: Number(e.target.value) } })}
                    className="rounded-xl"
                  />
                </div>
              </>
            )
          })()}
          <div className="space-y-2 md:col-span-3">
            <Label className="text-xs uppercase tracking-wider text-muted-foreground">Week Starts On</Label>
            <Select value={settings.weekStart || "monday"} onValueChange={v => updateSettings({ weekStart: v as "sunday" | "monday" })}>
              <SelectTrigger className="rounded-xl">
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

      {/* Data Management */}
      <Card className="glass">
        <CardHeader>
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-emerald-500/10">
              <HardDrive className="h-4 w-4 text-emerald-500" />
            </div>
            <div>
              <CardTitle className="text-base">Data</CardTitle>
              <CardDescription>Manage your local guest data.</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Button onClick={handleExport} variant="outline" className="rounded-xl">
              <Download className="mr-2 h-4 w-4" />
              Export
            </Button>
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
              <Button onClick={() => fileInputRef.current?.click()} variant="outline" className="rounded-xl">
                <Upload className="mr-2 h-4 w-4" />
                Import
              </Button>
            </div>
          </div>
          <div className="pt-2">
            <Button onClick={handleReset} variant="ghost" className="rounded-xl text-destructive hover:text-destructive hover:bg-destructive/8">
              <Trash2 className="mr-2 h-4 w-4" />
              Reset all data
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="flex items-center gap-2 text-sm text-muted-foreground pb-4">
        <div className="w-2 h-2 rounded-full bg-emerald-500" />
        Signed in as {user?.email || "guest"}
      </div>
    </div>
  )
}
