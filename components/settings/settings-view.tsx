"use client"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { downloadUserData, deleteAccount } from "@/app/actions/settings"
import { toast } from "sonner"

export function SettingsView({ user }: { user: any }) {
  
  async function handleExport() {
      const result = await downloadUserData()
      if (result.error) {
          toast.error(result.error)
          return
      }

      if (result.data) {
          // Trigger download
          const blob = new Blob([JSON.stringify(result.data, null, 2)], { type: "application/json" })
          const url = URL.createObjectURL(blob)
          const a = document.createElement("a")
          a.href = url
          a.download = `mindos-export-${new Date().toISOString()}.json`
          document.body.appendChild(a)
          a.click()
          document.body.removeChild(a)
          toast.success("Export downloaded")
      }
  }

  async function handleDelete() {
      if (confirm("DANGER: This will permanently delete all your tracking data. Your account will still exist in Supabase Auth (requires admin to delete), but you will be signed out and your data gone. Are you sure?")) {
          const result = await deleteAccount()
          if (result.success) {
              window.location.href = "/login" // Force redirect
          } else {
              toast.error(result.error)
          }
      }
  }

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
        <h1 className="text-3xl font-bold">Settings</h1>
        
        <div className="space-y-1">
            <h3 className="font-medium">Account</h3>
            <p className="text-sm text-muted-foreground">{user?.email}</p>
        </div>

        <Card>
            <CardHeader>
                <CardTitle>Data Export</CardTitle>
                <CardDescription>Download all your personal data in JSON format.</CardDescription>
            </CardHeader>
            <CardContent>
                <Button onClick={handleExport} variant="outline">Download My Data</Button>
            </CardContent>
        </Card>

        <Card className="border-destructive">
            <CardHeader>
                <CardTitle className="text-destructive">Danger Zone</CardTitle>
                <CardDescription>Permanently delete your data.</CardDescription>
            </CardHeader>
            <CardContent>
                <Button onClick={handleDelete} variant="destructive">Delete All Data & Sign Out</Button>
            </CardContent>
        </Card>
    </div>
  )
}
