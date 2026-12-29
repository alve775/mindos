import { authMessage } from "@/lib/auth-messages"

/** Notices are read out politely; failures interrupt and are styled as errors. */
export function AuthMessage({ code }: { code: string | string[] | undefined }) {
  const message = authMessage(code)
  if (!message) return null
  return message.tone === "notice" ? (
    <p role="status" className="mt-6 text-sm text-foreground">{message.text}</p>
  ) : (
    <p role="alert" className="mt-6 text-sm text-destructive dark:text-[color-mix(in_srgb,var(--destructive)_70%,white)]">
      {message.text}
    </p>
  )
}
