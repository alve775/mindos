import { describe, expect, it } from "vitest"
import {
  ConfigError,
  formatReport,
  parseConfig,
  runIsolationSuite,
  sanitizeText,
} from "@/scripts/neon-isolation.mjs"

const USER_A = "11111111-1111-4111-8111-111111111111"
const USER_B = "22222222-2222-4222-8222-222222222222"
const SECRET_PW = "Sup3rS3cr3tPass!"
const TEST_HOST = "ep-synthetic-pooler.us-east-2.aws.neon.tech"
const TEST_DB_URL = `postgresql://mindos_app:${encodeURIComponent(SECRET_PW)}@${TEST_HOST}/neondb?sslmode=require`

function makeConfig() {
  return parseConfig({
    DATABASE_URL: TEST_DB_URL,
    NEON_TEST_USER_A: USER_A,
    NEON_TEST_USER_B: USER_B,
  })
}

function makeStubDriver(
  handler: (sql: string, params?: unknown[]) => Promise<{ rows: Array<Record<string, unknown>> }>
) {
  const executedSql: string[] = []
  let endedPools = 0

  return {
    executedSql,
    getEndedPools: () => endedPools,
    driver: {
      createPool: () => ({
        connect: async () => ({
          query: async (sql: string, params?: unknown[]) => {
            const normalized = sql.replace(/\s+/g, " ").trim()
            executedSql.push(normalized)
            return handler(normalized, params)
          },
          release: () => {},
        }),
        end: async () => {
          endedPools += 1
        },
      }),
      createHttpClient: null,
    },
  }
}

describe("neon-isolation harness config and redaction", () => {
  it("validates env inputs and rejects missing, malformed, or duplicate values", () => {
    expect(() => parseConfig({})).toThrow(ConfigError)
    expect(() =>
      parseConfig({
        DATABASE_URL: "https://example.com/not-postgres",
        NEON_TEST_USER_A: USER_A,
        NEON_TEST_USER_B: USER_B,
      })
    ).toThrow(/postgres:\/\//)
    expect(() =>
      parseConfig({
        DATABASE_URL: TEST_DB_URL,
        NEON_TEST_USER_A: "not-a-uuid",
        NEON_TEST_USER_B: USER_B,
      })
    ).toThrow(/NEON_TEST_USER_A/)
    expect(() =>
      parseConfig({
        DATABASE_URL: TEST_DB_URL,
        NEON_TEST_USER_A: USER_A.toUpperCase(),
        NEON_TEST_USER_B: USER_A.toLowerCase(),
      })
    ).toThrow(/distinct/)

    const valid = makeConfig()
    expect(valid.expectedRole).toBe("mindos_app")
    expect(valid.userA).toBe(USER_A)
    expect(valid.userB).toBe(USER_B)
  })

  it("redacts DATABASE_URL, passwords, hosts, bearer tokens, and raw UUIDs", () => {
    const config = makeConfig()
    const raw = new Error(
      `Failed ${TEST_DB_URL} host=${TEST_HOST} password=${SECRET_PW} a=${USER_A} b=${USER_B} Bearer jwt-secret`
    )
    const clean = sanitizeText(raw, config)

    expect(clean).not.toContain(TEST_DB_URL)
    expect(clean).not.toContain(SECRET_PW)
    expect(clean).not.toContain(encodeURIComponent(SECRET_PW))
    expect(clean).not.toContain(TEST_HOST)
    expect(clean).not.toContain(USER_A)
    expect(clean).not.toContain(USER_B)
    expect(clean).not.toContain("jwt-secret")
    expect(clean).toContain("<USER_A>")
    expect(clean).toContain("<USER_B>")
  })
})

describe("neon-isolation harness safety guards", () => {
  it.each([
    ["superuser", { is_superuser: true }],
    ["BYPASSRLS", { bypasses_rls: true }],
    ["CREATEROLE", { can_create_role: true }],
    ["CREATEDB", { can_create_db: true }],
    ["table owner membership", { is_table_owner_member: true }],
    ["wrong role name", { current_role: "neondb_owner" }],
    ["missing FORCE RLS", { rls_forced: false }],
    ["missing ENABLE RLS", { rls_enabled: false }],
  ])("aborts in pre-flight without writing rows or running DDL when %s", async (_label, overrides) => {
    const stub = makeStubDriver(async (sql) => {
      if (sql.includes("FROM pg_roles r")) {
        return {
          rows: [
            {
              current_role: "mindos_app",
              is_superuser: false,
              bypasses_rls: false,
              can_login: true,
              can_create_role: false,
              can_create_db: false,
              rls_enabled: true,
              rls_forced: true,
              table_owner: "neondb_owner",
              is_table_owner_member: false,
              ...overrides,
            },
          ],
        }
      }
      return { rows: [] }
    })

    const report = await runIsolationSuite(makeConfig(), stub.driver, { concurrentPairs: 1 })

    expect(report.ok).toBe(false)
    expect(report.abortedPreflight).toBe(true)
    expect(report.checks).toHaveLength(1)
    expect(report.checks[0]?.name).toBe("role-least-privilege-and-rls-flags")
    expect(stub.executedSql.some((s) => s.startsWith("INSERT"))).toBe(false)
    expect(stub.executedSql.some((s) => s.startsWith("ALTER TABLE"))).toBe(false)
    expect(stub.getEndedPools()).toBe(1)

    const rendered = formatReport(report)
    expect(rendered).not.toContain(TEST_DB_URL)
    expect(rendered).not.toContain(SECRET_PW)
    expect(rendered).not.toContain(USER_A)
  })

  it("cleans up only tracked synthetic row IDs under their owner identity when a mid-suite check fails", async () => {
    const insertedId = "99999999-9999-4999-8999-999999999999"
    const deletedCalls: Array<{ setConfigUid: string | null; params: unknown[] | undefined }> = []
    let currentTxUid: string | null = null

    const stub = makeStubDriver(async (sql, params) => {
      if (sql === "BEGIN" || sql === "COMMIT" || sql === "ROLLBACK") {
        if (sql !== "BEGIN") currentTxUid = null
        return { rows: [] }
      }
      if (sql.startsWith("SELECT set_config('app.user_id'")) {
        currentTxUid = String(params?.[0] ?? "")
        return { rows: [{ set_config: currentTxUid }] }
      }
      if (sql.includes("FROM pg_roles r")) {
        return {
          rows: [
            {
              current_role: "mindos_app",
              is_superuser: false,
              bypasses_rls: false,
              can_login: true,
              can_create_role: false,
              can_create_db: false,
              rls_enabled: true,
              rls_forced: true,
              table_owner: "neondb_owner",
              is_table_owner_member: false,
            },
          ],
        }
      }
      if (sql.includes("FROM pg_attribute a")) {
        return { rows: [] } // Triggers schema-contract failure, then own-crud runs
      }
      if (sql.startsWith("INSERT INTO public.journal_entries")) {
        return {
          rows: [{ id: insertedId, user_id: USER_A, title: "t", content: "c", mood: 6, tags: ["isolation-test"] }],
        }
      }
      if (sql.startsWith("SELECT id, content FROM public.journal_entries")) {
        // Force own-crud failure right after seed insert
        return { rows: [] }
      }
      if (sql.startsWith("DELETE FROM public.journal_entries WHERE id = $1::uuid AND user_id = $2::uuid")) {
        deletedCalls.push({ setConfigUid: currentTxUid, params })
        return { rows: [{ id: insertedId }] }
      }
      return { rows: [] }
    })

    const report = await runIsolationSuite(makeConfig(), stub.driver, { concurrentPairs: 1 })

    expect(report.ok).toBe(false)
    expect(report.cleanup).toEqual({ attempted: 1, deleted: 1, errors: [] })
    expect(deletedCalls).toEqual([{ setConfigUid: USER_A, params: [insertedId, USER_A] }])
    expect(stub.getEndedPools()).toBe(1)
  })
})
