"use client"

import { useSyncExternalStore } from "react"
import { Toaster as Sonner } from "sonner"

type ToasterProps = React.ComponentProps<typeof Sonner>

// Watches the .dark class that the time-of-day phase script puts on <html>
function subscribeDark(onChange: () => void) {
  const observer = new MutationObserver(onChange)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] })
  return () => observer.disconnect()
}
const getDark = () => document.documentElement.classList.contains("dark")
const getServerDark = () => false

// Follows the app's own theme (not the OS) and takes its colors from the design tokens,
// so toasts are paper-colored in light mode and charcoal in dark mode, with no shadow.
const Toaster = ({ ...props }: ToasterProps) => {
  const dark = useSyncExternalStore(subscribeDark, getDark, getServerDark)

  return (
    <Sonner
      theme={dark ? "dark" : "light"}
      className="toaster group"
      // CSS adds the safe-area inset to this offset below the desktop breakpoint.
      mobileOffset={{ bottom: 84 }}
      toastOptions={{
        classNames: {
          toast: "!shadow-none",
          description: "!text-muted-foreground",
          actionButton: "!bg-primary !text-primary-foreground",
          cancelButton: "!bg-muted !text-muted-foreground",
        },
      }}
      style={
        {
          "--normal-bg": "var(--panel-raised)",
          "--normal-text": "var(--card-foreground)",
          "--normal-border": "var(--edge)",
          "--border-radius": "var(--radius)",
        } as React.CSSProperties
      }
      {...props}
    />
  )
}

export { Toaster }
