
import { createClient } from "@/utils/supabase/server"
import { SettingsView } from "@/components/settings/settings-view"

export default async function SettingsPage() {
    const authDisabled =
      process.env.AUTH_DISABLED === "true" ||
      process.env.NEXT_PUBLIC_AUTH_DISABLED === "true"
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user && !authDisabled) return <div>Please login</div>
    return <SettingsView user={user || { email: "guest" }} />
}
