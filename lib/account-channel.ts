// Cross-tab coordination for the account journal. Only random tab ids and presence markers are
// stored; the original account channel carries nothing but an actual sign-out, so older tabs that
// treat any message there as a sign-out are never triggered by coordination.

const CHANNEL_NAME = "mindos:account"
const SIGNED_OUT_URL = "/login?message=signed-out"
const DIRTY_KEY_PREFIX = "mindos:account-dirty:"
const DIRTY_FLAG = "1"
const SIGN_OUT_KEY = "mindos:account-signed-out"
const STORAGE_PROBE_KEY = "mindos:account-probe"

let channel: BroadcastChannel | null = null
let opened = false
let signedOutElsewhere = false
let redirecting = false
let tabId: string | null = null

function currentTabId() {
  if (!tabId) {
    tabId = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
  }
  return tabId
}

function dirtyKeyFor(tab: string) {
  return `${DIRTY_KEY_PREFIX}${tab}`
}

function dirtyKeys(storage: Storage): string[] {
  const keys: string[] = []
  for (let i = 0; i < storage.length; i += 1) {
    const key = storage.key(i)
    if (key?.startsWith(DIRTY_KEY_PREFIX)) keys.push(key)
  }
  return keys
}

function clearAllDirtyMarkers() {
  if (typeof window === "undefined") return
  try {
    const storage = window.localStorage
    for (const key of dirtyKeys(storage)) storage.removeItem(key)
  } catch {
    // Blocked storage has no markers to clear.
  }
}

function redirectToSignedOut() {
  signedOutElsewhere = true
  clearAllDirtyMarkers()
  if (redirecting || typeof window === "undefined") return
  try {
    if (window.location.pathname.startsWith("/app")) {
      redirecting = true
      window.location.replace(SIGNED_OUT_URL)
    }
  } catch {
    redirecting = false
  }
}

function parseSignedOut(data: unknown): boolean {
  if (data === "signed-out") return true
  return Boolean(data && typeof data === "object" && (data as Record<string, unknown>).type === "signed-out")
}

function handleStorage(event: StorageEvent) {
  if (event.key === SIGN_OUT_KEY && event.newValue !== null) redirectToSignedOut()
}

function openChannel(): BroadcastChannel | null {
  if (typeof window === "undefined" || opened) return channel
  opened = true
  if (typeof window.addEventListener === "function") window.addEventListener("storage", handleStorage)
  const scope = window as Window & { BroadcastChannel?: typeof BroadcastChannel }
  const Channel = typeof scope.BroadcastChannel === "function" ? scope.BroadcastChannel : undefined
  if (!Channel) return null
  try {
    const openedChannel = new Channel(CHANNEL_NAME)
    openedChannel.addEventListener("message", event => {
      if (parseSignedOut(event.data)) redirectToSignedOut()
    })
    channel = openedChannel
  } catch {
    channel = null
  }
  return channel
}

function postAccountMessage(message: { type: "signed-out" }): boolean {
  const active = openChannel()
  if (!active) return false
  try {
    active.postMessage(message)
    return true
  } catch {
    return false
  }
}

export function hasSignedOutElsewhere(): boolean {
  openChannel()
  return signedOutElsewhere
}

export function announceSignedOut() {
  clearAllDirtyMarkers()
  postAccountMessage({ type: "signed-out" })
  try {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(SIGN_OUT_KEY, `${Date.now()}-${Math.random().toString(36).slice(2)}`)
    }
  } catch {
    // No storage fallback; the live channel and this tab's redirect still run.
  }
}

/** Marks this tab dirty while it has unsaved journal text and clears it when clean or closed. */
export function publishTabUnsaved(dirty: boolean): () => void {
  if (typeof window === "undefined") return () => {}
  openChannel()
  const key = dirtyKeyFor(currentTabId())
  const clear = () => {
    try {
      window.localStorage.removeItem(key)
    } catch {
      // Storage may be blocked.
    }
  }
  if (!dirty) {
    clear()
    return () => {}
  }
  try {
    window.localStorage.setItem(key, DIRTY_FLAG)
  } catch {
    // Storage may be blocked; other tabs then fall back to a conservative warning if needed.
  }
  const onHide = () => clear()
  if (typeof window.addEventListener === "function") window.addEventListener("pagehide", onHide)
  return () => {
    if (typeof window.removeEventListener === "function") window.removeEventListener("pagehide", onHide)
    clear()
  }
}

/**
 * True when another tab has a dirty marker. If storage cannot be used, the caller warns
 * conservatively rather than risking a silent discard.
 */
export function otherTabsHaveUnsaved(): boolean {
  if (typeof window === "undefined") return false
  openChannel()
  let storage: Storage
  try {
    storage = window.localStorage
  } catch {
    return true
  }
  try {
    try {
      storage.setItem(STORAGE_PROBE_KEY, DIRTY_FLAG)
      storage.removeItem(STORAGE_PROBE_KEY)
    } catch {
      return true
    }
    const ownKey = dirtyKeyFor(currentTabId())
    return dirtyKeys(storage).some(key => key !== ownKey)
  } catch {
    return true
  }
}
