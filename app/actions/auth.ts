
"use server"

import { createClient } from "@/utils/supabase/server"
import { headers } from "next/headers"
import { redirect } from "next/navigation"

export async function signOut() {
  const supabase = await createClient()
  const { error } = await supabase.auth.signOut()
  if (error) return { error: error.message }
  return redirect("/login")
}

export async function resetPasswordForEmail(formData: FormData) {
  const email = formData.get("email") as string
  const supabase = await createClient()
  const origin = (await headers()).get("origin")

  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${origin}/auth/callback?redirect_to=/reset-password`,
  })

  if (error) {
    return redirect("/forgot-password?message=Could not send reset link")
  }

  return redirect("/forgot-password?message=Check your email for the reset link")
}

export async function updatePassword(formData: FormData) {
  const password = formData.get("password") as string
  const confirmPassword = formData.get("confirmPassword") as string
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  console.log("Update Password Action User:", user?.email)

  if (password !== confirmPassword) {
    return redirect("/reset-password?message=Passwords do not match")
  }

  const { error } = await supabase.auth.updateUser({
    password: password,
  })

  if (error) {
    console.error("Error updating password:", error)
    return redirect("/reset-password?message=Could not update password: " + error.message)
  }

  return redirect("/")
}
