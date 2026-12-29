import { isValidElement, type ReactElement, type ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { createJournalEntry, deleteJournalEntry, updateJournalEntry } from "@/app/actions/journal"
import { AccountLinks } from "@/components/guest/account-links"
import { registerModeGuard } from "@/lib/dataStore"
import { runtimeDatabaseUrl } from "@/lib/neon/env"

// The real actions, queries and URL check run. Only the session, the driver and Next's request APIs are fake.
const mocks = vi.hoisted(() => ({ getCloudSession: vi.fn(), neon: vi.fn(), transaction: vi.fn(), revalidatePath: vi.fn() }))
vi.mock("@/lib/neon/auth", () => ({ getCloudSession: mocks.getCloudSession }))
vi.mock("@neondatabase/serverless", () => ({ neon: mocks.neon }))
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }))
vi.mock("@/lib/timezone-server", () => ({ getUserToday: async () => "2026-10-02" }))

const ANA = "11111111-1111-4111-8111-111111111111"
const BEN = "22222222-2222-4222-8222-222222222222"
const ENTRY = "33333333-3333-4333-8333-333333333333"
const APP_URL = "postgresql://mindos_app:example-pass@db.example.test/neondb?sslmode=require"
const OWNER_URL = "postgresql://neondb_owner:example-pass@db.example.test/neondb?sslmode=require"
const input = { title: "Sample", content: "A sample line", tags: ["sample"], mood: 6 }

type Query = { text: string; values: unknown[] }
const sql = (strings: TemplateStringsArray, ...values: unknown[]): Query => ({ text: strings.join("?"), values })
let queries: Query[]
const returnRows = (rows: unknown[]) => mocks.transaction.mockImplementation(async (build: (txn: typeof sql) => Query[]) => {
  queries = build(sql)
  return [[{ set_config: "" }], rows]
})

const actions = [
  ["create", (accountId: string) => createJournalEntry(accountId, input)],
  ["update", (accountId: string) => updateJournalEntry(accountId, ENTRY, input)],
  ["delete", (accountId: string) => deleteJournalEntry(accountId, ENTRY)],
] as const

let logged: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  vi.resetAllMocks()
  queries = []
  logged = vi.spyOn(console, "error").mockImplementation(() => {})
  vi.stubEnv("DATABASE_URL", APP_URL)
  mocks.getCloudSession.mockResolvedValue({ status: "signed-in", user: { id: ANA, email: "ana@example.test" } })
  mocks.neon.mockReturnValue({ transaction: mocks.transaction })
  returnRows([{ id: ENTRY }])
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe("runtime database role", () => {
  it.each([APP_URL, APP_URL.replace("postgresql:", "postgres:")])("accepts the restricted role", url => {
    vi.stubEnv("DATABASE_URL", url)
    expect(runtimeDatabaseUrl()).toBe(url)
  })

  it.each([
    ["the owner role", OWNER_URL],
    ["a similar role name", APP_URL.replace("mindos_app", "mindos_app2")],
    ["a different case", APP_URL.replace("mindos_app", "MINDOS_APP")],
    ["no role", "postgresql://db.example.test/neondb"],
    ["a role overridden in the query", `${APP_URL}&user=neondb_owner`],
    ["the role name only in the password", "postgresql://neondb_owner:mindos_app@db.example.test/neondb"],
    ["another protocol", APP_URL.replace("postgresql:", "https:")],
    ["something that isn't a URL", "mindos_app:example-pass"],
  ])("rejects %s without repeating the URL", (_case, url) => {
    vi.stubEnv("DATABASE_URL", url)
    expect(runtimeDatabaseUrl).toThrow(/^DATABASE_URL must connect as mindos_app$/)
  })

  it.each(["", undefined])("rejects a missing URL", url => {
    vi.stubEnv("DATABASE_URL", url)
    expect(runtimeDatabaseUrl).toThrow("DATABASE_URL is not set")
  })

  it.each(actions)("stops %s before the driver is created when given the owner URL", async (_name, run) => {
    vi.stubEnv("DATABASE_URL", OWNER_URL)
    expect(await run(ANA)).toMatchObject({ code: "UNAVAILABLE" })
    expect(mocks.neon).not.toHaveBeenCalled()
    expect(logged.mock.calls.flat().join(" ")).toContain("DATABASE_URL_ROLE")
    expect(logged.mock.calls.flat().join(" ")).not.toMatch(/example-pass|db\.example\.test/)
  })
})

describe.each(actions)("%s a cloud journal entry", (_name, run) => {
  it("asks for a session it may refresh, then sets the identity and queries in one transaction", async () => {
    expect(await run(ANA)).toMatchObject({ success: true })
    expect(mocks.getCloudSession).toHaveBeenCalledWith({ refresh: true })
    expect(mocks.neon).toHaveBeenCalledWith(APP_URL, expect.anything())
    expect(mocks.transaction).toHaveBeenCalledOnce()
    expect(queries).toHaveLength(2)
    expect(queries[0]).toEqual({ text: "select set_config('app.user_id', ?, true)", values: [ANA] })
    expect(queries[1].values).toContain(ANA)
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/app/journal")
  })

  it.each([
    ["nobody is signed in", { status: "signed-out" }, ANA, "SIGNED_OUT"],
    ["the session can't be checked", { status: "unavailable" }, ANA, "UNAVAILABLE"],
    ["the page belongs to another account", { status: "signed-in", user: { id: BEN, email: "ben@example.test" } }, ANA, "ACCOUNT_CHANGED"],
    ["the page names no account", { status: "signed-in", user: { id: ANA, email: "ana@example.test" } }, undefined as unknown as string, "ACCOUNT_CHANGED"],
  ])("does not touch the database when %s", async (_case, session, accountId, code) => {
    mocks.getCloudSession.mockResolvedValue(session)
    const result = await run(accountId)
    expect(result).toMatchObject({ code, error: expect.any(String) })
    expect(result).not.toHaveProperty("success")
    expect(mocks.neon).not.toHaveBeenCalled()
    expect(mocks.revalidatePath).not.toHaveBeenCalled()
  })

  it("reports a database failure without its private detail", async () => {
    mocks.transaction.mockRejectedValue(Object.assign(new Error("Failing row contains (A sample line)"), { code: "23514" }))
    const result = await run(ANA)
    expect(result).toMatchObject({ code: "UNAVAILABLE" })
    expect(JSON.stringify([result, logged.mock.calls])).not.toContain("sample line")
    expect(mocks.revalidatePath).not.toHaveBeenCalled()
  })
})

describe("rejected input", () => {
  it.each([
    ["empty text", { ...input, content: "   " }],
    ["text that is too long", { ...input, content: "a".repeat(50_001) }],
    ["a mood out of range", { ...input, mood: 11 }],
    ["no input at all", null as unknown as typeof input],
  ])("does not save %s", async (_case, bad) => {
    expect(await createJournalEntry(ANA, bad)).toMatchObject({ code: "INVALID" })
    expect(await updateJournalEntry(ANA, ENTRY, bad)).toMatchObject({ code: "INVALID" })
    expect(mocks.neon).not.toHaveBeenCalled()
  })

  it("treats a malformed entry id as not found", async () => {
    expect(await updateJournalEntry(ANA, "not-an-id", input)).toMatchObject({ code: "NOT_FOUND" })
    expect(await deleteJournalEntry(ANA, "not-an-id")).toMatchObject({ code: "NOT_FOUND" })
    expect(mocks.neon).not.toHaveBeenCalled()
  })
})

describe("no matching row", () => {
  // Braces matter: Vitest would run a returned function as cleanup
  beforeEach(() => { returnRows([]) })

  it("is a failed edit and a failed delete, and refreshes the outdated list", async () => {
    for (const result of [await updateJournalEntry(ANA, ENTRY, input), await deleteJournalEntry(ANA, ENTRY)]) {
      expect(result).toMatchObject({ code: "NOT_FOUND" })
      expect(result).not.toHaveProperty("success")
    }
    expect(mocks.revalidatePath).toHaveBeenCalledTimes(2)
  })

  it("is a failed create", async () => {
    expect(await createJournalEntry(ANA, input)).toMatchObject({ code: "UNAVAILABLE" })
  })
})

describe("leaving browser-only pages for an account", () => {
  type LinkProps = { children?: ReactNode; href?: string; prefetch?: boolean; onNavigate?: (event: { preventDefault: () => void }) => void }
  const links = () => ((AccountLinks() as ReactElement<LinkProps>).props.children as ReactNode[])
    .filter((node): node is ReactElement<LinkProps> => isValidElement(node))
  const follow = (link: ReactElement<LinkProps>) => {
    const preventDefault = vi.fn()
    link.props.onNavigate!({ preventDefault })
    return preventDefault
  }

  it("asks before unsaved text is lost, and stays when the answer is no", () => {
    const confirm = vi.fn()
    vi.stubGlobal("window", { confirm })
    let unsaved: string | null = "Your unsaved journal text"
    const unregister = registerModeGuard({ unsaved: () => unsaved })
    expect(links().map(link => [link.props.href, link.props.prefetch])).toEqual([["/login", false], ["/signup", false]])

    for (const link of links()) {
      confirm.mockReturnValue(false)
      expect(follow(link)).toHaveBeenCalledOnce()
      expect(confirm).toHaveBeenLastCalledWith("Your unsaved journal text will be lost. Continue?")
      confirm.mockReturnValue(true)
      expect(follow(link)).not.toHaveBeenCalled()
    }

    unsaved = null
    confirm.mockClear()
    expect(follow(links()[0])).not.toHaveBeenCalled()
    expect(confirm).not.toHaveBeenCalled()
    unregister()
  })
})
