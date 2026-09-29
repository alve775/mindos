"use client"

import { useRef, useSyncExternalStore, useState, useTransition } from "react"
import type { ReactNode } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { toast } from "sonner"
import { exportAll, getSettings, importAll, resetAll, subscribe, updateSettings } from "@/lib/dataStore"
import { deleteAccount, downloadUserData, updateProfile } from "@/app/actions/settings"
import { useTheme } from "next-themes"

type SettingsUser = {
  email?: string | null
  fullName?: string | null
}

// Shared look for text/number fields and selects: an underline instead of a box.
const lineField = "field-line h-11 rounded-none bg-transparent px-0 text-base"

// A labelled row: label on the left on wide screens, stacked above the field on phones.
function Row({
  htmlFor,
  label,
  children,
}: {
  htmlFor: string
  label: string
  children: ReactNode
}) {
  return (
    <div className="grid gap-2 py-3 sm:grid-cols-[12rem_minmax(0,1fr)] sm:items-center sm:gap-8">
      <Label htmlFor={htmlFor}>{label}</Label>
      <div className="max-w-sm">{children}</div>
    </div>
  )
}

function Section({
  id,
  title,
  description,
  children,
}: {
  id: string
  title: string
  description: string
  children: ReactNode
}) {
  return (
    <section aria-labelledby={id} className="mt-10 border-t pt-8">
      <h2 id={id} className="text-xl">{title}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      <div className="mt-4">{children}</div>
    </section>
  )
}

// Profile name and data management go to Supabase when signed in.
// Theme, Pomodoro durations and week start stay as per-device preferences in localStorage.
export function SettingsView({ user, guestMode }: { user: SettingsUser; guestMode: boolean }) {
  const settings = useSyncExternalStore(subscribe, getSettings, getSettings)
  const [localName, setLocalName] = useState(
    guestMode ? settings.profileName || "" : user.fullName || ""
  )
  const [pending, startTransition] = useTransition()
  const router = useRouter()
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const { setTheme } = useTheme()
  const theme = settings.theme || "light"
  const pomodoro = settings.pomodoro || { focus: 25, short: 5, long: 15 }

  function downloadJson(data: unknown) {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `mindos-export-${new Date().toISOString()}.json`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
    toast.success("Export downloaded")
  }

  function handleSaveName() {
    if (guestMode) {
      updateSettings({ profileName: localName })
      toast.success("Profile name updated")
      return
    }
    startTransition(async () => {
      const res = await updateProfile(localName)
      if (res.error) toast.error(res.error)
      else toast.success("Profile name updated")
    })
  }

  function handleExport() {
    if (guestMode) {
      downloadJson(exportAll())
      return
    }
    startTransition(async () => {
      const res = await downloadUserData()
      if (res.error) toast.error(res.error)
      else downloadJson(res.data)
    })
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
    if (guestMode) {
      if (confirm("Reset all MindOS data? This cannot be undone.")) {
        resetAll()
        toast.success("Data reset")
      }
      return
    }
    if (!confirm("Delete all your MindOS data (check-ins, journal, tasks, focus sessions) and sign out? This cannot be undone.")) return
    startTransition(async () => {
      const res = await deleteAccount()
      if (res.error) {
        toast.error(res.error)
        return
      }
      toast.success("Your data was deleted")
      router.push("/login")
    })
  }

  return (
    <div className="max-w-2xl animate-fade-in-up">
      <header>
        <h1 className="text-3xl">Settings</h1>
        <p className="mt-2 text-muted-foreground">Customize your MindOS experience.</p>
      </header>

      <Section
        id="settings-profile"
        title="Profile"
        description={guestMode ? "Personalize your guest profile." : "How MindOS addresses you."}
      >
        <Row htmlFor="settings-name" label="Display name">
          <div className="flex items-end gap-3">
            <Input
              id="settings-name"
              value={localName}
              placeholder={guestMode ? "guest" : "Your name"}
              onChange={e => setLocalName(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter') handleSaveName()
              }}
              className={lineField}
            />
            <Button
              variant="outline"
              onClick={handleSaveName}
              disabled={pending}
              className="h-11 shrink-0"
            >
              Save
            </Button>
          </div>
        </Row>
        <Row htmlFor="settings-theme" label="Theme">
          <Select
            value={theme}
            onValueChange={(v) => {
              const newTheme = v as "light" | "dark"
              updateSettings({ theme: newTheme })
              setTheme(newTheme)
            }}
          >
            <SelectTrigger id="settings-theme" className={lineField}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="light">Light</SelectItem>
              <SelectItem value="dark">Dark</SelectItem>
            </SelectContent>
          </Select>
        </Row>
      </Section>

      <Section
        id="settings-focus"
        title="Focus durations"
        description="Customize your default Pomodoro timers."
      >
        <Row htmlFor="settings-focus-min" label="Focus (min)">
          <Input
            id="settings-focus-min"
            type="number"
            min="1"
            value={settings.pomodoro?.focus ?? 25}
            onChange={e => updateSettings({ pomodoro: { ...pomodoro, focus: Number(e.target.value) } })}
            className={`${lineField} w-24 tabular-nums`}
          />
        </Row>
        <Row htmlFor="settings-short-min" label="Short break (min)">
          <Input
            id="settings-short-min"
            type="number"
            min="1"
            value={settings.pomodoro?.short ?? 5}
            onChange={e => updateSettings({ pomodoro: { ...pomodoro, short: Number(e.target.value) } })}
            className={`${lineField} w-24 tabular-nums`}
          />
        </Row>
        <Row htmlFor="settings-long-min" label="Long break (min)">
          <Input
            id="settings-long-min"
            type="number"
            min="1"
            value={settings.pomodoro?.long ?? 15}
            onChange={e => updateSettings({ pomodoro: { ...pomodoro, long: Number(e.target.value) } })}
            className={`${lineField} w-24 tabular-nums`}
          />
        </Row>
        <Row htmlFor="settings-week-start" label="Week starts on">
          <Select
            value={settings.weekStart || "monday"}
            onValueChange={v => updateSettings({ weekStart: v as "sunday" | "monday" })}
          >
            <SelectTrigger id="settings-week-start" className={lineField}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="sunday">Sunday</SelectItem>
              <SelectItem value="monday">Monday</SelectItem>
            </SelectContent>
          </Select>
        </Row>
      </Section>

      <Section
        id="settings-data"
        title="Data"
        description={guestMode ? "Manage your local guest data." : "Export or delete your account data."}
      >
        <div className="flex flex-wrap gap-3">
          <Button onClick={handleExport} disabled={pending} variant="outline" className="h-11">
            Export
          </Button>
          {guestMode && (
            <>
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
              <Button onClick={() => fileInputRef.current?.click()} variant="outline" className="h-11">
                Import
              </Button>
            </>
          )}
        </div>
        <p className="mt-3 text-sm text-muted-foreground">
          {guestMode
            ? "Export downloads everything as a JSON file. Import restores from one."
            : "Export downloads everything as a JSON file."}
        </p>
      </Section>

      {/* Set apart: the one irreversible action */}
      <section aria-labelledby="settings-delete" className="mt-16 border-t pt-8">
        <h2 id="settings-delete" className="sr-only">Delete data</h2>
        <Button
          variant="link"
          onClick={handleReset}
          disabled={pending}
          className="h-11 px-0 text-destructive decoration-destructive/40 hover:text-destructive hover:decoration-destructive"
        >
          {guestMode ? "Reset all data" : "Delete all my data"}
        </Button>
        <p className="mt-1 text-sm text-muted-foreground">
          {guestMode
            ? "Erases every check-in, task, journal entry and focus session on this device. This cannot be undone."
            : "Deletes your check-ins, journal, tasks and focus sessions, then signs you out. This cannot be undone."}
        </p>
      </section>

      <p className="mt-10 pb-4 text-sm text-muted-foreground">
        Signed in as {user?.email || "guest"}
      </p>
    </div>
  )
}
