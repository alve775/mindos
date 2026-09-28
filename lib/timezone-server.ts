import { cookies } from "next/headers"
import { TZ_COOKIE, isValidTimeZone, localDateString } from "@/lib/timezone"

// The user's timezone from the cookie, falling back to UTC before the browser has reported it
export async function getUserTimeZone(): Promise<string> {
  const tz = (await cookies()).get(TZ_COOKIE)?.value
  return isValidTimeZone(tz) ? tz : "UTC"
}

// Today's date ("YYYY-MM-DD") in the user's timezone
export async function getUserToday(): Promise<string> {
  return localDateString(await getUserTimeZone())
}
