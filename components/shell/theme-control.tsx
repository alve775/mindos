"use client"

import { useSyncExternalStore } from "react"
import { Moon, Sun } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { setThemeChoice, type ThemeChoice } from "@/lib/theme"

// Watches the .dark class, so the control matches what is on screen, including Auto at 17:00
function subscribeDark(onChange: () => void) {
  const observer = new MutationObserver(onChange)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] })
  return () => observer.disconnect()
}
const getDark = () => document.documentElement.classList.contains("dark")
const getServerDark = () => false

export function chooseTheme(choice: ThemeChoice) {
  if (!setThemeChoice(choice)) {
    toast.error("The look has changed, but your browser couldn't save it for next time.")
  }
}

function useThemeSwitch() {
  const dark = useSyncExternalStore(subscribeDark, getDark, getServerDark)
  return {
    label: dark ? "Switch to light" : "Switch to dark",
    Icon: dark ? Sun : Moon,
    toggle: () => chooseTheme(dark ? "light" : "dark"),
  }
}

// For the demo bar on phones; wider screens have the sidebar button instead
export function ThemeButton() {
  const { label, Icon, toggle } = useThemeSwitch()
  return (
    <Button type="button" variant="ghost" size="icon" className="size-9 lg:hidden" aria-label={label} title={label} onClick={toggle}>
      <Icon className="size-4" aria-hidden="true" />
    </Button>
  )
}

// The sidebar version: styled by the nav, with the same hover label as the other icons
export function ThemeRailButton({ className, labelClassName }: { className: string; labelClassName: string }) {
  const { label, Icon, toggle } = useThemeSwitch()
  return (
    <button type="button" aria-label={label} onClick={toggle} className={className}>
      <Icon className="size-5" strokeWidth={1.7} aria-hidden="true" />
      <span className={labelClassName}>{label}</span>
    </button>
  )
}
