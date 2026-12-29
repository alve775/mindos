import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import fs from "node:fs"
import net from "node:net"
import os from "node:os"
import path from "node:path"
import { createRequire } from "node:module"
import { fileURLToPath } from "node:url"
import { createMockNeonServer, QA_USER, QA_USER_B } from "./mock-neon-server.mjs"

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = path.resolve(__dirname, "..", "..")
const PRELOAD_PATH = path.join(__dirname, "neon-http-preload.cjs")
const require = createRequire(import.meta.url)

function loadPlaywright() {
  const candidates = [
    path.join(REPO_ROOT, "output", "qa", "node_modules", "playwright"),
    path.join(REPO_ROOT, "node_modules", "playwright"),
    "playwright",
  ]
  for (const candidate of candidates) {
    try {
      return require(candidate)
    } catch {
      // try next candidate
    }
  }
  throw new Error(
    "Playwright is not installed. Run: npm install --prefix output/qa --offline --no-save playwright@1.66.0-alpha-2026-12-10",
  )
}

function findChromiumExecutable(playwright) {
  const defaultPath = playwright.chromium.executablePath()
  if (defaultPath && fs.existsSync(defaultPath)) return defaultPath

  const cacheRoots = [
    process.env.PLAYWRIGHT_BROWSERS_PATH,
    path.join(os.homedir(), "Library", "Caches", "ms-playwright"),
    path.join(os.homedir(), ".cache", "ms-playwright"),
  ].filter(Boolean)

  for (const root of cacheRoots) {
    if (!fs.existsSync(root)) continue
    const dirs = fs.readdirSync(root).filter(d => d.startsWith("chromium-")).sort().reverse()
    for (const dir of dirs) {
      const macApp = path.join(
        root,
        dir,
        "chrome-mac-arm64",
        "Google Chrome for Testing.app",
        "Contents",
        "MacOS",
        "Google Chrome for Testing",
      )
      if (fs.existsSync(macApp)) return macApp
      const macIntelApp = path.join(
        root,
        dir,
        "chrome-mac",
        "Chromium.app",
        "Contents",
        "MacOS",
        "Chromium",
      )
      if (fs.existsSync(macIntelApp)) return macIntelApp
      const linuxBin = path.join(root, dir, "chrome-linux", "chrome")
      if (fs.existsSync(linuxBin)) return linuxBin
    }
  }
  return undefined
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer()
    srv.unref()
    srv.on("error", reject)
    srv.listen(0, "127.0.0.1", () => {
      const { port } = srv.address()
      srv.close(() => resolve(port))
    })
  })
}

async function waitForHttpReady(url, timeoutMs = 20_000) {
  const deadline = Date.now() + timeoutMs
  let lastErr = null
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url, { redirect: "manual" })
      if (res.status >= 200 && res.status < 500) return
    } catch (err) {
      lastErr = err
    }
    await new Promise(r => setTimeout(r, 200))
  }
  throw new Error(`Timed out waiting for Next server at ${url}: ${lastErr?.message || "no response"}`)
}

function startNextServer({ port, mockOrigin }) {
  const buildIdPath = path.join(REPO_ROOT, ".next", "BUILD_ID")
  if (!fs.existsSync(buildIdPath)) {
    throw new Error(`Production build missing (${buildIdPath}). This QA harness requires an existing .next build and never builds.`)
  }

  const nextBin = path.join(REPO_ROOT, "node_modules", "next", "dist", "bin", "next")
  const appOrigin = `http://localhost:${port}`
  const existingNodeOptions = process.env.NODE_OPTIONS ? `${process.env.NODE_OPTIONS} ` : ""

  const env = {
    ...process.env,
    NODE_ENV: "production",
    PORT: String(port),
    HOSTNAME: "127.0.0.1",
    APP_URL: appOrigin,
    NEON_AUTH_BASE_URL: "https://qa-neon-auth.local",
    NEON_AUTH_COOKIE_SECRET: "synthetic-qa-cookie-secret-at-least-32-chars-0123456789",
    DATABASE_URL: "postgresql://mindos_app:synthetic-qa-pass@db.qa-neon-db.local/neondb?sslmode=require",
    PHASE2_QA_MOCK_ORIGIN: mockOrigin,
    NODE_OPTIONS: `${existingNodeOptions}--require ${JSON.stringify(PRELOAD_PATH)}`,
  }

  const logs = []
  const child = spawn(process.execPath, [nextBin, "start", "-H", "127.0.0.1", "-p", String(port)], {
    cwd: REPO_ROOT,
    env,
    stdio: ["ignore", "pipe", "pipe"],
  })
  child.stdout.on("data", chunk => logs.push(chunk.toString("utf8")))
  child.stderr.on("data", chunk => logs.push(chunk.toString("utf8")))

  async function stop() {
    if (child.exitCode !== null || child.killed) return
    child.kill("SIGTERM")
    await new Promise(resolve => {
      const timer = setTimeout(() => {
        if (child.exitCode === null) child.kill("SIGKILL")
        resolve()
      }, 4000)
      child.once("exit", () => {
        clearTimeout(timer)
        resolve()
      })
    })
  }

  return { child, appOrigin, logs, stop }
}

async function signInCloud(page, appOrigin, user = QA_USER) {
  await page.goto(`${appOrigin}/login`, { waitUntil: "networkidle" })
  await page.fill("#email", user.email)
  await page.fill("#password", user.password)
  await Promise.all([
    page.waitForURL(`${appOrigin}/app/journal`, { timeout: 15_000 }),
    page.click('button[type="submit"]'),
  ])
  await page.waitForSelector("#journal-body", { state: "visible", timeout: 15_000 })
}

async function assertNoPrivateTextInStorage(page, privateMarkers, label) {
  const dump = await page.evaluate(() => {
    const read = storage => {
      const items = {}
      for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i)
        if (key !== null) items[key] = storage.getItem(key)
      }
      return items
    }
    return {
      localStorage: read(window.localStorage),
      sessionStorage: read(window.sessionStorage),
    }
  })
  const serialized = JSON.stringify(dump)
  for (const marker of privateMarkers) {
    assert.equal(
      serialized.includes(marker),
      false,
      `[${label}] Private marker "${marker}" leaked into browser storage: ${serialized}`,
    )
  }
}

async function waitForSaveIdle(page, timeout = 10_000) {
  const saveBtn = page.getByRole("button", { name: /^Save$/ })
  await saveBtn.waitFor({ state: "visible", timeout })
  await page.waitForFunction(() => {
    const section = document.querySelector('section[aria-labelledby="journal-editor-heading"]')
    if (!section || section.getAttribute("aria-busy") === "true") return false
    const save = Array.from(section.querySelectorAll("button")).find(
      btn => (btn.textContent || "").trim() === "Save",
    )
    return Boolean(save && !save.disabled && save.getAttribute("aria-disabled") !== "true")
  }, undefined, { timeout })
}

async function waitForCondition(predicate, label, timeoutMs = 10_000, intervalMs = 50) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (predicate()) return
    await new Promise(r => setTimeout(r, intervalMs))
  }
  throw new Error(`Timed out after ${timeoutMs}ms waiting for condition: ${label}`)
}

async function waitForFeedbackText(page, timeoutMs = 4_000) {
  const deadline = Date.now() + timeoutMs
  let lastText = ""
  while (Date.now() < deadline) {
    lastText = await page.evaluate(() => {
      const nodes = Array.from(document.querySelectorAll('[role="alert"], [data-sonner-toast], [role="status"]'))
      const parts = []
      for (const el of nodes) {
        if (el.id === "__next-route-announcer__") continue
        if (el.closest("#__next-route-announcer__")) continue
        const style = window.getComputedStyle(el)
        if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) continue
        const text = (el.innerText || el.textContent || "").trim()
        if (text) parts.push(text)
      }
      return [...new Set(parts)].join("\n")
    })
    if (lastText) return lastText
    await page.waitForTimeout(100)
  }
  return lastText
}

const UNKNOWN_OUTCOME_RE = /couldn't confirm|could not confirm|unable to confirm|didn't hear back|did not hear back|no response|taking longer|taking too long|timed out|still waiting|still finish|may still|might still|may have|might have|don't know|do not know|not sure|uncertain|unknown|whether .*(saved|deleted|went through|succeeded|finished|completed)|check your entries|check whether|reload/i
const DEFINITIVE_FAILURE_RE = /\b(failed|could not save|couldn't save|could not delete|couldn't delete|wasn't saved|was not saved|not saved|wasn't deleted|was not deleted|not deleted|nothing was saved|nothing was deleted)\b/i

function assertUnknownOutcomeMessage(feedbackText, label) {
  assert.ok(
    feedbackText.length > 0,
    `[${label}] Expected visible unknown-outcome message after 15s unlock, but found no alert/toast/status text`,
  )
  assert.equal(
    DEFINITIVE_FAILURE_RE.test(feedbackText),
    false,
    `[${label}] Expected unknown-outcome message rather than definitive failure, got: ${JSON.stringify(feedbackText)}`,
  )
  assert.equal(
    UNKNOWN_OUTCOME_RE.test(feedbackText),
    true,
    `[${label}] Visible message did not convey an unknown outcome: ${JSON.stringify(feedbackText)}`,
  )
}

async function installTargetedStuckTimerShim(context) {
  await context.addInitScript(() => {
    const origSetTimeout = window.setTimeout.bind(window)
    const origClearTimeout = window.clearTimeout.bind(window)
    const pending = new Map()
    let nextKey = 1
    let armed = false

    window.__qaStuckTimers = {
      arm: () => {
        armed = true
      },
      disarm: () => {
        armed = false
      },
      count: () => pending.size,
      fireAll: () => {
        armed = false
        const entries = [...pending.entries()]
        pending.clear()
        for (const [, entry] of entries) {
          if (entry.realId !== undefined) origClearTimeout(entry.realId)
          origSetTimeout(entry.run, 0)
        }
        return entries.length
      },
    }

    window.setTimeout = function (callback, delay, ...args) {
      const numericDelay = Number(delay)
      if (
        armed &&
        typeof callback === "function" &&
        Number.isFinite(numericDelay) &&
        numericDelay >= 14_500 &&
        numericDelay <= 15_500
      ) {
        const key = `t-${nextKey++}`
        const run = () => {
          pending.delete(key)
          callback(...args)
        }
        const realId = origSetTimeout(run, numericDelay)
        pending.set(key, { realId, run })
        return realId
      }
      return origSetTimeout(callback, delay, ...args)
    }

    window.clearTimeout = function (id) {
      for (const [key, entry] of pending.entries()) {
        if (entry.realId === id) {
          pending.delete(key)
          break
        }
      }
      return origClearTimeout(id)
    }

    if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") {
      const origAbortTimeout = AbortSignal.timeout.bind(AbortSignal)
      AbortSignal.timeout = function (ms) {
        const numericDelay = Number(ms)
        if (armed && Number.isFinite(numericDelay) && numericDelay >= 14_500 && numericDelay <= 15_500) {
          const controller = new AbortController()
          const key = `a-${nextKey++}`
          const run = () => {
            pending.delete(key)
            controller.abort(new DOMException("The operation timed out.", "TimeoutError"))
          }
          const realId = origSetTimeout(run, numericDelay)
          pending.set(key, { realId, run })
          return controller.signal
        }
        return origAbortTimeout(ms)
      }
    }
  })
}

async function clickWithConfirm(page, locator, action) {
  let nativeDialogMessage = null
  const onDialog = async dialog => {
    nativeDialogMessage = dialog.message()
    if (action === "accept") {
      await dialog.accept()
    } else {
      await dialog.dismiss()
    }
  }
  page.on("dialog", onDialog)
  try {
    await locator.click()
    await page.waitForTimeout(150)
  } finally {
    page.off("dialog", onDialog)
  }

  let inPageDialogMessage = null
  if (nativeDialogMessage === null) {
    const dialogLoc = page.locator('[role="alertdialog"], [role="dialog"]').first()
    if (await dialogLoc.isVisible().catch(() => false)) {
      inPageDialogMessage = (await dialogLoc.innerText().catch(() => "")).trim()
      if (action === "accept") {
        const confirmBtn = dialogLoc
          .getByRole("button", { name: /discard|continue|confirm|switch|leave|yes|ok/i })
          .first()
        if (await confirmBtn.isVisible().catch(() => false)) {
          await confirmBtn.click()
          await page.waitForTimeout(150)
        }
      } else {
        const cancelBtn = dialogLoc
          .getByRole("button", { name: /cancel|stay|keep|back|close/i })
          .first()
        if (await cancelBtn.isVisible().catch(() => false)) {
          await cancelBtn.click()
          await page.waitForTimeout(150)
        }
      }
    }
  }

  return {
    prompted: nativeDialogMessage !== null || inPageDialogMessage !== null,
    kind: nativeDialogMessage !== null ? "native" : inPageDialogMessage !== null ? "in-page" : "none",
    message: nativeDialogMessage ?? inPageDialogMessage ?? "",
  }
}

async function verifyUnsavedSwitchConfirmation({
  page,
  entryATitle,
  entryBTitle,
  label,
  privateMarkers = [],
}) {
  const entriesPanel = page.locator('section[aria-labelledby="journal-entries-heading"]')
  const newEntryBtn = page.getByRole("button", { name: "New entry" })
  const entryABtn = entriesPanel.getByRole("button", { name: new RegExp(entryATitle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) }).first()
  const entryBBtn = entriesPanel.getByRole("button", { name: new RegExp(entryBTitle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) }).first()

  await entryABtn.waitFor({ state: "visible", timeout: 10_000 })
  await entryBBtn.waitFor({ state: "visible", timeout: 10_000 })

  // 1) Clean switches must NOT prompt
  const cleanNewPrompt = await clickWithConfirm(page, newEntryBtn, "expect-none")
  assert.equal(cleanNewPrompt.prompted, false, `[${label}] Clean 'New entry' click must not prompt`)

  const cleanOpenAPrompt = await clickWithConfirm(page, entryABtn, "expect-none")
  assert.equal(cleanOpenAPrompt.prompted, false, `[${label}] Clean switch to existing entry A must not prompt`)
  assert.equal(await page.inputValue("#journal-title"), entryATitle, `[${label}] Expected entry A title after clean open`)
  assert.equal(await entryABtn.getAttribute("aria-current"), "true", `[${label}] Expected entry A selected after clean open`)
  const entryABody = await page.inputValue("#journal-body")
  assert.ok(entryABody.trim().length > 0, `[${label}] Expected non-empty body for entry A`)

  const cleanOpenBPrompt = await clickWithConfirm(page, entryBBtn, "expect-none")
  assert.equal(cleanOpenBPrompt.prompted, false, `[${label}] Clean switch from entry A to entry B must not prompt`)
  assert.equal(await page.inputValue("#journal-title"), entryBTitle, `[${label}] Expected entry B title after clean open`)
  assert.equal(await entryBBtn.getAttribute("aria-current"), "true", `[${label}] Expected entry B selected after clean open`)
  const entryBBody = await page.inputValue("#journal-body")
  assert.ok(entryBBody.trim().length > 0, `[${label}] Expected non-empty body for entry B`)

  const cleanBackToNewPrompt = await clickWithConfirm(page, newEntryBtn, "expect-none")
  assert.equal(cleanBackToNewPrompt.prompted, false, `[${label}] Clean switch from entry B to 'New entry' must not prompt`)
  assert.equal(await page.inputValue("#journal-title"), "", `[${label}] Expected blank title after clean 'New entry'`)
  assert.equal(await page.inputValue("#journal-body"), "", `[${label}] Expected blank body after clean 'New entry'`)
  assert.equal((await page.locator("#journal-editor-heading").textContent())?.trim(), "New entry")

  // 2) Dirty NEW draft -> 'New entry': cancel retains; confirm discards
  const dirtyNewTitle1 = `Synthetic Dirty New 1 (${label})`
  const dirtyNewBody1 = `Synthetic unsaved new draft QA-UNSAVED-${label}-1`
  await page.fill("#journal-title", dirtyNewTitle1)
  await page.fill("#journal-body", dirtyNewBody1)

  const dirtyNewCancel = await clickWithConfirm(page, newEntryBtn, "cancel")
  assert.equal(dirtyNewCancel.prompted, true, `[${label}] Expected confirmation prompt before discarding dirty new draft via 'New entry'`)
  assert.equal(await page.inputValue("#journal-title"), dirtyNewTitle1, `[${label}] Cancelling 'New entry' must retain dirty title`)
  assert.equal(await page.inputValue("#journal-body"), dirtyNewBody1, `[${label}] Cancelling 'New entry' must retain dirty body`)
  assert.equal((await page.locator("#journal-editor-heading").textContent())?.trim(), "New entry")

  const dirtyNewConfirm = await clickWithConfirm(page, newEntryBtn, "accept")
  assert.equal(dirtyNewConfirm.prompted, true, `[${label}] Expected confirmation prompt on retry of dirty 'New entry'`)
  assert.equal(await page.inputValue("#journal-title"), "", `[${label}] Confirming 'New entry' must discard dirty title`)
  assert.equal(await page.inputValue("#journal-body"), "", `[${label}] Confirming 'New entry' must discard dirty body`)

  // 3) Dirty NEW draft -> opening existing entry A: cancel retains; confirm discards and loads A
  const dirtyNewTitle2 = `Synthetic Dirty New 2 (${label})`
  const dirtyNewBody2 = `Synthetic unsaved new draft QA-UNSAVED-${label}-2`
  await page.fill("#journal-title", dirtyNewTitle2)
  await page.fill("#journal-body", dirtyNewBody2)

  const dirtyNewToACancel = await clickWithConfirm(page, entryABtn, "cancel")
  assert.equal(dirtyNewToACancel.prompted, true, `[${label}] Expected confirmation prompt before opening entry A over dirty new draft`)
  assert.equal(await page.inputValue("#journal-title"), dirtyNewTitle2, `[${label}] Cancelling open entry A must retain dirty new title`)
  assert.equal(await page.inputValue("#journal-body"), dirtyNewBody2, `[${label}] Cancelling open entry A must retain dirty new body`)
  assert.equal((await page.locator("#journal-editor-heading").textContent())?.trim(), "New entry")
  assert.notEqual(await entryABtn.getAttribute("aria-current"), "true", `[${label}] Cancelling open entry A must not select entry A`)

  const dirtyNewToAConfirm = await clickWithConfirm(page, entryABtn, "accept")
  assert.equal(dirtyNewToAConfirm.prompted, true, `[${label}] Expected confirmation prompt on retry opening entry A`)
  assert.equal(await page.inputValue("#journal-title"), entryATitle, `[${label}] Confirming open entry A must load entry A title`)
  assert.equal(await page.inputValue("#journal-body"), entryABody, `[${label}] Confirming open entry A must load entry A body`)
  assert.equal((await page.locator("#journal-editor-heading").textContent())?.trim(), "Editing entry")
  assert.equal(await entryABtn.getAttribute("aria-current"), "true", `[${label}] Confirming open entry A must select entry A`)

  // 4) Dirty EXISTING entry A -> opening existing entry B: cancel retains dirty text AND selection; confirm discards and loads B
  const dirtyEditABody = `${entryABody} + synthetic dirty edit QA-UNSAVED-${label}-3`
  await page.fill("#journal-body", dirtyEditABody)

  const dirtyAToBCancel = await clickWithConfirm(page, entryBBtn, "cancel")
  assert.equal(dirtyAToBCancel.prompted, true, `[${label}] Expected confirmation prompt before opening entry B over dirty entry A`)
  assert.equal(await page.inputValue("#journal-title"), entryATitle, `[${label}] Cancelling switch to entry B must keep entry A title`)
  assert.equal(await page.inputValue("#journal-body"), dirtyEditABody, `[${label}] Cancelling switch to entry B must retain dirty edit to entry A`)
  assert.equal((await page.locator("#journal-editor-heading").textContent())?.trim(), "Editing entry")
  assert.equal(await entryABtn.getAttribute("aria-current"), "true", `[${label}] Cancelling switch to entry B must retain entry A selection`)
  assert.notEqual(await entryBBtn.getAttribute("aria-current"), "true", `[${label}] Cancelling switch to entry B must not select entry B`)

  const dirtyAToBConfirm = await clickWithConfirm(page, entryBBtn, "accept")
  assert.equal(dirtyAToBConfirm.prompted, true, `[${label}] Expected confirmation prompt on retry switching from dirty entry A to entry B`)
  assert.equal(await page.inputValue("#journal-title"), entryBTitle, `[${label}] Confirming switch to entry B must load entry B title`)
  assert.equal(await page.inputValue("#journal-body"), entryBBody, `[${label}] Confirming switch to entry B must load entry B body`)
  assert.equal(await entryBBtn.getAttribute("aria-current"), "true", `[${label}] Confirming switch to entry B must select entry B`)
  assert.notEqual(await entryABtn.getAttribute("aria-current"), "true", `[${label}] Confirming switch to entry B must deselect entry A`)

  // 5) Dirty EXISTING entry B -> 'New entry': cancel retains dirty text AND selection; confirm discards and clears editor
  const dirtyEditBBody = `${entryBBody} + synthetic dirty edit QA-UNSAVED-${label}-4`
  await page.fill("#journal-body", dirtyEditBBody)

  const dirtyBToNewCancel = await clickWithConfirm(page, newEntryBtn, "cancel")
  assert.equal(dirtyBToNewCancel.prompted, true, `[${label}] Expected confirmation prompt before 'New entry' over dirty entry B`)
  assert.equal(await page.inputValue("#journal-title"), entryBTitle, `[${label}] Cancelling 'New entry' must keep entry B title`)
  assert.equal(await page.inputValue("#journal-body"), dirtyEditBBody, `[${label}] Cancelling 'New entry' must retain dirty edit to entry B`)
  assert.equal((await page.locator("#journal-editor-heading").textContent())?.trim(), "Editing entry")
  assert.equal(await entryBBtn.getAttribute("aria-current"), "true", `[${label}] Cancelling 'New entry' must retain entry B selection`)

  const dirtyBToNewConfirm = await clickWithConfirm(page, newEntryBtn, "accept")
  assert.equal(dirtyBToNewConfirm.prompted, true, `[${label}] Expected confirmation prompt on retry of 'New entry' over dirty entry B`)
  assert.equal(await page.inputValue("#journal-title"), "", `[${label}] Confirming 'New entry' must discard dirty entry B title`)
  assert.equal(await page.inputValue("#journal-body"), "", `[${label}] Confirming 'New entry' must discard dirty entry B body`)
  assert.equal((await page.locator("#journal-editor-heading").textContent())?.trim(), "New entry")
  assert.notEqual(await entryBBtn.getAttribute("aria-current"), "true", `[${label}] Confirming 'New entry' must clear entry B selection`)

  if (privateMarkers.length > 0) {
    await assertNoPrivateTextInStorage(
      page,
      [
        ...privateMarkers,
        `QA-UNSAVED-${label}-1`,
        `QA-UNSAVED-${label}-2`,
        `QA-UNSAVED-${label}-3`,
        `QA-UNSAVED-${label}-4`,
      ],
      label,
    )
  }
}

async function waitForGate(gate, label, timeoutMs = 10_000) {
  let timer
  try {
    return await Promise.race([
      gate.entered,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`Timed out after ${timeoutMs}ms waiting for DB gate: ${label}`)), timeoutMs)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

async function runTwoTabDirtyLogout({
  browser,
  mock,
  appOrigin,
  removeBroadcastChannel = false,
  cleanTabClockOffsetMs = 0,
  label,
  title,
  body,
  marker,
}) {
  mock.reset()
  const context = await browser.newContext()
  if (removeBroadcastChannel) {
    await context.addInitScript(() => {
      try {
        delete window.BroadcastChannel
      } catch {
        // fallback if non-configurable
      }
      Object.defineProperty(window, "BroadcastChannel", {
        value: undefined,
        writable: true,
        configurable: true,
      })
    })
  }
  const tab1 = await context.newPage()
  const tab2 = await context.newPage()
  try {
    await signInCloud(tab1, appOrigin)
    await tab2.goto(`${appOrigin}/app/journal`, { waitUntil: "networkidle" })
    await tab2.waitForSelector("#journal-body", { state: "visible", timeout: 15_000 })

    if (removeBroadcastChannel) {
      assert.equal(await tab1.evaluate(() => typeof window.BroadcastChannel), "undefined", `${label}: Tab 1 BroadcastChannel should be removed`)
      assert.equal(await tab2.evaluate(() => typeof window.BroadcastChannel), "undefined", `${label}: Tab 2 BroadcastChannel should be removed`)
    }

    // Make Tab 1 dirty; leave Tab 2 clean
    await tab1.fill("#journal-title", title)
    await tab1.fill("#journal-body", body)

    // Optionally advance Date.now in the clean tab around Log out to simulate a frozen dirty tab
    const applyClockOffset = async () => {
      if (!cleanTabClockOffsetMs) return
      await tab2.evaluate(offset => {
        const orig = Date.now.bind(Date)
        window.__qaOrigDateNow = orig
        Date.now = () => orig() + offset
      }, cleanTabClockOffsetMs)
    }
    const restoreClock = async () => {
      if (!cleanTabClockOffsetMs) return
      await tab2.evaluate(() => {
        if (typeof window.__qaOrigDateNow === "function") {
          Date.now = window.__qaOrigDateNow
          delete window.__qaOrigDateNow
        }
      }).catch(() => {})
    }

    // Step A: Click Log out in Tab 2 and CANCEL any warning
    let nativeDialogMessage = null
    const onCancelDialog = async dialog => {
      nativeDialogMessage = dialog.message()
      await dialog.dismiss()
    }
    tab2.on("dialog", onCancelDialog)
    await applyClockOffset()
    await tab2.getByRole("button", { name: "Log out" }).click()
    await tab2.waitForTimeout(700)
    await restoreClock()
    tab2.off("dialog", onCancelDialog)

    let inPageWarningSeen = false
    if (!nativeDialogMessage) {
      const dialogLoc = tab2.locator('[role="alertdialog"], [role="dialog"]').first()
      if (await dialogLoc.isVisible().catch(() => false)) {
        inPageWarningSeen = true
        const cancelBtn = dialogLoc.getByRole("button", { name: /cancel|stay|keep|back/i }).first()
        if (await cancelBtn.isVisible().catch(() => false)) {
          await cancelBtn.click()
          await tab2.waitForTimeout(400)
        }
      }
    }

    const tab1UrlAfterCancel = tab1.url()
    const tab2UrlAfterCancel = tab2.url()
    const tab1BodyAfterCancel = await tab1.locator("#journal-body").isVisible().catch(() => false)
      ? await tab1.inputValue("#journal-body")
      : null

    await assertNoPrivateTextInStorage(tab1, [marker], `${label}-tab1-before-assert`)
    await assertNoPrivateTextInStorage(tab2, [marker], `${label}-tab2-before-assert`)

    assert.ok(
      nativeDialogMessage !== null || inPageWarningSeen,
      `[${label}] Expected prior warning before logging out when another tab is dirty, but no warning appeared (signOutCalls=${mock.stats.signOutCalls}, tab1Url=${tab1UrlAfterCancel}, tab2Url=${tab2UrlAfterCancel})`,
    )
    assert.equal(mock.stats.signOutCalls, 0, `[${label}] Cancelling logout warning must not call signOut`)
    assert.ok(tab2UrlAfterCancel.endsWith("/app/journal"), `[${label}] Tab 2 left /app/journal after cancel: ${tab2UrlAfterCancel}`)
    assert.ok(tab1UrlAfterCancel.endsWith("/app/journal"), `[${label}] Tab 1 left /app/journal after cancel: ${tab1UrlAfterCancel}`)
    assert.equal(tab1BodyAfterCancel, body, `[${label}] Tab 1 dirty draft was not preserved after cancel`)

    // Step B: Click Log out in Tab 2 again and CONFIRM -> both tabs must be purged
    let confirmDialogSeen = false
    const onConfirmDialog = async dialog => {
      confirmDialogSeen = true
      await dialog.accept()
    }
    tab2.on("dialog", onConfirmDialog)
    await applyClockOffset()
    await tab2.getByRole("button", { name: "Log out" }).click()
    await tab2.waitForTimeout(300)
    await restoreClock()
    tab2.off("dialog", onConfirmDialog)

    if (!confirmDialogSeen) {
      const dialogLoc = tab2.locator('[role="alertdialog"], [role="dialog"]').first()
      if (await dialogLoc.isVisible().catch(() => false)) {
        const confirmBtn = dialogLoc.getByRole("button", { name: /log out|continue|confirm|yes/i }).first()
        await confirmBtn.click()
      }
    }

    await Promise.all([
      tab2.waitForURL(url => url.pathname === "/login", { timeout: 10_000 }),
      tab1.waitForURL(url => url.pathname === "/login", { timeout: 10_000 }),
    ])

    assert.equal(mock.stats.signOutCalls, 1, `[${label}] Confirming logout must call signOut once`)
    const tab1TextAfterConfirm = await tab1.locator("body").innerText()
    const tab2TextAfterConfirm = await tab2.locator("body").innerText()
    assert.equal(tab1TextAfterConfirm.includes(marker), false, `[${label}] Private draft text remained in Tab 1 after logout`)
    assert.equal(tab2TextAfterConfirm.includes(marker), false, `[${label}] Private draft text remained in Tab 2 after logout`)
    await assertNoPrivateTextInStorage(tab1, [marker], `${label}-tab1-after`)
    await assertNoPrivateTextInStorage(tab2, [marker], `${label}-tab2-after`)
  } finally {
    await context.close()
  }
}

async function runTests() {
  const playwright = loadPlaywright()
  const executablePath = findChromiumExecutable(playwright)
  const mock = createMockNeonServer()
  const { origin: mockOrigin } = await mock.start()
  const appPort = await getFreePort()
  const nextServer = startNextServer({ port: appPort, mockOrigin })

  let browser
  const results = []

  const cleanup = async () => {
    if (browser) await browser.close().catch(() => {})
    await nextServer.stop().catch(() => {})
    await mock.stop().catch(() => {})
  }
  const onSignal = async () => {
    await cleanup()
    process.exit(130)
  }
  process.once("SIGINT", onSignal)
  process.once("SIGTERM", onSignal)

  try {
    await waitForHttpReady(`${nextServer.appOrigin}/login`)
    browser = await playwright.chromium.launch({
      headless: true,
      ...(executablePath ? { executablePath } : {}),
    })

    const tests = [
      {
        id: "1a",
        name: "Slow create disables New entry & entry list mid-save; using New entry after completion must not overwrite",
        async fn() {
          mock.reset()
          const existing = mock.seedEntry({
            title: "Synthetic Existing 1a",
            content: "Existing body QA-EXIST-100",
            entryDate: "2026-09-30",
            createdAt: "2026-09-30T10:00:00.000Z",
          })
          const context = await browser.newContext()
          const page = await context.newPage()
          try {
            await signInCloud(page, nextServer.appOrigin)
            const entriesPanel = page.locator('section[aria-labelledby="journal-entries-heading"]')
            const newEntryBtn = page.getByRole("button", { name: "New entry" })
            const existingBtn = entriesPanel.getByRole("button", { name: /Synthetic Existing 1a/ })
            await existingBtn.waitFor({ state: "visible", timeout: 10_000 })

            const insertGate = mock.armGate("insert")
            let newEntryDisabledMidSave = false
            let entryListDisabledMidSave = false
            let bodyAfterMidSaveNavAttempt = ""
            try {
              await page.fill("#journal-title", "Synthetic Alpha Title")
              await page.fill("#journal-body", "Alpha body QA-ALPHA-101")
              await page.getByRole("button", { name: /^Save$/ }).click()

              await waitForGate(insertGate, "1a insert")

              newEntryDisabledMidSave = await newEntryBtn.isDisabled()
              entryListDisabledMidSave = await existingBtn.isDisabled()

              // Attempted clicks on disabled navigation controls must not clear/replace the active draft
              await newEntryBtn.click({ force: true })
              await existingBtn.click({ force: true })
              bodyAfterMidSaveNavAttempt = await page.inputValue("#journal-body")
            } finally {
              insertGate.release()
            }

            // Wait for first create to finish
            await waitForSaveIdle(page)
            await entriesPanel.getByText("Synthetic Alpha Title").waitFor({ timeout: 10_000 })

            assert.equal(newEntryDisabledMidSave, true, "[1a] Expected 'New entry' button to be disabled mid-save")
            assert.equal(entryListDisabledMidSave, true, "[1a] Expected entry list buttons to be disabled mid-save")
            assert.equal(
              bodyAfterMidSaveNavAttempt,
              "Alpha body QA-ALPHA-101",
              "[1a] Attempted navigation mid-save replaced the draft",
            )

            // Controls must re-enable after completion
            assert.equal(await newEntryBtn.isDisabled(), false, "[1a] Expected 'New entry' to re-enable after save")
            assert.equal(await existingBtn.isDisabled(), false, "[1a] Expected entry list buttons to re-enable after save")

            // Now use New entry after completion and write & save Beta
            await newEntryBtn.click()
            assert.equal(await page.inputValue("#journal-body"), "")
            await page.fill("#journal-title", "Synthetic Beta Title")
            await page.fill("#journal-body", "Beta body QA-BETA-202")
            await page.getByRole("button", { name: /^Save$/ }).click()
            await waitForSaveIdle(page)
            await page.waitForTimeout(300)

            const dbEntries = mock.getEntries()
            const existingAfter = dbEntries.find(e => e.id === existing.id)
            const alpha = dbEntries.find(e => e.content === "Alpha body QA-ALPHA-101")
            const beta = dbEntries.find(e => e.content === "Beta body QA-BETA-202")

            await assertNoPrivateTextInStorage(page, ["QA-EXIST-100", "QA-ALPHA-101", "QA-BETA-202"], "1a")

            assert.ok(
              existingAfter && alpha && beta && dbEntries.length === 3,
              `Expected 3 distinct DB entries (Existing + Alpha preserved + Beta created), but got ${dbEntries.length} entry(ies): ${JSON.stringify(dbEntries.map(e => ({ id: e.id, title: e.title, content: e.content })))}`,
            )
            assert.equal(existingAfter.content, "Existing body QA-EXIST-100")
            assert.equal(alpha.title, "Synthetic Alpha Title")
            assert.equal(beta.title, "Synthetic Beta Title")
          } finally {
            await context.close()
          }
        },
      },

      {
        id: "1b",
        name: "Slow create disables New entry & entry list mid-save; opening older entry after completion updates it without overwriting created entry",
        async fn() {
          mock.reset()
          const older = mock.seedEntry({
            title: "Synthetic Older Title",
            content: "Original older text QA-OLDER-301",
            entryDate: "2026-10-01",
            createdAt: "2026-10-01T10:00:00.000Z",
          })

          const context = await browser.newContext()
          const page = await context.newPage()
          try {
            await signInCloud(page, nextServer.appOrigin)
            const entriesPanel = page.locator('section[aria-labelledby="journal-entries-heading"]')
            const newEntryBtn = page.getByRole("button", { name: "New entry" })
            const olderBtn = entriesPanel.getByRole("button", { name: /Synthetic Older Title/ })
            await olderBtn.waitFor({ state: "visible", timeout: 10_000 })

            const insertGate = mock.armGate("insert")
            let newEntryDisabledMidSave = false
            let olderBtnDisabledMidSave = false
            let bodyAfterMidSaveNavAttempt = ""
            try {
              await page.fill("#journal-title", "Synthetic Slow Created")
              await page.fill("#journal-body", "Slow created text QA-NEW-302")
              await page.getByRole("button", { name: /^Save$/ }).click()

              await waitForGate(insertGate, "1b insert")

              newEntryDisabledMidSave = await newEntryBtn.isDisabled()
              olderBtnDisabledMidSave = await olderBtn.isDisabled()

              // Attempted clicks while disabled must not switch away mid-save
              await olderBtn.click({ force: true })
              await newEntryBtn.click({ force: true })
              bodyAfterMidSaveNavAttempt = await page.inputValue("#journal-body")
            } finally {
              insertGate.release()
            }

            // Wait for slow create to finish
            await waitForSaveIdle(page)
            await entriesPanel.getByText("Synthetic Slow Created").waitFor({ timeout: 10_000 })

            assert.equal(newEntryDisabledMidSave, true, "[1b] Expected 'New entry' button to be disabled mid-save")
            assert.equal(olderBtnDisabledMidSave, true, "[1b] Expected entry list buttons to be disabled mid-save")
            assert.equal(
              bodyAfterMidSaveNavAttempt,
              "Slow created text QA-NEW-302",
              "[1b] Attempted navigation mid-save replaced the draft",
            )

            // Controls must re-enable after completion
            assert.equal(await newEntryBtn.isDisabled(), false, "[1b] Expected 'New entry' to re-enable after save")
            assert.equal(await olderBtn.isDisabled(), false, "[1b] Expected entry list buttons to re-enable after save")

            // Open the older entry after completion, edit & save
            await olderBtn.click()
            assert.equal(await page.inputValue("#journal-body"), "Original older text QA-OLDER-301")
            await page.fill("#journal-body", "Edited older text QA-OLDER-EDITED-303")
            await page.getByRole("button", { name: /^Save$/ }).click()
            await waitForSaveIdle(page)
            await page.waitForTimeout(300)

            const dbEntries = mock.getEntries()
            const olderAfter = dbEntries.find(e => e.id === older.id)
            const createdAfter = dbEntries.find(e => e.id !== older.id)

            await assertNoPrivateTextInStorage(
              page,
              ["QA-OLDER-301", "QA-NEW-302", "QA-OLDER-EDITED-303"],
              "1b",
            )

            assert.equal(
              olderAfter?.content,
              "Edited older text QA-OLDER-EDITED-303",
              `Older entry was not updated; DB state: ${JSON.stringify(dbEntries.map(e => ({ id: e.id, title: e.title, content: e.content })))}`,
            )
            assert.equal(
              createdAfter?.content,
              "Slow created text QA-NEW-302",
              `Slowly created entry was overwritten; DB state: ${JSON.stringify(dbEntries.map(e => ({ id: e.id, title: e.title, content: e.content })))}`,
            )
          } finally {
            await context.close()
          }
        },
      },

      {
        id: "1c",
        name: "Gated failing save: navigation cannot replace draft, typing preserved, failure always visible and text retained",
        async fn() {
          mock.reset()
          const existing = mock.seedEntry({
            title: "Existing Entry For Failing Save",
            content: "Existing content QA-FAIL-SAVE-EXIST",
            entryDate: "2026-10-01",
            createdAt: "2026-10-01T10:00:00.000Z",
          })

          const context = await browser.newContext()
          const page = await context.newPage()
          try {
            await signInCloud(page, nextServer.appOrigin)
            const entriesPanel = page.locator('section[aria-labelledby="journal-entries-heading"]')
            const newEntryBtn = page.getByRole("button", { name: "New entry" })
            const existingBtn = entriesPanel.getByRole("button", { name: /Existing Entry For Failing Save/ })
            await existingBtn.waitFor({ state: "visible", timeout: 10_000 })

            mock.setDbFault({ insert: true })
            const insertGate = mock.armGate("insert")
            let newEntryDisabled = false
            let existingDisabled = false
            let bodyAfterNavAttempt = ""
            try {
              await page.fill("#journal-title", "Failing Save Title")
              await page.fill("#journal-body", "Initial failing save text QA-FAIL-SAVE-1")
              await page.getByRole("button", { name: /^Save$/ }).click()

              await waitForGate(insertGate, "1c failing insert")

              // Typing during in-flight save must still work and be preserved
              await page.locator("#journal-body").click()
              await page.keyboard.press("End")
              await page.keyboard.type(" + typed mid-save QA-FAIL-SAVE-2")

              newEntryDisabled = await newEntryBtn.isDisabled()
              existingDisabled = await existingBtn.isDisabled()

              // Attempted navigation must not replace draft
              await existingBtn.click({ force: true })
              await newEntryBtn.click({ force: true })
              bodyAfterNavAttempt = await page.inputValue("#journal-body")
            } finally {
              insertGate.release()
            }

            await waitForSaveIdle(page)
            const feedbackText = await waitForFeedbackText(page)
            const titleAfter = await page.inputValue("#journal-title")
            const bodyAfter = await page.inputValue("#journal-body")

            await assertNoPrivateTextInStorage(
              page,
              ["QA-FAIL-SAVE-EXIST", "QA-FAIL-SAVE-1", "QA-FAIL-SAVE-2"],
              "1c",
            )

            assert.equal(newEntryDisabled, true, "[1c] Expected 'New entry' disabled during failing save")
            assert.equal(existingDisabled, true, "[1c] Expected entry list disabled during failing save")
            assert.equal(
              bodyAfterNavAttempt,
              "Initial failing save text QA-FAIL-SAVE-1 + typed mid-save QA-FAIL-SAVE-2",
              `[1c] Attempted navigation replaced draft mid-save (body=${JSON.stringify(bodyAfterNavAttempt)})`,
            )
            assert.equal(titleAfter, "Failing Save Title", "[1c] Title was not retained after failed save")
            assert.equal(
              bodyAfter,
              "Initial failing save text QA-FAIL-SAVE-1 + typed mid-save QA-FAIL-SAVE-2",
              "[1c] Body + mid-save typing was not retained after failed save",
            )
            assert.ok(
              /can't be reached|couldn't confirm|could not|failed|try again/i.test(feedbackText),
              `[1c] Expected visible failure feedback after failed save, got: ${JSON.stringify(feedbackText)}`,
            )

            const dbEntries = mock.getEntries()
            assert.equal(dbEntries.length, 1, "[1c] Failed insert must not create a DB record")
            assert.equal(dbEntries[0].id, existing.id)
          } finally {
            await context.close()
          }
        },
      },

      {
        id: "1d",
        name: "Gated failing delete: navigation cannot replace draft, typing preserved, failure always visible and text retained",
        async fn() {
          mock.reset()
          const target = mock.seedEntry({
            title: "Failing Delete Target",
            content: "Target body QA-FAIL-DEL-1",
            entryDate: "2026-10-02",
            createdAt: "2026-10-02T10:00:00.000Z",
          })
          const other = mock.seedEntry({
            title: "Failing Delete Other",
            content: "Other body QA-FAIL-DEL-OTHER",
            entryDate: "2026-10-01",
            createdAt: "2026-10-01T10:00:00.000Z",
          })

          const context = await browser.newContext()
          const page = await context.newPage()
          try {
            await signInCloud(page, nextServer.appOrigin)
            const entriesPanel = page.locator('section[aria-labelledby="journal-entries-heading"]')
            const newEntryBtn = page.getByRole("button", { name: "New entry" })
            const targetBtn = entriesPanel.getByRole("button", { name: /Failing Delete Target/ })
            const otherBtn = entriesPanel.getByRole("button", { name: /Failing Delete Other/ })
            await targetBtn.click()
            assert.equal(await page.inputValue("#journal-body"), "Target body QA-FAIL-DEL-1")

            mock.setDbFault({ delete: true })
            const deleteGate = mock.armGate("delete")
            let newEntryDisabled = false
            let otherDisabled = false
            let bodyAfterNavAttempt = ""
            try {
              page.once("dialog", dialog => dialog.accept())
              await page.getByRole("button", { name: "Delete", exact: true }).click()

              await waitForGate(deleteGate, "1d failing delete")

              // Typing during in-flight delete must still work and be preserved
              await page.locator("#journal-body").click()
              await page.keyboard.press("End")
              await page.keyboard.type(" + typed mid-delete QA-FAIL-DEL-2")

              newEntryDisabled = await newEntryBtn.isDisabled()
              otherDisabled = await otherBtn.isDisabled()

              // Attempted navigation must not replace draft
              await otherBtn.click({ force: true })
              await newEntryBtn.click({ force: true })
              bodyAfterNavAttempt = await page.inputValue("#journal-body")
            } finally {
              deleteGate.release()
            }

            await waitForSaveIdle(page)
            const feedbackText = await waitForFeedbackText(page)
            const titleAfter = await page.inputValue("#journal-title")
            const bodyAfter = await page.inputValue("#journal-body")

            await assertNoPrivateTextInStorage(
              page,
              ["QA-FAIL-DEL-1", "QA-FAIL-DEL-2", "QA-FAIL-DEL-OTHER"],
              "1d",
            )

            assert.equal(newEntryDisabled, true, "[1d] Expected 'New entry' disabled during failing delete")
            assert.equal(otherDisabled, true, "[1d] Expected entry list disabled during failing delete")
            assert.equal(
              bodyAfterNavAttempt,
              "Target body QA-FAIL-DEL-1 + typed mid-delete QA-FAIL-DEL-2",
              `[1d] Attempted navigation replaced draft mid-delete (body=${JSON.stringify(bodyAfterNavAttempt)})`,
            )
            assert.equal(titleAfter, "Failing Delete Target", "[1d] Title was not retained after failed delete")
            assert.equal(
              bodyAfter,
              "Target body QA-FAIL-DEL-1 + typed mid-delete QA-FAIL-DEL-2",
              "[1d] Body + mid-delete typing was not retained after failed delete",
            )
            assert.ok(
              /can't be reached|couldn't confirm|could not|failed|try again/i.test(feedbackText),
              `[1d] Expected visible failure feedback after failed delete, got: ${JSON.stringify(feedbackText)}`,
            )

            const dbEntries = mock.getEntries()
            assert.equal(dbEntries.length, 2, "[1d] Failed delete must keep both DB entries")
            assert.ok(dbEntries.some(e => e.id === target.id) && dbEntries.some(e => e.id === other.id))
          } finally {
            await context.close()
          }
        },
      },

      {
        id: "1e",
        name: "Stuck save unlocks after 15s with unknown-outcome message, keeps text, and late completion must not touch a different draft",
        async fn() {
          mock.reset()
          const existing = mock.seedEntry({
            title: "Existing For Stuck Save",
            content: "Existing body QA-STUCK-SAVE-BASE",
            entryDate: "2026-10-01",
            createdAt: "2026-10-01T10:00:00.000Z",
          })

          const context = await browser.newContext()
          await installTargetedStuckTimerShim(context)
          const page = await context.newPage()
          const insertGate = mock.armGate("insert")
          try {
            await signInCloud(page, nextServer.appOrigin)
            const entriesPanel = page.locator('section[aria-labelledby="journal-entries-heading"]')
            const newEntryBtn = page.getByRole("button", { name: "New entry" })
            const existingBtn = entriesPanel.getByRole("button", { name: /Existing For Stuck Save/ })
            await existingBtn.waitFor({ state: "visible", timeout: 10_000 })

            await page.fill("#journal-title", "Stuck Save Title")
            await page.fill("#journal-body", "Stuck save draft QA-STUCK-SAVE-1")
            await page.evaluate(() => window.__qaStuckTimers.arm())
            await page.getByRole("button", { name: /^Save$/ }).click()

            await waitForGate(insertGate, "1e stuck insert")

            // Mid-request: record whether navigation controls are locked before the 15s timeout fires
            const newEntryDisabledMidSave = await newEntryBtn.isDisabled()
            const existingDisabledMidSave = await existingBtn.isDisabled()

            // Accelerate only the targeted 15s timeout
            await page.waitForFunction(() => window.__qaStuckTimers && window.__qaStuckTimers.count() > 0, undefined, { timeout: 1_000 }).catch(() => {})
            const firedTimers = await page.evaluate(() => window.__qaStuckTimers.fireAll())

            try {
              await waitForSaveIdle(page, 2_500)
            } catch {
              assert.fail(
                `[1e] Stuck save did not unlock UI after 15s timeout (captured 15s timers=${firedTimers})`,
              )
            }

            assert.equal(newEntryDisabledMidSave, true, "[1e] Expected 'New entry' disabled while save is stuck")
            assert.equal(existingDisabledMidSave, true, "[1e] Expected entry list disabled while save is stuck")

            assert.equal(await newEntryBtn.isDisabled(), false, "[1e] Expected 'New entry' unlocked after 15s timeout")
            assert.equal(await existingBtn.isDisabled(), false, "[1e] Expected entry list unlocked after 15s timeout")
            assert.equal(await page.inputValue("#journal-title"), "Stuck Save Title", "[1e] Title must stay after 15s unlock")
            assert.equal(await page.inputValue("#journal-body"), "Stuck save draft QA-STUCK-SAVE-1", "[1e] Text must stay after 15s unlock")

            const feedbackText = await waitForFeedbackText(page, 3_000)
            assertUnknownOutcomeMessage(feedbackText, "1e")

            // Switch to a different draft before the stuck save finishes late (confirming discard of the unlocked unsaved draft)
            const switchPrompt = await clickWithConfirm(page, newEntryBtn, "accept")
            assert.equal(
              switchPrompt.prompted,
              true,
              "[1e] Expected confirmation prompt before discarding unlocked unsaved draft via 'New entry'",
            )
            assert.equal(await page.inputValue("#journal-body"), "", "[1e] Expected editor cleared after confirming 'New entry'")
            await page.fill("#journal-title", "Different Draft After Stuck Save")
            await page.fill("#journal-body", "Different draft text QA-STUCK-SAVE-2")

            // Release the stuck save so it completes late
            insertGate.release()
            await entriesPanel.getByText("Stuck Save Title").waitFor({ timeout: 10_000 })
            await page.waitForTimeout(300)

            // Late completion must NOT touch the different draft or hijack selectedId
            assert.equal(await page.inputValue("#journal-title"), "Different Draft After Stuck Save", "[1e] Late save completion altered different draft title")
            assert.equal(await page.inputValue("#journal-body"), "Different draft text QA-STUCK-SAVE-2", "[1e] Late save completion altered different draft body")
            assert.equal(
              (await page.locator("#journal-editor-heading").textContent())?.trim(),
              "New entry",
              "[1e] Late save completion switched active editor heading away from New entry",
            )

            // Saving the different draft must create a distinct entry without overwriting the late-completed entry
            await page.getByRole("button", { name: /^Save$/ }).click()
            await waitForSaveIdle(page)
            await page.waitForTimeout(300)

            const dbEntries = mock.getEntries()
            const stuckSaved = dbEntries.find(e => e.content === "Stuck save draft QA-STUCK-SAVE-1")
            const diffSaved = dbEntries.find(e => e.content === "Different draft text QA-STUCK-SAVE-2")
            await assertNoPrivateTextInStorage(
              page,
              ["QA-STUCK-SAVE-BASE", "QA-STUCK-SAVE-1", "QA-STUCK-SAVE-2"],
              "1e",
            )
            assert.ok(
              dbEntries.length === 3 && stuckSaved && diffSaved && dbEntries.some(e => e.id === existing.id),
              `[1e] Expected 3 distinct DB entries after late completion + new draft save, got: ${JSON.stringify(dbEntries.map(e => ({ id: e.id, title: e.title, content: e.content })))}`,
            )
          } finally {
            insertGate.release()
            await context.close()
          }
        },
      },

      {
        id: "1f",
        name: "Stuck delete unlocks after 15s with unknown-outcome message, keeps text, and late completion must not touch a different draft",
        async fn() {
          mock.reset()
          const target = mock.seedEntry({
            title: "Stuck Delete Target",
            content: "Target entry QA-STUCK-DEL-1",
            entryDate: "2026-10-02",
            createdAt: "2026-10-02T10:00:00.000Z",
          })
          const other = mock.seedEntry({
            title: "Stuck Delete Other",
            content: "Other entry QA-STUCK-DEL-OTHER",
            entryDate: "2026-10-01",
            createdAt: "2026-10-01T10:00:00.000Z",
          })

          const context = await browser.newContext()
          await installTargetedStuckTimerShim(context)
          const page = await context.newPage()
          const deleteGate = mock.armGate("delete")
          try {
            await signInCloud(page, nextServer.appOrigin)
            const entriesPanel = page.locator('section[aria-labelledby="journal-entries-heading"]')
            const newEntryBtn = page.getByRole("button", { name: "New entry" })
            const targetBtn = entriesPanel.getByRole("button", { name: /Stuck Delete Target/ })
            const otherBtn = entriesPanel.getByRole("button", { name: /Stuck Delete Other/ })
            await targetBtn.click()
            assert.equal(await page.inputValue("#journal-body"), "Target entry QA-STUCK-DEL-1")

            await page.evaluate(() => window.__qaStuckTimers.arm())
            page.once("dialog", dialog => dialog.accept())
            await page.getByRole("button", { name: "Delete", exact: true }).click()

            await waitForGate(deleteGate, "1f stuck delete")

            // Mid-request: record whether navigation controls are locked before the 15s timeout fires
            const newEntryDisabledMidDelete = await newEntryBtn.isDisabled()
            const otherDisabledMidDelete = await otherBtn.isDisabled()

            // Accelerate only the targeted 15s timeout
            await page.waitForFunction(() => window.__qaStuckTimers && window.__qaStuckTimers.count() > 0, undefined, { timeout: 1_000 }).catch(() => {})
            const firedTimers = await page.evaluate(() => window.__qaStuckTimers.fireAll())

            try {
              await waitForSaveIdle(page, 2_500)
            } catch {
              assert.fail(
                `[1f] Stuck delete did not unlock UI after 15s timeout (captured 15s timers=${firedTimers})`,
              )
            }

            assert.equal(newEntryDisabledMidDelete, true, "[1f] Expected 'New entry' disabled while delete is stuck")
            assert.equal(otherDisabledMidDelete, true, "[1f] Expected entry list disabled while delete is stuck")

            assert.equal(await newEntryBtn.isDisabled(), false, "[1f] Expected 'New entry' unlocked after 15s timeout")
            assert.equal(await otherBtn.isDisabled(), false, "[1f] Expected entry list unlocked after 15s timeout")
            assert.equal(await page.inputValue("#journal-title"), "Stuck Delete Target", "[1f] Title must stay after 15s unlock")
            assert.equal(await page.inputValue("#journal-body"), "Target entry QA-STUCK-DEL-1", "[1f] Text must stay after 15s unlock")

            const feedbackText = await waitForFeedbackText(page, 3_000)
            assertUnknownOutcomeMessage(feedbackText, "1f")

            // Switch to a different draft (open & edit other entry) before the stuck delete finishes late
            await clickWithConfirm(page, otherBtn, "accept")
            assert.equal(await page.inputValue("#journal-body"), "Other entry QA-STUCK-DEL-OTHER")
            await page.fill("#journal-body", "Edited other after stuck delete QA-STUCK-DEL-2")

            // Release the stuck delete so it completes late
            deleteGate.release()
            await entriesPanel.getByText("Stuck Delete Target").waitFor({ state: "hidden", timeout: 10_000 })
            await page.waitForTimeout(300)

            // Late delete completion must NOT clear or detach the different draft
            assert.equal(await page.inputValue("#journal-title"), "Stuck Delete Other", "[1f] Late delete completion altered different draft title")
            assert.equal(await page.inputValue("#journal-body"), "Edited other after stuck delete QA-STUCK-DEL-2", "[1f] Late delete completion altered different draft body")
            assert.equal(
              (await page.locator("#journal-editor-heading").textContent())?.trim(),
              "Editing entry",
              "[1f] Late delete completion detached selectedId from the different draft",
            )

            // Saving the edited other entry must update it cleanly without duplicating
            await page.getByRole("button", { name: /^Save$/ }).click()
            await waitForSaveIdle(page)
            await page.waitForTimeout(300)

            const dbEntries = mock.getEntries()
            await assertNoPrivateTextInStorage(
              page,
              ["QA-STUCK-DEL-1", "QA-STUCK-DEL-OTHER", "QA-STUCK-DEL-2"],
              "1f",
            )
            assert.equal(
              dbEntries.length,
              1,
              `[1f] Expected only the updated other entry in DB, got: ${JSON.stringify(dbEntries.map(e => ({ id: e.id, title: e.title, content: e.content })))}`,
            )
            assert.equal(dbEntries[0].id, other.id)
            assert.equal(dbEntries[0].content, "Edited other after stuck delete QA-STUCK-DEL-2")
            assert.equal(dbEntries.some(e => e.id === target.id), false)
          } finally {
            deleteGate.release()
            await context.close()
          }
        },
      },

      {
        id: "2",
        name: "Slow delete -> type before response must keep draft",
        async fn() {
          mock.reset()
          mock.seedEntry({
            title: "Synthetic Delete Target",
            content: "Original entry to delete QA-DEL-401",
            entryDate: "2026-10-02",
            createdAt: "2026-10-02T10:00:00.000Z",
          })

          const context = await browser.newContext()
          const page = await context.newPage()
          try {
            await signInCloud(page, nextServer.appOrigin)
            const entriesPanel = page.locator('section[aria-labelledby="journal-entries-heading"]')
            await entriesPanel.getByRole("button", { name: /Synthetic Delete Target/ }).click()
            assert.equal(await page.inputValue("#journal-body"), "Original entry to delete QA-DEL-401")

            const deleteGate = mock.armGate("delete")
            try {
              page.once("dialog", dialog => dialog.accept())
              await page.getByRole("button", { name: "Delete", exact: true }).click()

              await waitForGate(deleteGate, "2 delete")

              // Type a fresh draft before delete responds
              await page.fill("#journal-title", "Draft During Delete")
              await page.fill("#journal-body", "Typed before delete finished QA-DRAFT-402")
            } finally {
              deleteGate.release()
            }

            await waitForSaveIdle(page)
            await page.waitForTimeout(300)

            const titleAfter = await page.inputValue("#journal-title")
            const bodyAfter = await page.inputValue("#journal-body")
            const headingAfter = (await page.locator("#journal-editor-heading").textContent())?.trim()

            await assertNoPrivateTextInStorage(page, ["QA-DEL-401", "QA-DRAFT-402"], "2")

            assert.equal(
              bodyAfter,
              "Typed before delete finished QA-DRAFT-402",
              `Draft body was wiped after slow delete completed (title=${JSON.stringify(titleAfter)}, body=${JSON.stringify(bodyAfter)}, heading=${JSON.stringify(headingAfter)})`,
            )
            assert.equal(titleAfter, "Draft During Delete")
            assert.equal(headingAfter, "New entry")

            // Confirm the kept draft can now be saved cleanly as a new entry
            await page.getByRole("button", { name: /^Save$/ }).click()
            await waitForSaveIdle(page)
            await page.waitForTimeout(300)
            const dbEntries = mock.getEntries()
            assert.equal(dbEntries.length, 1)
            assert.equal(dbEntries[0].content, "Typed before delete finished QA-DRAFT-402")
          } finally {
            await context.close()
          }
        },
      },

      {
        id: "3",
        name: "Auth refresh during save + DB outage (RSC reload) must keep editor and show error beside draft",
        async fn() {
          mock.reset()
          const context = await browser.newContext()
          const page = await context.newPage()
          try {
            await signInCloud(page, nextServer.appOrigin)

            await page.fill("#journal-title", "Outage Draft Title")
            await page.fill("#journal-body", "Draft during auth refresh and DB outage QA-OUTAGE-501")

            // Trigger auth session refresh (Set-Cookie) during save while DB is down (503 for insert AND RSC list)
            mock.setAuthRefreshOnAction(true)
            mock.setDbFault({ all: true })

            await page.getByRole("button", { name: /^Save$/ }).click()
            // Wait for Server Action + any triggered RSC reload to complete
            await page.waitForTimeout(1000)

            assert.ok(
              mock.stats.refreshCookiesIssued >= 1,
              `Test harness sanity check failed: expected refresh Set-Cookie to be issued during save, got ${mock.stats.refreshCookiesIssued}`,
            )

            const unavailableVisible = await page.locator("#unavailable-heading").isVisible().catch(() => false)
            const editorVisible = await page.locator("#journal-body").isVisible().catch(() => false)
            const bodyValue = editorVisible ? await page.inputValue("#journal-body") : null
            const titleValue = editorVisible ? await page.inputValue("#journal-title") : null
            const pageText = await page.locator("body").innerText()

            await assertNoPrivateTextInStorage(page, ["QA-OUTAGE-501"], "3")

            assert.equal(
              unavailableVisible,
              false,
              `RSC reload replaced the journal editor with the full-page Unavailable fallback ("Your account journal can't be reached"), destroying the user's draft!`,
            )
            assert.equal(editorVisible, true, "Journal editor was unmounted during save outage")
            assert.equal(bodyValue, "Draft during auth refresh and DB outage QA-OUTAGE-501")
            assert.equal(titleValue, "Outage Draft Title")

            const hasErrorNotice = /can't be reached|couldn't confirm|try again/i.test(pageText)
            assert.ok(
              hasErrorNotice,
              `Expected visible error feedback beside the preserved draft, but none found in page text.`,
            )
          } finally {
            await context.close()
          }
        },
      },

      {
        id: "3b",
        name: "Outage recovery: Try again clears sync error while keeping draft, then Save persists entry",
        async fn() {
          mock.reset()
          const context = await browser.newContext()
          const page = await context.newPage()
          try {
            await signInCloud(page, nextServer.appOrigin)

            await page.fill("#journal-title", "Recovery Draft Title")
            await page.fill("#journal-body", "Draft preserved through outage and saved on recovery QA-RECOVER-502")

            mock.setAuthRefreshOnAction(true)
            mock.setDbFault({ all: true })

            await page.getByRole("button", { name: /^Save$/ }).click()
            const alertBox = page.locator('[role="alert"]').filter({ hasText: /can't be reached/i }).first()
            await alertBox.waitFor({ state: "visible", timeout: 10_000 })
            assert.equal(await page.inputValue("#journal-body"), "Draft preserved through outage and saved on recovery QA-RECOVER-502")

            // Restore DB and click "Try again" inside the sync-error alert
            mock.setDbFault({ all: false })
            mock.setAuthRefreshOnAction(false)
            const tryAgainBtn = alertBox.getByRole("button", { name: /Try again/i })
            await tryAgainBtn.waitFor({ state: "visible", timeout: 5_000 })
            await tryAgainBtn.click()
            await alertBox.waitFor({ state: "hidden", timeout: 10_000 })

            // Draft must still be intact after recovery refresh
            assert.equal(await page.inputValue("#journal-title"), "Recovery Draft Title")
            assert.equal(await page.inputValue("#journal-body"), "Draft preserved through outage and saved on recovery QA-RECOVER-502")

            // Now retry Save and verify persistence
            await page.getByRole("button", { name: /^Save$/ }).click()
            await waitForSaveIdle(page)
            await page.locator('section[aria-labelledby="journal-entries-heading"]').getByText("Recovery Draft Title").waitFor({ timeout: 10_000 })

            const dbEntries = mock.getEntries()
            await assertNoPrivateTextInStorage(page, ["QA-RECOVER-502"], "3b")
            assert.equal(
              dbEntries.length,
              1,
              `Expected 1 saved entry after outage recovery retry, got ${dbEntries.length}`,
            )
            assert.equal(dbEntries[0].title, "Recovery Draft Title")
            assert.equal(dbEntries[0].content, "Draft preserved through outage and saved on recovery QA-RECOVER-502")
          } finally {
            await context.close()
          }
        },
      },

      {
        id: "4",
        name: "Two tabs (one dirty): logout in other tab warns first; cancel preserves both; confirm purges both",
        async fn() {
          await runTwoTabDirtyLogout({
            browser,
            mock,
            appOrigin: nextServer.appOrigin,
            label: "4",
            title: "Tab 1 Dirty Title",
            body: "Unsaved tab 1 private text QA-TAB1-601",
            marker: "QA-TAB1-601",
          })
        },
      },

      {
        id: "5",
        name: "Guest dismisses storage notice while retaining Log in and Sign up links",
        async fn() {
          mock.reset()
          const context = await browser.newContext()
          const page = await context.newPage()
          try {
            await page.goto(`${nextServer.appOrigin}/`, { waitUntil: "networkidle" })
            const startFresh = page.getByRole("button", { name: "Start fresh" })
            if (await startFresh.isVisible().catch(() => false)) {
              await startFresh.click()
            }

            const noticeText = page.getByText("Your entries are saved only in this browser.")
            await noticeText.waitFor({ state: "visible", timeout: 10_000 })

            const loginLink = page.locator('a[href="/login"]').first()
            const signupLink = page.locator('a[href="/signup"]').first()
            assert.equal(await loginLink.isVisible(), true, "Log in link should be visible initially")
            assert.equal(await signupLink.isVisible(), true, "Sign up link should be visible initially")

            const noticeRegion = page.locator('[aria-label="Where your data is saved"]')
            const dismissBtn = noticeRegion
              .getByRole("button", { name: /got it|dismiss|hide|close/i })
              .or(page.getByRole("button", { name: /got it|dismiss notice|hide notice/i }))
              .first()
            const hasDismissBtn = await dismissBtn.isVisible().catch(() => false)
            assert.equal(
              hasDismissBtn,
              true,
              'Guest storage notice ("Where your data is saved") has no dismiss button',
            )

            await dismissBtn.click()
            await page.waitForTimeout(200)

            assert.equal(
              await noticeText.isVisible().catch(() => false),
              false,
              "Storage notice copy remained visible after clicking dismiss",
            )
            assert.equal(
              await loginLink.isVisible().catch(() => false),
              true,
              "Log in link disappeared after dismissing the storage notice",
            )
            assert.equal(
              await signupLink.isVisible().catch(() => false),
              true,
              "Sign up link disappeared after dismissing the storage notice",
            )

            // Verify persistence across reload
            await page.reload({ waitUntil: "networkidle" })
            await page.waitForTimeout(300)
            assert.equal(
              await noticeText.isVisible().catch(() => false),
              false,
              "Storage notice reappeared after page reload",
            )
            assert.equal(
              await loginLink.isVisible().catch(() => false),
              true,
              "Log in link missing after reload with dismissed notice",
            )
            assert.equal(
              await signupLink.isVisible().catch(() => false),
              true,
              "Sign up link missing after reload with dismissed notice",
            )
          } finally {
            await context.close()
          }
        },
      },

      {
        id: "6a",
        name: "Same new draft: continue typing during slow create then save again must update same record, not duplicate",
        async fn() {
          mock.reset()
          const context = await browser.newContext()
          const page = await context.newPage()
          try {
            await signInCloud(page, nextServer.appOrigin)

            const insertGate = mock.armGate("insert")
            try {
              await page.fill("#journal-title", "Same Draft Title")
              await page.fill("#journal-body", "Initial paragraph QA-SAME-701")
              await page.getByRole("button", { name: /^Save$/ }).click()

              await waitForGate(insertGate, "6a insert")

              // Continue typing in the SAME new draft while initial create is still in flight
              await page.fill("#journal-body", "Initial paragraph QA-SAME-701 — continued typing QA-SAME-702")
            } finally {
              insertGate.release()
            }

            await waitForSaveIdle(page)
            await page.locator('section[aria-labelledby="journal-entries-heading"]').getByText("Same Draft Title").waitFor({ timeout: 10_000 })

            // Continued text must still be in the editor
            assert.equal(
              await page.inputValue("#journal-body"),
              "Initial paragraph QA-SAME-701 — continued typing QA-SAME-702",
            )

            // Save again: must update the created record rather than inserting a duplicate
            await page.getByRole("button", { name: /^Save$/ }).click()
            await waitForSaveIdle(page)
            await page.waitForTimeout(300)

            const dbEntries = mock.getEntries()
            const headingAfter = (await page.locator("#journal-editor-heading").textContent())?.trim()
            await assertNoPrivateTextInStorage(page, ["QA-SAME-701", "QA-SAME-702"], "6a")

            assert.equal(
              dbEntries.length,
              1,
              `Expected 1 updated entry (no duplicate), but got ${dbEntries.length} entries (heading=${JSON.stringify(headingAfter)}): ${JSON.stringify(dbEntries.map(e => ({ id: e.id, title: e.title, content: e.content })))}`,
            )
            assert.equal(
              dbEntries[0].content,
              "Initial paragraph QA-SAME-701 — continued typing QA-SAME-702",
            )
          } finally {
            await context.close()
          }
        },
      },

      {
        id: "6b",
        name: "Without BroadcastChannel: dirty other tab logout warns first; cancel preserves both; confirm purges both",
        async fn() {
          await runTwoTabDirtyLogout({
            browser,
            mock,
            appOrigin: nextServer.appOrigin,
            removeBroadcastChannel: true,
            label: "6b",
            title: "NoBC Dirty Title",
            body: "Dirty draft without BroadcastChannel QA-NOBC-801",
            marker: "QA-NOBC-801",
          })
        },
      },

      {
        id: "6c",
        name: "Frozen dirty tab (3 min elapsed in clean tab, unrefreshed marker): logout warns first; cancel preserves both; confirm purges both",
        async fn() {
          await runTwoTabDirtyLogout({
            browser,
            mock,
            appOrigin: nextServer.appOrigin,
            removeBroadcastChannel: true,
            cleanTabClockOffsetMs: 3 * 60_000,
            label: "6c",
            title: "Frozen Tab Dirty Title",
            body: "Dirty draft in frozen background tab QA-FROZEN-901",
            marker: "QA-FROZEN-901",
          })
        },
      },

      {
        id: "7",
        name: "Dirty draft in A + switch session to B in second tab + B refresh Set-Cookie on A save (real RSC rerender): read-only copyable A draft, no A saved entries, no saving into B, explicit reload opens B clean",
        async fn() {
          mock.reset()
          mock.seedEntry({
            userId: QA_USER.id,
            title: "Account A Saved Entry",
            content: "Account A private saved entry QA-ACCT-A-SAVED",
            entryDate: "2026-10-03",
            createdAt: "2026-10-03T10:00:00.000Z",
          })
          const entryB = mock.seedEntry({
            userId: QA_USER_B.id,
            title: "Account B Saved Entry",
            content: "Account B private saved entry QA-ACCT-B-SAVED",
            entryDate: "2026-10-04",
            createdAt: "2026-10-04T10:00:00.000Z",
          })

          const privateMarkers = [
            "QA-ACCT-A-SAVED",
            "Account A Saved Entry",
            "QA-ACCT-A-DRAFT",
            "Account A Unsaved Draft",
            "QA-ACCT-B-SAVED",
            "Account B Saved Entry",
          ]

          const context = await browser.newContext()
          const tab1 = await context.newPage()
          const tab2 = await context.newPage()
          try {
            // Tab 1: sign in as synthetic Account A, see A's saved entry, open a dirty draft
            await signInCloud(tab1, nextServer.appOrigin, QA_USER)
            await tab1.locator('section[aria-labelledby="journal-entries-heading"]').getByText("Account A Saved Entry").waitFor({ timeout: 10_000 })
            await tab1.fill("#journal-title", "Account A Unsaved Draft")
            await tab1.fill("#journal-body", "Account A unsaved draft body QA-ACCT-A-DRAFT")

            // Tab 2 (shared browser cookies): end A's server session without cross-tab logout broadcast, then sign in as synthetic Account B
            mock.revokeUserSessions(QA_USER.id)
            await signInCloud(tab2, nextServer.appOrigin, QA_USER_B)
            await tab2.locator('section[aria-labelledby="journal-entries-heading"]').getByText("Account B Saved Entry").waitFor({ timeout: 10_000 })
            assert.equal(
              await tab1.inputValue("#journal-body"),
              "Account A unsaved draft body QA-ACCT-A-DRAFT",
              "[7] Tab 1 dirty draft should still be open before A clicks Save",
            )

            // Make B's session refresh set cookie during A's save, forcing a real RSC rerender
            mock.setAuthRefreshOnAction(true)
            const refreshBefore = mock.stats.refreshCookiesIssued
            const bListBefore = mock.stats.dbOps.filter(op => op.op === "list" && op.userId === QA_USER_B.id).length
            const bWritesBefore = mock.stats.dbOps.filter(
              op => (op.op === "insert" || op.op === "update" || op.op === "delete") && op.userId === QA_USER_B.id,
            ).length

            await tab1.getByRole("button", { name: /^Save$/ }).click()

            // Wait for B's session refresh Set-Cookie AND real RSC rerender of /app/journal for B
            await waitForCondition(
              () =>
                mock.stats.refreshCookiesIssued > refreshBefore &&
                mock.stats.dbOps.filter(op => op.op === "list" && op.userId === QA_USER_B.id).length > bListBefore,
              "7 B session refresh Set-Cookie + real RSC rerender",
              10_000,
            )
            await tab1.waitForTimeout(500)

            assert.ok(
              mock.stats.refreshCookiesIssued > refreshBefore,
              "[7] Expected B's session refresh to issue Set-Cookie on A's save",
            )
            const bListAfter = mock.stats.dbOps.filter(op => op.op === "list" && op.userId === QA_USER_B.id).length
            assert.ok(
              bListAfter > bListBefore,
              "[7] Expected a real RSC rerender fetching B's journal entries on A's save",
            )

            // No saving into B in DB
            const bWritesAfter = mock.stats.dbOps.filter(
              op => (op.op === "insert" || op.op === "update" || op.op === "delete") && op.userId === QA_USER_B.id,
            ).length
            assert.equal(bWritesAfter, bWritesBefore, "[7] A's save must not write to Account B")
            const dbEntriesAfterSave = mock.getEntries()
            assert.equal(
              dbEntriesAfterSave.some(e => e.content.includes("QA-ACCT-A-DRAFT")),
              false,
              "[7] A's dirty draft must not be saved to the database",
            )

            // Inspect Tab 1 after the real RSC rerender: read-only copyable A draft, no A saved entries, no saving into B
            const audit = await tab1.evaluate(({ draftMarker, draftTitle }) => {
              const isVisible = el => {
                if (!el) return false
                const style = window.getComputedStyle(el)
                if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) return false
                const rect = el.getBoundingClientRect()
                return rect.width > 0 && rect.height > 0
              }

              const controls = Array.from(document.querySelectorAll("textarea, input"))
              const draftControls = controls.filter(
                el => isVisible(el) && typeof el.value === "string" && el.value.includes(draftMarker),
              )
              const editableDraftControls = controls.filter(
                el =>
                  isVisible(el) &&
                  typeof el.value === "string" &&
                  (el.value.includes(draftMarker) || el.value.includes(draftTitle)) &&
                  !el.readOnly &&
                  !el.disabled,
              )
              const readOnlyCopyableControls = draftControls.filter(el => el.readOnly && !el.disabled)

              let selectedFromControlHasMarker = false
              for (const el of readOnlyCopyableControls) {
                el.focus()
                el.select()
                const selected = el.value.slice(el.selectionStart ?? 0, el.selectionEnd ?? 0)
                if (selected.includes(draftMarker)) {
                  selectedFromControlHasMarker = true
                  break
                }
              }

              const bodyText = document.body.innerText || ""
              const visibleInText = bodyText.includes(draftMarker)
              let selectableInText = false
              if (visibleInText && !selectedFromControlHasMarker) {
                const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
                let node
                while ((node = walker.nextNode())) {
                  if (
                    node.nodeValue &&
                    node.nodeValue.includes(draftMarker) &&
                    node.parentElement &&
                    isVisible(node.parentElement)
                  ) {
                    const style = window.getComputedStyle(node.parentElement)
                    if (style.userSelect !== "none") {
                      const range = document.createRange()
                      range.selectNodeContents(node.parentElement)
                      const sel = window.getSelection()
                      sel?.removeAllRanges()
                      sel?.addRange(range)
                      if ((sel?.toString() || "").includes(draftMarker)) {
                        selectableInText = true
                        break
                      }
                    }
                  }
                }
              }

              const titlePreserved =
                controls.some(el => isVisible(el) && typeof el.value === "string" && el.value.includes(draftTitle)) ||
                bodyText.includes(draftTitle)

              const buttons = Array.from(document.querySelectorAll("button"))
              const enabledSaveButtons = buttons.filter(
                b =>
                  isVisible(b) &&
                  /^save$/i.test((b.textContent || "").trim()) &&
                  !b.disabled &&
                  b.getAttribute("aria-disabled") !== "true",
              ).length

              const allDomText =
                (document.body.textContent || "") + "\n" + controls.map(c => c.value || "").join("\n")

              return {
                draftFound: draftControls.length > 0 || visibleInText,
                editableDraftControlCount: editableDraftControls.length,
                readOnlyCopyableControlCount: readOnlyCopyableControls.length,
                selectedFromControlHasMarker,
                selectableInText,
                titlePreserved,
                enabledSaveButtons,
                hasASavedTitle: allDomText.includes("Account A Saved Entry"),
                hasASavedContent: allDomText.includes("QA-ACCT-A-SAVED"),
              }
            }, { draftMarker: "QA-ACCT-A-DRAFT", draftTitle: "Account A Unsaved Draft" })

            // If draft is in a read-only input/textarea, also verify real typing cannot mutate it
            if (audit.readOnlyCopyableControlCount > 0) {
              await tab1.keyboard.type("SHOULD-NOT-MUTATE")
              const mutated = await tab1.evaluate(() =>
                Array.from(document.querySelectorAll("textarea, input")).some(
                  el => typeof el.value === "string" && el.value.includes("SHOULD-NOT-MUTATE"),
                ),
              )
              assert.equal(mutated, false, "[7] Read-only A draft allowed typing mutations")
            }

            await assertNoPrivateTextInStorage(tab1, privateMarkers, "7-tab1-before-reload")
            await assertNoPrivateTextInStorage(tab2, privateMarkers, "7-tab2-before-reload")

            assert.equal(
              audit.draftFound,
              true,
              "[7] Account A's dirty draft was lost on real RSC rerender after B's session refresh cookie",
            )
            assert.equal(
              audit.titlePreserved,
              true,
              "[7] Account A's dirty draft title was not preserved on real RSC rerender",
            )
            assert.equal(
              audit.editableDraftControlCount,
              0,
              "[7] Account A's draft remained editable instead of read-only after session switched to B",
            )
            assert.equal(
              audit.selectedFromControlHasMarker || audit.selectableInText,
              true,
              "[7] Account A's read-only draft was not selectable/copyable",
            )
            assert.equal(
              audit.hasASavedTitle || audit.hasASavedContent,
              false,
              "[7] Account A's saved entries must not remain visible after session switched to B",
            )
            assert.equal(
              audit.enabledSaveButtons,
              0,
              "[7] Save button must not be enabled while showing Account A's read-only draft under Account B's session",
            )

            // Explicit reload opens Account B clean
            mock.setAuthRefreshOnAction(false)
            const reloadBtn = tab1.getByRole("button", { name: /reload/i }).first()
            if (await reloadBtn.isVisible().catch(() => false)) {
              await Promise.all([
                tab1.waitForEvent("load", { timeout: 10_000 }),
                reloadBtn.click(),
              ])
              await tab1.waitForLoadState("networkidle")
            } else {
              await tab1.reload({ waitUntil: "networkidle" })
            }
            await tab1.waitForSelector("#journal-body", { state: "visible", timeout: 15_000 })

            const tab1EntriesPanel = tab1.locator('section[aria-labelledby="journal-entries-heading"]')
            await tab1EntriesPanel.getByText("Account B Saved Entry").waitFor({ timeout: 10_000 })

            const afterReload = await tab1.evaluate(() => {
              const titleEl = document.querySelector("#journal-title")
              const bodyEl = document.querySelector("#journal-body")
              const controls = Array.from(document.querySelectorAll("textarea, input"))
              const allDomText =
                (document.body.textContent || "") + "\n" + controls.map(c => c.value || "").join("\n")
              return {
                titleValue: titleEl ? titleEl.value : null,
                bodyValue: bodyEl ? bodyEl.value : null,
                bodyEditable: Boolean(bodyEl && !bodyEl.readOnly && !bodyEl.disabled),
                allDomText,
              }
            })

            await assertNoPrivateTextInStorage(tab1, privateMarkers, "7-tab1-after-reload")
            await assertNoPrivateTextInStorage(tab2, privateMarkers, "7-tab2-after-reload")

            assert.ok(afterReload.allDomText.includes(QA_USER_B.email), "[7] Expected Account B email after explicit reload")
            assert.equal(afterReload.allDomText.includes(QA_USER.email), false, "[7] Account A email remained after reload")
            assert.equal(afterReload.titleValue, "", "[7] Account B editor title should be clean after reload")
            assert.equal(afterReload.bodyValue, "", "[7] Account B editor body should be clean after reload")
            assert.equal(afterReload.bodyEditable, true, "[7] Account B editor should be editable after reload")
            assert.equal(afterReload.allDomText.includes("QA-ACCT-A-DRAFT"), false, "[7] A draft leaked after reload into B")
            assert.equal(afterReload.allDomText.includes("Account A Unsaved Draft"), false, "[7] A draft title leaked after reload into B")
            assert.equal(afterReload.allDomText.includes("QA-ACCT-A-SAVED"), false, "[7] A saved entry leaked after reload into B")
            assert.equal(afterReload.allDomText.includes("Account A Saved Entry"), false, "[7] A saved entry title leaked after reload into B")

            const finalBEntries = mock.getEntries().filter(e => e.user_id === QA_USER_B.id)
            assert.equal(finalBEntries.length, 1, "[7] Account B must still have only its original entry")
            assert.equal(finalBEntries[0].id, entryB.id)
          } finally {
            await context.close()
          }
        },
      },

      {
        id: "8a",
        name: "Unsaved text confirmation on New entry & opening existing entry (demo journal)",
        async fn() {
          mock.reset()
          const context = await browser.newContext()
          const page = await context.newPage()
          try {
            await page.goto(`${nextServer.appOrigin}/journal?demo=1`, { waitUntil: "networkidle" })
            await page.locator('[aria-label="Demo mode"]').waitFor({ state: "visible", timeout: 10_000 })
            await page.waitForSelector("#journal-body", { state: "visible", timeout: 10_000 })

            await verifyUnsavedSwitchConfirmation({
              page,
              entryATitle: "A steadier day",
              entryBTitle: "Finding a good pace",
              label: "8a",
            })
          } finally {
            await context.close()
          }
        },
      },

      {
        id: "8b",
        name: "Unsaved text confirmation on New entry & opening existing entry (browser-only journal)",
        async fn() {
          mock.reset()
          const context = await browser.newContext()
          const page = await context.newPage()
          try {
            await page.goto(`${nextServer.appOrigin}/journal`, { waitUntil: "networkidle" })
            const startFresh = page.getByRole("button", { name: "Start fresh" })
            if (await startFresh.isVisible().catch(() => false)) {
              await startFresh.click()
            }
            await page.waitForSelector("#journal-body", { state: "visible", timeout: 10_000 })

            // Save two synthetic browser-only entries so both exist in the list
            await page.fill("#journal-title", "Browser Entry Alpha")
            await page.fill("#journal-body", "Synthetic browser entry alpha body QA-GUEST-8B-A")
            await page.getByRole("button", { name: /^Save$/ }).click()
            await page.locator('section[aria-labelledby="journal-entries-heading"]').getByText("Browser Entry Alpha", { exact: true }).waitFor({ timeout: 10_000 })

            await page.getByRole("button", { name: "New entry" }).click()
            await page.fill("#journal-title", "Browser Entry Beta")
            await page.fill("#journal-body", "Synthetic browser entry beta body QA-GUEST-8B-B")
            await page.getByRole("button", { name: /^Save$/ }).click()
            await page.locator('section[aria-labelledby="journal-entries-heading"]').getByText("Browser Entry Beta", { exact: true }).waitFor({ timeout: 10_000 })

            await page.getByRole("button", { name: "New entry" }).click()

            await verifyUnsavedSwitchConfirmation({
              page,
              entryATitle: "Browser Entry Alpha",
              entryBTitle: "Browser Entry Beta",
              label: "8b",
            })
          } finally {
            await context.close()
          }
        },
      },

      {
        id: "8c",
        name: "Unsaved text confirmation on New entry & opening existing entry (account journal)",
        async fn() {
          mock.reset()
          mock.seedEntry({
            title: "Account Entry Alpha",
            content: "Synthetic account entry alpha body QA-ACCT-8C-A",
            entryDate: "2026-10-05",
            createdAt: "2026-10-05T10:00:00.000Z",
          })
          mock.seedEntry({
            title: "Account Entry Beta",
            content: "Synthetic account entry beta body QA-ACCT-8C-B",
            entryDate: "2026-10-04",
            createdAt: "2026-10-04T10:00:00.000Z",
          })

          const context = await browser.newContext()
          const page = await context.newPage()
          try {
            await signInCloud(page, nextServer.appOrigin, QA_USER)
            await verifyUnsavedSwitchConfirmation({
              page,
              entryATitle: "Account Entry Alpha",
              entryBTitle: "Account Entry Beta",
              label: "8c",
              privateMarkers: ["QA-ACCT-8C-A", "QA-ACCT-8C-B"],
            })
          } finally {
            await context.close()
          }
        },
      },

      {
        id: "8d",
        name: "Unsaved text confirmation on New entry & opening existing entry (mobile viewport, account journal)",
        async fn() {
          mock.reset()
          mock.seedEntry({
            title: "Mobile Entry Alpha",
            content: "Synthetic mobile entry alpha body QA-MOB-8D-A",
            entryDate: "2026-10-06",
            createdAt: "2026-10-06T10:00:00.000Z",
          })
          mock.seedEntry({
            title: "Mobile Entry Beta",
            content: "Synthetic mobile entry beta body QA-MOB-8D-B",
            entryDate: "2026-10-05",
            createdAt: "2026-10-05T10:00:00.000Z",
          })

          const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
          const page = await context.newPage()
          try {
            await signInCloud(page, nextServer.appOrigin, QA_USER)
            await verifyUnsavedSwitchConfirmation({
              page,
              entryATitle: "Mobile Entry Alpha",
              entryBTitle: "Mobile Entry Beta",
              label: "8d",
              privateMarkers: ["QA-MOB-8D-A", "QA-MOB-8D-B"],
            })
          } finally {
            await context.close()
          }
        },
      },
    ]

    console.log(`Phase 2 QA regression suite (next start @ ${nextServer.appOrigin}, BUILD_ID=${fs.readFileSync(path.join(REPO_ROOT, ".next", "BUILD_ID"), "utf8").trim()})`)
    console.log("=".repeat(80))

    for (const t of tests) {
      const startedAt = Date.now()
      try {
        await t.fn()
        const ms = Date.now() - startedAt
        results.push({ id: t.id, name: t.name, status: "PASS", ms })
        console.log(`[PASS] (${t.id}) ${t.name} (${ms}ms)`)
      } catch (err) {
        const ms = Date.now() - startedAt
        const message = err instanceof Error ? err.message : String(err)
        results.push({ id: t.id, name: t.name, status: "FAIL", ms, message })
        console.log(`[FAIL] (${t.id}) ${t.name} (${ms}ms)`)
        console.log(`       Reason: ${message}`)
      }
    }

    const passed = results.filter(r => r.status === "PASS").length
    const failed = results.filter(r => r.status === "FAIL").length
    console.log("=".repeat(80))
    console.log(`Summary: ${passed} passed, ${failed} failed (total ${results.length})`)

    if (failed > 0) process.exitCode = 1
  } finally {
    process.off("SIGINT", onSignal)
    process.off("SIGTERM", onSignal)
    await cleanup()
  }
}

runTests().catch(err => {
  console.error("Fatal QA harness error:", err)
  process.exit(1)
})
