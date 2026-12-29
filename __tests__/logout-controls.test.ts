import type { ReactElement, ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

// Drive the actual two client callbacks without a DOM dependency. Native menu
// highlight, browser navigation and focus return remain browser verification.
const host = vi.hoisted(() => ({ cursor: 0, slots: [] as unknown[] }))
const mocks = vi.hoisted(() => ({ signOut: vi.fn(), error: vi.fn(), push: vi.fn() }))
vi.mock("@/components/guest-mode-provider", () => ({ useGuestMode: () => false }))
vi.mock("react", async importOriginal => ({
  ...await importOriginal<typeof import("react")>(),
  useState: (initial: unknown) => {
    const i = host.cursor++
    if (!(i in host.slots)) host.slots[i] = initial
    return [host.slots[i], (next: unknown) => { host.slots[i] = next }]
  },
  useRef: (initial: unknown) => {
    const i = host.cursor++
    return host.slots[i] ??= { current: initial }
  },
  useSyncExternalStore: (_subscribe: unknown, snapshot: () => unknown) => snapshot(),
  useTransition: () => [false, vi.fn()],
}))
vi.mock("next/navigation", async importOriginal => ({
  ...await importOriginal<typeof import("next/navigation")>(),
  useRouter: () => ({ push: mocks.push }),
  usePathname: () => "/settings",
}))
vi.mock("@/app/actions/auth", () => ({ signOut: mocks.signOut }))
vi.mock("@/lib/dataStore", () => ({
  subscribe: vi.fn(),
  getSettings: () => ({ profileName: "guest" }),
  updateSettings: vi.fn(),
  getGuestViewMode: () => "personal",
  enterDemoMode: vi.fn(),
  exitDemoMode: vi.fn(),
}))
vi.mock("sonner", () => ({ toast: { error: mocks.error } }))

import { redirect } from "next/navigation"
import { Nav } from "@/components/shell/nav"
import { SettingsView } from "@/components/settings/settings-view"

type Props = {
  children?: ReactNode
  onClick?: () => Promise<void>
  onSelect?: (event: { preventDefault: () => void }) => Promise<void>
  disabled?: boolean
}
function nodes(node: ReactNode): ReactElement<Props>[] {
  if (Array.isArray(node)) return node.flatMap(nodes)
  if (!node || typeof node !== "object" || !("props" in node)) return []
  const element = node as ReactElement<Props>
  return [element, ...nodes(element.props.children)]
}
function renderControl(kind: "Nav" | "Settings") {
  host.cursor = 0
  const tree = kind === "Nav" ? Nav() : SettingsView({ user: {}, guestMode: false })
  const control = nodes(tree).find(node =>
    kind === "Nav" ? !!node.props.onSelect : !!node.props.onClick && ["Log out", "Logging out…"].includes(String(node.props.children)))!
  return {
    disabled: control.props.disabled,
    click: () => kind === "Nav"
      ? control.props.onSelect!({ preventDefault: vi.fn() })
      : control.props.onClick!(),
  }
}
function redirectSignal() {
  try { redirect("/login") } catch (error) { return error }
  throw new Error("Next redirect did not throw")
}

beforeEach(() => {
  vi.resetAllMocks(); host.cursor = 0; host.slots = []
  vi.stubEnv("NEXT_PUBLIC_AUTH_DISABLED", "false")
})
afterEach(() => vi.unstubAllEnvs())

for (const kind of ["Nav", "Settings"] as const) {
  describe(`${kind} logout control`, () => {
    it("rethrows a successful Next redirect without a failure toast", async () => {
      const signal = redirectSignal()
      mocks.signOut.mockRejectedValue(signal)
      await expect(renderControl(kind).click()).rejects.toBe(signal)
      expect(mocks.error).not.toHaveBeenCalled()
      expect(renderControl(kind).disabled).toBe(false)
    })

    it("reports a returned Supabase failure", async () => {
      mocks.signOut.mockResolvedValue({ error: "Session could not be cleared" })
      await renderControl(kind).click()
      expect(mocks.error).toHaveBeenCalledWith("Could not log out: Session could not be cleared")
      expect(mocks.push).not.toHaveBeenCalled()
    })

    it("reports a rejected connection error and clears pending", async () => {
      mocks.signOut.mockRejectedValue(new Error("Connection unavailable"))
      await renderControl(kind).click()
      expect(mocks.error).toHaveBeenCalledWith("Could not log out. Please try again.")
      expect(renderControl(kind).disabled).toBe(false)
    })

    it("disables pending logout and rejects repeated attempts", async () => {
      let finish!: (value: { error: string }) => void
      mocks.signOut.mockImplementation(() => new Promise(resolve => { finish = resolve }))
      const first = renderControl(kind).click()
      expect(renderControl(kind).disabled).toBe(true)
      await renderControl(kind).click()
      expect(mocks.signOut).toHaveBeenCalledOnce()
      finish({ error: "Try again" })
      await first
      expect(renderControl(kind).disabled).toBe(false)
    })
  })
}
