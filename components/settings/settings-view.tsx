"use client"

import { useRef, useSyncExternalStore, useState, useTransition } from "react"
import type { ReactNode } from "react"
import { unstable_rethrow, useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { toast } from "sonner"
import { exportAll, getSettings, importAll, resetAll, subscribe, updateSettings } from "@/lib/dataStore"
import { signOut } from "@/app/actions/auth"
import { deleteAccount, downloadUserData, updateProfile } from "@/app/actions/settings"
import { tryGuestMutation } from "@/lib/guest-storage-feedback"

type SettingsUser = {
  email?: string | null
  fullName?: string | null
}

const glassField = "h-11 px-4 text-base"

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
    <section aria-labelledby={id} className="panel mt-4 p-6">
      <h2 id={id} className="text-xl">{title}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      <div className="mt-4">{children}</div>
    </section>
  )
}

// Profile name and data management go to Supabase when signed in.
// Pomodoro durations and week start stay as per-device preferences in localStorage.
export function SettingsView({ user, guestMode }: { user: SettingsUser; guestMode: boolean }) {
  const settings = useSyncExternalStore(subscribe, getSettings, getSettings)
  const [localName, setLocalName] = useState(
    guestMode ? settings.profileName || "" : user.fullName || ""
  )
  const [pending, startTransition] = useTransition()
  const router = useRouter()
  const [loggingOut, setLoggingOut] = useState(false)
  const logoutLock = useRef(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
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
      if (!tryGuestMutation(() => updateSettings({ profileName: localName })).success) return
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
      } catch (error) {
        toast.error(error instanceof SyntaxError ? "Invalid JSON file. Your existing data has not been changed." : error instanceof Error ? error.message : "Could not import this file")
      }
    }
    reader.readAsText(file)
  }

  function handleReset() {
    if (guestMode) {
      if (confirm("Reset all MindOS data? This cannot be undone.")) {
        if (!tryGuestMutation(resetAll).success) return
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

  async function handleLogout() {
    if (logoutLock.current) return
    logoutLock.current = true
    setLoggingOut(true)
    try {
      if (guestMode) {
        if (!tryGuestMutation(() => updateSettings({ profileName: "guest" })).success) return
        router.push("/")
      } else {
        const result = await signOut()
        if (result?.error) toast.error(`Could not log out: ${result.error}`)
      }
    } catch (error) {
      unstable_rethrow(error)
      toast.error("Could not log out. Please try again.")
    } finally {
      logoutLock.current = false
      setLoggingOut(false)
    }
  }

  return (
    <div className="animate-fade-in-up">
      <header>
        <h1 className="text-[34px] sm:text-[44px]">Settings</h1>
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
              className={glassField}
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
        <p className="text-sm text-muted-foreground">
          The look follows the time of day: light in the morning and afternoon, dusk in the evening, dark at night.
        </p>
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
            onChange={e => tryGuestMutation(() => updateSettings({ pomodoro: { ...pomodoro, focus: Number(e.target.value) } }))}
            className={`${glassField} w-24 tabular-nums`}
          />
        </Row>
        <Row htmlFor="settings-short-min" label="Short break (min)">
          <Input
            id="settings-short-min"
            type="number"
            min="1"
            value={settings.pomodoro?.short ?? 5}
            onChange={e => tryGuestMutation(() => updateSettings({ pomodoro: { ...pomodoro, short: Number(e.target.value) } }))}
            className={`${glassField} w-24 tabular-nums`}
          />
        </Row>
        <Row htmlFor="settings-long-min" label="Long break (min)">
          <Input
            id="settings-long-min"
            type="number"
            min="1"
            value={settings.pomodoro?.long ?? 15}
            onChange={e => tryGuestMutation(() => updateSettings({ pomodoro: { ...pomodoro, long: Number(e.target.value) } }))}
            className={`${glassField} w-24 tabular-nums`}
          />
        </Row>
        <Row htmlFor="settings-week-start" label="Week starts on">
          <Select
            value={settings.weekStart || "monday"}
            onValueChange={v => tryGuestMutation(() => updateSettings({ weekStart: v as "sunday" | "monday" }))}
          >
            <SelectTrigger id="settings-week-start" className={glassField}>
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
      <section aria-labelledby="settings-delete" className="panel mt-4 p-6">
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

      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 pb-4">
        <p className="min-w-0 break-all text-sm text-muted-foreground">Signed in as {user?.email || "guest"}</p>
        <Button variant="outline" onClick={handleLogout} disabled={loggingOut} className="h-11">
          {loggingOut ? "Logging out…" : "Log out"}
        </Button>
      </div>
    </div>
  )
}
