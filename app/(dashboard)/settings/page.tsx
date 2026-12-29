import { SettingsView } from "@/components/settings/settings-view"

export const metadata = {
  title: "Settings — MindOS",
  description: "Manage your profile, export your data, or delete your account.",
}

export default function SettingsPage() {
  return <SettingsView user={{ email: "guest" }} guestMode />
}
