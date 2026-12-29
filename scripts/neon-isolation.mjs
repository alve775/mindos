#!/usr/bin/env node
/**
 * Standalone opt-in Neon Postgres RLS & tenant-isolation verification harness.
 *
 * Usage:
 *   DATABASE_URL="postgresql://mindos_app:***@<host>/neondb?sslmode=require" \
 *   NEON_TEST_USER_A="<synthetic-uuid-a>" \
 *   NEON_TEST_USER_B="<synthetic-uuid-b>" \
 *   node scripts/neon-isolation.mjs
 *
 * Optional env:
 *   NEON_APP_ROLE=mindos_app   Expected runtime Postgres role (default: mindos_app)
 */

import crypto from "node:crypto"
import path from "node:path"
import { fileURLToPath } from "node:url"

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const ROLE_REGEX = /^[a-z_][a-z0-9_$-]{0,62}$/i
const DEFAULT_APP_ROLE = "mindos_app"
const SYNTHETIC_ENTRY_DATE = "2026-01-15"

const EXPECTED_COLUMNS = new Map([
  ["id", { type: "uuid", notNull: true }],
  ["user_id", { type: "uuid", notNull: true }],
  ["entry_date", { type: "date", notNull: true }],
  ["title", { type: "text", notNull: false }],
  ["content", { type: "text", notNull: true }],
  ["mood", { type: "integer", notNull: false }],
  ["tags", { type: "text[]", notNull: null }],
  ["created_at", { type: "timestamp with time zone", notNull: null }],
  ["updated_at", { type: "timestamp with time zone", notNull: null }],
])

export class ConfigError extends Error {
  /** @param {string} message */
  constructor(message) {
    super(message)
    this.name = "ConfigError"
  }
}

export class IsolationAssertionError extends Error {
  /** @param {string} message */
  constructor(message) {
    super(message)
    this.name = "IsolationAssertionError"
  }
}

/**
 * @typedef {object} HarnessConfig
 * @property {string} databaseUrl
 * @property {string} userA
 * @property {string} userB
 * @property {string} expectedRole
 * @property {string[]} secrets
 */

/**
 * @typedef {object} QueryResultLike
 * @property {Array<Record<string, unknown>>} rows
 * @property {number | null | undefined} [rowCount]
 */

/**
 * @typedef {object} PoolClientLike
 * @property {(sql: string, params?: unknown[]) => Promise<QueryResultLike>} query
 * @property {() => void} release
 */

/**
 * @typedef {object} PoolLike
 * @property {() => Promise<PoolClientLike>} connect
 * @property {() => Promise<void>} end
 */

/**
 * @typedef {(strings: TemplateStringsArray, ...values: unknown[]) => Promise<Array<Record<string, unknown>>>} TaggedSqlFn
 */

/**
 * @typedef {TaggedSqlFn & {
 *   transaction: (fn: (tx: TaggedSqlFn) => Array<Promise<Array<Record<string, unknown>>>>) => Promise<Array<Array<Record<string, unknown>>>>
 * }} NeonHttpClientLike
 */

/**
 * @typedef {object} NeonDriverLike
 * @property {(options: { connectionString: string, max?: number }) => PoolLike} createPool
 * @property {((connectionString: string) => NeonHttpClientLike) | null} [createHttpClient]
 */

/**
 * @typedef {object} CheckResult
 * @property {string} name
 * @property {boolean} passed
 * @property {number} durationMs
 * @property {string | null} error
 */

/**
 * @typedef {object} SuiteReport
 * @property {string} runId
 * @property {string} expectedRole
 * @property {boolean} ok
 * @property {boolean} abortedPreflight
 * @property {CheckResult[]} checks
 * @property {{ attempted: number, deleted: number, errors: string[] }} cleanup
 */

/** @returns {string} */
export function formatUsage() {
  return [
    "MindOS Neon RLS & Tenant-Isolation Harness (opt-in)",
    "",
    "Required environment variables:",
    "  DATABASE_URL       Limited runtime Postgres URL (non-owner, NOBYPASSRLS role, e.g. mindos_app)",
    "  NEON_TEST_USER_A   Synthetic Neon Auth user A UUID",
    "  NEON_TEST_USER_B   Synthetic Neon Auth user B UUID (must differ from NEON_TEST_USER_A)",
    "",
    "Optional environment variables:",
    `  NEON_APP_ROLE      Expected runtime Postgres role (default: ${DEFAULT_APP_ROLE})`,
    "",
    "Example:",
    '  DATABASE_URL="postgresql://mindos_app:***@<host>/neondb?sslmode=require" \\',
    '  NEON_TEST_USER_A="00000000-0000-4000-8000-000000000001" \\',
    '  NEON_TEST_USER_B="00000000-0000-4000-8000-000000000002" \\',
    "  node scripts/neon-isolation.mjs",
  ].join("\n")
}

/**
 * Validate and normalize harness configuration without echoing secrets.
 * @param {Record<string, string | undefined>} env
 * @returns {HarnessConfig}
 */
export function parseConfig(env) {
  const databaseUrl = env.DATABASE_URL?.trim() ?? ""
  const rawUserA = env.NEON_TEST_USER_A?.trim() ?? ""
  const rawUserB = env.NEON_TEST_USER_B?.trim() ?? ""
  const expectedRole = env.NEON_APP_ROLE?.trim() || DEFAULT_APP_ROLE

  const problems = []
  /** @type {URL | null} */
  let parsedUrl = null

  if (!databaseUrl) {
    problems.push("DATABASE_URL is required")
  } else {
    try {
      parsedUrl = new URL(databaseUrl)
      if (parsedUrl.protocol !== "postgres:" && parsedUrl.protocol !== "postgresql:") {
        problems.push("DATABASE_URL must use postgres:// or postgresql://")
      }
      if (!parsedUrl.hostname) problems.push("DATABASE_URL must include a hostname")
    } catch {
      problems.push("DATABASE_URL is not a valid URL")
    }
  }

  if (!UUID_REGEX.test(rawUserA)) problems.push("NEON_TEST_USER_A must be a valid UUID")
  if (!UUID_REGEX.test(rawUserB)) problems.push("NEON_TEST_USER_B must be a valid UUID")

  const userA = rawUserA.toLowerCase()
  const userB = rawUserB.toLowerCase()
  if (UUID_REGEX.test(userA) && UUID_REGEX.test(userB) && userA === userB) {
    problems.push("NEON_TEST_USER_A and NEON_TEST_USER_B must be distinct UUIDs")
  }

  if (!ROLE_REGEX.test(expectedRole)) {
    problems.push("NEON_APP_ROLE must be a valid PostgreSQL role identifier")
  }

  if (problems.length > 0) {
    throw new ConfigError(`Invalid configuration: ${problems.join("; ")}`)
  }

  const secretSet = new Set([databaseUrl])
  const addDecoded = (val) => {
    if (!val) return
    secretSet.add(val)
    try {
      secretSet.add(decodeURIComponent(val))
    } catch {
      // Ignore malformed percent-encoding
    }
  }
  if (parsedUrl) {
    addDecoded(parsedUrl.password)
    if (parsedUrl.hostname && parsedUrl.hostname !== "localhost") secretSet.add(parsedUrl.hostname)
    if (parsedUrl.username && parsedUrl.username !== expectedRole) addDecoded(parsedUrl.username)
  }

  const secrets = [...secretSet].filter((s) => s.length >= 4).sort((a, b) => b.length - a.length)
  return { databaseUrl, userA, userB, expectedRole, secrets }
}

/** @param {string} value */
function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

/**
 * Redact connection strings, passwords, hostnames, bearer tokens, and test UUIDs.
 * @param {unknown} input
 * @param {{ secrets?: string[], userA?: string, userB?: string }} [context]
 * @returns {string}
 */
export function sanitizeText(input, context = {}) {
  let raw = ""
  if (input instanceof Error) {
    const code = getPgCode(input)
    raw = `${code ? `[PG:${code}] ` : ""}${input.message}`
  } else {
    raw = typeof input === "string" ? input : String(input)
  }

  let out = raw
    .replace(/postgres(?:ql)?:\/\/[^\s'"]+/gi, "[REDACTED_DB_URL]")
    .replace(/(password|passwd|pwd|secret|token|apikey|api_key)\s*[:=]\s*[^\s,;'"&]+/gi, "$1=[REDACTED]")
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [REDACTED]")

  for (const secret of context.secrets ?? []) {
    if (secret) out = out.split(secret).join("[REDACTED]")
  }
  if (context.userA) out = out.replace(new RegExp(escapeRegExp(context.userA), "gi"), "<USER_A>")
  if (context.userB) out = out.replace(new RegExp(escapeRegExp(context.userB), "gi"), "<USER_B>")

  return out.replace(/[\r\n]+/g, " ").trim()
}

/** @param {unknown} condition @param {string} message */
function assert(condition, message) {
  if (!condition) throw new IsolationAssertionError(message)
}

/** @param {unknown} err @returns {string | null} */
function getPgCode(err) {
  return err && typeof err === "object" && "code" in err && typeof err.code === "string" ? err.code : null
}

/**
 * Expect an async operation to reject with one of the allowed PostgreSQL SQLSTATE codes.
 * @param {() => Promise<unknown>} fn
 * @param {string[]} allowedCodes
 * @param {string} label
 */
async function expectPgError(fn, allowedCodes, label) {
  let caught = null
  try {
    await fn()
  } catch (err) {
    caught = err
  }
  assert(caught !== null, `${label} unexpectedly succeeded`)
  const code = getPgCode(caught)
  assert(
    code !== null && allowedCodes.includes(code),
    `${label} expected PG ${allowedCodes.join("/")}, got ${code ?? "unknown"}`
  )
}

/**
 * Expect a query to return 0 rows or reject with an allowed PostgreSQL SQLSTATE code.
 * @param {() => Promise<QueryResultLike>} fn
 * @param {string[]} allowedCodes
 * @param {string} label
 * @param {(row: Record<string, unknown>) => void} [onUnexpectedRow]
 */
async function expectZeroOrPgError(fn, allowedCodes, label, onUnexpectedRow) {
  try {
    const res = await fn()
    if (res.rows.length > 0 && onUnexpectedRow) onUnexpectedRow(res.rows[0])
    assert(res.rows.length === 0, `${label} unexpectedly affected/returned ${res.rows.length} row(s)`)
  } catch (err) {
    if (err instanceof IsolationAssertionError) throw err
    const code = getPgCode(err)
    if (!code || !allowedCodes.includes(code)) throw err
  }
}

/**
 * Run a callback inside one transaction, optionally setting transaction-local `app.user_id`.
 * @template T
 * @param {PoolLike} pool
 * @param {string | null | undefined} userId
 * @param {(client: PoolClientLike) => Promise<T>} fn
 * @param {{ alwaysRollback?: boolean }} [options]
 * @returns {Promise<T>}
 */
async function withTransaction(pool, userId, fn, options = {}) {
  const client = await pool.connect()
  let begun = false
  try {
    await client.query("BEGIN")
    begun = true
    if (userId !== null && userId !== undefined) {
      await client.query("SELECT set_config('app.user_id', $1, true)", [userId])
    }
    const result = await fn(client)
    await client.query(options.alwaysRollback ? "ROLLBACK" : "COMMIT")
    begun = false
    return result
  } catch (err) {
    if (begun) {
      try {
        await client.query("ROLLBACK")
      } catch {
        // Surface the primary error
      }
    }
    throw err
  } finally {
    client.release()
  }
}

/** Track synthetic row IDs created during this run so cleanup deletes ONLY those exact rows. */
function createRowTracker() {
  /** @type {Map<string, Set<string>>} */
  const byUser = new Map()

  return {
    /** @param {string} userId @param {string} rowId */
    track(userId, rowId) {
      if (!rowId) return
      let ids = byUser.get(userId)
      if (!ids) {
        ids = new Set()
        byUser.set(userId, ids)
      }
      ids.add(rowId)
    },
    /** @param {string} userId @param {string} rowId */
    untrack(userId, rowId) {
      byUser.get(userId)?.delete(rowId)
    },
    /** @param {PoolLike} pool @param {HarnessConfig} config */
    async cleanupAll(pool, config) {
      let attempted = 0
      let deleted = 0
      /** @type {string[]} */
      const errors = []

      for (const [ownerId, ids] of byUser.entries()) {
        for (const rowId of ids) {
          attempted += 1
          try {
            const res = await withTransaction(pool, ownerId, (client) =>
              client.query(
                "DELETE FROM public.journal_entries WHERE id = $1::uuid AND user_id = $2::uuid RETURNING id",
                [rowId, ownerId]
              )
            )
            deleted += res.rows.length
          } catch (err) {
            errors.push(`cleanup failed for tracked row: ${sanitizeText(err, config)}`)
          }
        }
      }
      return { attempted, deleted, errors }
    },
  }
}

/** Load installed `@neondatabase/serverless` dynamically. @returns {Promise<NeonDriverLike>} */
export async function loadNeonDriver() {
  let mod
  try {
    mod = await import("@neondatabase/serverless")
  } catch (err) {
    throw new ConfigError(`Could not load @neondatabase/serverless: ${sanitizeText(err)}`)
  }

  const { Pool, neon, neonConfig } = mod
  if (typeof Pool !== "function") {
    throw new ConfigError("@neondatabase/serverless did not export Pool")
  }
  if (neonConfig && !neonConfig.webSocketConstructor && typeof globalThis.WebSocket === "function") {
    neonConfig.webSocketConstructor = globalThis.WebSocket
  }

  return {
    createPool: (options) => {
      const pool = new Pool(options)
      if (typeof pool.on === "function") pool.on("error", () => {})
      return pool
    },
    createHttpClient: typeof neon === "function" ? (connectionString) => neon(connectionString) : null,
  }
}

/**
 * Insert a synthetic journal entry and immediately register it for cleanup.
 * @param {PoolClientLike} client
 * @param {ReturnType<typeof createRowTracker>} tracker
 * @param {{ userId: string, runId: string, label: string, mood?: number }} fixture
 */
async function insertSyntheticEntry(client, tracker, fixture) {
  const title = `Synthetic isolation ${fixture.runId.slice(0, 8)} (${fixture.label})`
  const content = `Synthetic fixture [mindos-isolation:${fixture.runId}] (${fixture.label})`
  const mood = fixture.mood ?? 5
  const tags = ["isolation-test"]

  const res = await client.query(
    `INSERT INTO public.journal_entries (user_id, entry_date, title, content, mood, tags)
     VALUES ($1::uuid, $2::date, $3::text, $4::text, $5::int, $6::text[])
     RETURNING id, user_id, title, content, mood, tags`,
    [fixture.userId, SYNTHETIC_ENTRY_DATE, title, content, mood, tags]
  )

  const row = res.rows[0]
  if (row && typeof row.id === "string") {
    tracker.track(typeof row.user_id === "string" ? row.user_id.toLowerCase() : fixture.userId, row.id)
  }
  return { row, content }
}

/**
 * Execute the full RLS & isolation regression suite against a Neon/Postgres driver.
 * @param {HarnessConfig} config
 * @param {NeonDriverLike} driver
 * @param {{ runId?: string, concurrentPairs?: number }} [options]
 * @returns {Promise<SuiteReport>}
 */
export async function runIsolationSuite(config, driver, options = {}) {
  const runId = options.runId ?? crypto.randomUUID()
  const concurrentPairs = options.concurrentPairs ?? 6
  const tracker = createRowTracker()
  /** @type {CheckResult[]} */
  const checks = []
  let abortedPreflight = false

  const mainPool = driver.createPool({ connectionString: config.databaseUrl, max: 6 })
  /** @type {PoolLike | null} */
  let singlePool = null

  /** @param {string} name @param {() => Promise<void>} fn */
  async function runCheck(name, fn) {
    const start = Date.now()
    try {
      await fn()
      checks.push({ name, passed: true, durationMs: Date.now() - start, error: null })
      return true
    } catch (err) {
      checks.push({ name, passed: false, durationMs: Date.now() - start, error: sanitizeText(err, config) })
      return false
    }
  }

  /** @type {string | null} */
  let rowA = null
  /** @type {string | null} */
  let rowB = null
  let expectedContentA = ""
  let expectedContentB = ""
  /** @type {{ attempted: number, deleted: number, errors: string[] }} */
  let cleanup = { attempted: 0, deleted: 0, errors: [] }

  try {
    // 1. Pre-flight least-privilege & RLS metadata (strictly read-only; aborts before any writes)
    const preflightOk = await runCheck("role-least-privilege-and-rls-flags", async () => {
      const res = await withTransaction(mainPool, null, (client) =>
        client.query(
          `SELECT
             current_user AS current_role,
             r.rolsuper AS is_superuser,
             r.rolbypassrls AS bypasses_rls,
             r.rolcanlogin AS can_login,
             r.rolcreaterole AS can_create_role,
             r.rolcreatedb AS can_create_db,
             c.relrowsecurity AS rls_enabled,
             c.relforcerowsecurity AS rls_forced,
             pg_get_userbyid(c.relowner) AS table_owner,
             pg_has_role(current_user, c.relowner, 'MEMBER') AS is_table_owner_member
           FROM pg_roles r
           JOIN pg_class c ON c.relname = 'journal_entries'
           JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = 'public'
           WHERE r.rolname = current_user`
        )
      )

      assert(
        res.rows.length === 1,
        "public.journal_entries table not found or runtime role metadata unavailable (apply migrations/neon/001_journal.sql)"
      )
      const meta = res.rows[0]
      assert(
        meta.current_role === config.expectedRole,
        `Expected runtime role "${config.expectedRole}", connected as "${String(meta.current_role)}"`
      )
      assert(meta.can_login === true, "Runtime role must have LOGIN privilege")
      assert(meta.is_superuser === false, "Refusing to run with superuser credentials")
      assert(meta.bypasses_rls === false, "Runtime role must be NOBYPASSRLS")
      assert(meta.can_create_role === false, "Runtime role must be NOCREATEROLE")
      assert(meta.can_create_db === false, "Runtime role must be NOCREATEDB")
      assert(
        meta.current_role !== meta.table_owner && meta.is_table_owner_member === false,
        "Runtime role must not own public.journal_entries or inherit from its owner role"
      )
      assert(meta.rls_enabled === true, "public.journal_entries must have ENABLE ROW LEVEL SECURITY")
      assert(meta.rls_forced === true, "public.journal_entries must have FORCE ROW LEVEL SECURITY")
    })

    if (!preflightOk) {
      abortedPreflight = true
    } else {
      // 2. Schema column contract
      await runCheck("schema-contract", async () => {
        const res = await withTransaction(mainPool, null, (client) =>
          client.query(
            `SELECT a.attname AS column_name, format_type(a.atttypid, a.atttypmod) AS data_type, a.attnotnull AS not_null
             FROM pg_attribute a
             JOIN pg_class c ON c.oid = a.attrelid
             JOIN pg_namespace n ON n.oid = c.relnamespace
             WHERE n.nspname = 'public' AND c.relname = 'journal_entries' AND a.attnum > 0 AND NOT a.attisdropped`
          )
        )
        const found = new Map(
          res.rows.map((r) => [String(r.column_name), { type: String(r.data_type), notNull: Boolean(r.not_null) }])
        )
        for (const [col, spec] of EXPECTED_COLUMNS.entries()) {
          const actual = found.get(col)
          assert(actual, `Missing required column public.journal_entries.${col}`)
          assert(actual.type === spec.type, `Column ${col} has type "${actual.type}", expected "${spec.type}"`)
          if (spec.notNull !== null) {
            assert(actual.notNull === spec.notNull, `Column ${col} not_null=${actual.notNull}, expected ${spec.notNull}`)
          }
        }
      })

      // 3. Own CRUD for both User A and User B
      await runCheck("own-crud-user-a-and-user-b", async () => {
        for (const { label, userId } of [
          { label: "userA", userId: config.userA },
          { label: "userB", userId: config.userB },
        ]) {
          const created = await withTransaction(mainPool, userId, (client) =>
            insertSyntheticEntry(client, tracker, { userId, runId, label: `${label}-seed`, mood: 6 })
          )
          assert(created.row && typeof created.row.id === "string", `${label} INSERT did not return an id`)
          assert(String(created.row.user_id).toLowerCase() === userId, `${label} INSERT returned unexpected user_id`)
          const seedId = created.row.id

          const readRes = await withTransaction(mainPool, userId, (client) =>
            client.query("SELECT id, content FROM public.journal_entries WHERE id = $1::uuid", [seedId])
          )
          assert(readRes.rows.length === 1 && readRes.rows[0].content === created.content, `${label} READ failed`)

          const updatedContent = `Synthetic updated [mindos-isolation:${runId}] (${label}-seed)`
          const updateRes = await withTransaction(mainPool, userId, (client) =>
            client.query(
              "UPDATE public.journal_entries SET content = $2::text, mood = $3::int WHERE id = $1::uuid RETURNING id, content, mood",
              [seedId, updatedContent, 8]
            )
          )
          assert(
            updateRes.rows.length === 1 &&
              updateRes.rows[0].content === updatedContent &&
              Number(updateRes.rows[0].mood) === 8,
            `${label} UPDATE failed`
          )

          const ephemeral = await withTransaction(mainPool, userId, (client) =>
            insertSyntheticEntry(client, tracker, { userId, runId, label: `${label}-ephemeral`, mood: 4 })
          )
          assert(ephemeral.row && typeof ephemeral.row.id === "string", `${label} ephemeral INSERT failed`)
          const delRes = await withTransaction(mainPool, userId, (client) =>
            client.query("DELETE FROM public.journal_entries WHERE id = $1::uuid RETURNING id", [ephemeral.row.id])
          )
          assert(delRes.rows.length === 1, `${label} DELETE of own row failed`)
          tracker.untrack(userId, ephemeral.row.id)

          const postDel = await withTransaction(mainPool, userId, (client) =>
            client.query("SELECT id FROM public.journal_entries WHERE id = $1::uuid", [ephemeral.row.id])
          )
          assert(postDel.rows.length === 0, `${label} deleted row is still readable`)

          if (label === "userA") {
            rowA = seedId
            expectedContentA = updatedContent
          } else {
            rowB = seedId
            expectedContentB = updatedContent
          }
        }
      })

      if (!rowA || !rowB) {
        throw new IsolationAssertionError("Seed rows were not created; skipping dependent isolation checks")
      }
      const seedRowA = rowA
      const seedRowB = rowB

      // 4. Anonymous / unset / empty / invalid app.user_id denial
      await runCheck("anonymous-and-unset-denied", async () => {
        for (const { label, uid, allow22P02OnSelect } of [
          { label: "unset", uid: null, allow22P02OnSelect: false },
          { label: "empty ('')", uid: "", allow22P02OnSelect: false },
          { label: "invalid UUID", uid: "not-a-valid-uuid", allow22P02OnSelect: true },
        ]) {
          try {
            const sel = await withTransaction(mainPool, uid, (client) =>
              client.query("SELECT id FROM public.journal_entries WHERE id IN ($1::uuid, $2::uuid)", [
                seedRowA,
                seedRowB,
              ])
            )
            assert(sel.rows.length === 0, `${label} app.user_id leaked ${sel.rows.length} row(s)`)
          } catch (err) {
            if (err instanceof IsolationAssertionError) throw err
            const code = getPgCode(err)
            if (allow22P02OnSelect && (code === "22P02" || code === "42501")) {
              // Fail-closed for invalid non-UUID value
            } else if (!allow22P02OnSelect && code === "22P02") {
              throw new IsolationAssertionError(
                `${label} app.user_id threw PG 22P02 on SELECT; use nullif(current_setting('app.user_id', true), '')::uuid`
              )
            } else {
              throw err
            }
          }

          await expectPgError(
            () =>
              withTransaction(mainPool, uid, (client) =>
                insertSyntheticEntry(client, tracker, { userId: config.userA, runId, label: `illegal-${label}` })
              ),
            ["42501", "22P02"],
            `${label} INSERT`
          )

          await expectZeroOrPgError(
            () =>
              withTransaction(mainPool, uid, (client) =>
                client.query("UPDATE public.journal_entries SET content = $2::text WHERE id = $1::uuid RETURNING id", [
                  seedRowA,
                  `tampered-${label}`,
                ])
              ),
            ["42501", "22P02"],
            `${label} UPDATE`
          )

          await expectZeroOrPgError(
            () =>
              withTransaction(mainPool, uid, (client) =>
                client.query("DELETE FROM public.journal_entries WHERE id = $1::uuid RETURNING id", [seedRowA])
              ),
            ["42501", "22P02"],
            `${label} DELETE`
          )
        }

        const unsetCount = await withTransaction(mainPool, null, (client) =>
          client.query("SELECT count(*)::int AS cnt FROM public.journal_entries")
        )
        assert(Number(unsetCount.rows[0]?.cnt ?? -1) === 0, "Unset app.user_id full-table count was non-zero")

        const intactA = await withTransaction(mainPool, config.userA, (client) =>
          client.query("SELECT id, content FROM public.journal_entries WHERE id = $1::uuid", [seedRowA])
        )
        assert(
          intactA.rows.length === 1 && intactA.rows[0].content === expectedContentA,
          "userA seed row was modified or missing after anonymous/unset attempts"
        )
      })

      // 5. Forged owner INSERT denied both ways
      await runCheck("forged-owner-insert-denied", async () => {
        const pairs = [
          { actorLabel: "userA", actorId: config.userA, forgedId: config.userB, targetLabel: "userB" },
          { actorLabel: "userB", actorId: config.userB, forgedId: config.userA, targetLabel: "userA" },
          { actorLabel: "userA", actorId: config.userA, forgedId: crypto.randomUUID(), targetLabel: "random-uuid" },
          { actorLabel: "userB", actorId: config.userB, forgedId: crypto.randomUUID(), targetLabel: "random-uuid" },
        ]
        for (const p of pairs) {
          await expectPgError(
            () =>
              withTransaction(mainPool, p.actorId, (client) =>
                insertSyntheticEntry(client, tracker, {
                  userId: p.forgedId,
                  runId,
                  label: `forged-${p.actorLabel}-as-${p.targetLabel}`,
                })
              ),
            ["42501"],
            `Forged INSERT (${p.actorLabel} -> ${p.targetLabel})`
          )
        }
      })

      // 6. Ownership transfer via UPDATE denied both ways (column GRANT or RLS WITH CHECK -> 42501)
      await runCheck("ownership-transfer-update-denied", async () => {
        const transfers = [
          {
            actorLabel: "userA",
            actorId: config.userA,
            ownRowId: seedRowA,
            otherLabel: "userB",
            otherId: config.userB,
            expectedContent: expectedContentA,
          },
          {
            actorLabel: "userB",
            actorId: config.userB,
            ownRowId: seedRowB,
            otherLabel: "userA",
            otherId: config.userA,
            expectedContent: expectedContentB,
          },
        ]
        for (const t of transfers) {
          await expectPgError(
            () =>
              withTransaction(mainPool, t.actorId, async (client) => {
                const res = await client.query(
                  "UPDATE public.journal_entries SET user_id = $2::uuid, content = $3::text WHERE id = $1::uuid RETURNING id, user_id",
                  [t.ownRowId, t.otherId, "hijacked-transfer"]
                )
                if (res.rows.length > 0) tracker.track(t.otherId, t.ownRowId)
              }),
            ["42501"],
            `Ownership transfer UPDATE (${t.actorLabel} -> ${t.otherLabel})`
          )

          const ownerCheck = await withTransaction(mainPool, t.actorId, (client) =>
            client.query("SELECT id, user_id, content FROM public.journal_entries WHERE id = $1::uuid", [t.ownRowId])
          )
          assert(
            ownerCheck.rows.length === 1 &&
              String(ownerCheck.rows[0].user_id).toLowerCase() === t.actorId &&
              ownerCheck.rows[0].content === t.expectedContent,
            `${t.actorLabel} row altered after failed ownership transfer`
          )

          const otherCheck = await withTransaction(mainPool, t.otherId, (client) =>
            client.query("SELECT id FROM public.journal_entries WHERE id = $1::uuid", [t.ownRowId])
          )
          assert(otherCheck.rows.length === 0, `${t.otherLabel} saw ${t.actorLabel}'s row after transfer attempt`)
        }
      })

      // 7. Cross-tenant SELECT / UPDATE / DELETE denied both ways
      await runCheck("cross-tenant-isolation-both-ways", async () => {
        const cases = [
          {
            actorLabel: "userA",
            actorId: config.userA,
            ownRowId: seedRowA,
            targetLabel: "userB",
            targetId: config.userB,
            targetRowId: seedRowB,
            targetExpectedContent: expectedContentB,
          },
          {
            actorLabel: "userB",
            actorId: config.userB,
            ownRowId: seedRowB,
            targetLabel: "userA",
            targetId: config.userA,
            targetRowId: seedRowA,
            targetExpectedContent: expectedContentA,
          },
        ]

        for (const c of cases) {
          await withTransaction(mainPool, c.actorId, async (client) => {
            const directRead = await client.query(
              "SELECT id FROM public.journal_entries WHERE id = $1::uuid",
              [c.targetRowId]
            )
            assert(directRead.rows.length === 0, `${c.actorLabel} read ${c.targetLabel}'s row by ID`)

            const multiRead = await client.query(
              "SELECT id, user_id FROM public.journal_entries WHERE id IN ($1::uuid, $2::uuid)",
              [c.ownRowId, c.targetRowId]
            )
            assert(
              multiRead.rows.length === 1 &&
                multiRead.rows[0].id === c.ownRowId &&
                String(multiRead.rows[0].user_id).toLowerCase() === c.actorId,
              `${c.actorLabel} IN-query returned unexpected rows`
            )

            const foreignCount = await client.query(
              "SELECT count(*)::int AS cnt FROM public.journal_entries WHERE user_id <> $1::uuid",
              [c.actorId]
            )
            assert(Number(foreignCount.rows[0]?.cnt ?? -1) === 0, `${c.actorLabel} saw foreign rows`)

            const crossUpdate = await client.query(
              "UPDATE public.journal_entries SET content = $2::text WHERE id = $1::uuid RETURNING id",
              [c.targetRowId, `tampered-by-${c.actorLabel}`]
            )
            assert(crossUpdate.rows.length === 0, `${c.actorLabel} updated ${c.targetLabel}'s row`)

            const crossDelete = await client.query(
              "DELETE FROM public.journal_entries WHERE id = $1::uuid RETURNING id",
              [c.targetRowId]
            )
            assert(crossDelete.rows.length === 0, `${c.actorLabel} deleted ${c.targetLabel}'s row`)
          })

          // Separate transaction: column-level GRANT on journal_entries denies user_id UPDATE with PG 42501
          await expectZeroOrPgError(
            () =>
              withTransaction(mainPool, c.actorId, (client) =>
                client.query(
                  "UPDATE public.journal_entries SET user_id = $2::uuid WHERE id = $1::uuid RETURNING id",
                  [c.targetRowId, c.actorId]
                )
              ),
            ["42501"],
            `Cross steal UPDATE (${c.actorLabel} -> ${c.targetLabel})`,
            () => tracker.track(c.actorId, c.targetRowId)
          )

          const intact = await withTransaction(mainPool, c.targetId, (client) =>
            client.query("SELECT id, content FROM public.journal_entries WHERE id = $1::uuid", [c.targetRowId])
          )
          assert(
            intact.rows.length === 1 && intact.rows[0].content === c.targetExpectedContent,
            `${c.targetLabel}'s row was altered or missing after cross-tenant attempts by ${c.actorLabel}`
          )
        }
      })

      // 8. Pooled connection identity leakage (forced single-connection reuse with max: 1)
      await runCheck("pooled-identity-leakage", async () => {
        singlePool = driver.createPool({ connectionString: config.databaseUrl, max: 1 })

        const assertNoLeakedIdentity = async (phaseLabel) => {
          const res = await withTransaction(singlePool, null, async (client) => {
            const setting = await client.query("SELECT current_setting('app.user_id', true) AS uid")
            const rows = await client.query(
              "SELECT id FROM public.journal_entries WHERE id IN ($1::uuid, $2::uuid)",
              [seedRowA, seedRowB]
            )
            return { uid: setting.rows[0]?.uid ?? null, rowCount: rows.rows.length }
          })
          assert(res.uid === null || res.uid === "", `Pooled identity leak (${phaseLabel}): app.user_id persisted`)
          assert(res.rowCount === 0, `Pooled identity leak (${phaseLabel}): unset query returned ${res.rowCount} row(s)`)
        }

        // Post-COMMIT userA -> unset -> userB -> unset
        await withTransaction(singlePool, config.userA, async (client) => {
          const seen = await client.query("SELECT id FROM public.journal_entries WHERE id = $1::uuid", [seedRowA])
          assert(seen.rows.length === 1, "Single-pool userA read failed")
        })
        await assertNoLeakedIdentity("post-COMMIT userA")

        await withTransaction(singlePool, config.userB, async (client) => {
          const seen = await client.query(
            "SELECT id FROM public.journal_entries WHERE id IN ($1::uuid, $2::uuid)",
            [seedRowA, seedRowB]
          )
          assert(seen.rows.length === 1 && seen.rows[0].id === seedRowB, "Single-pool userB saw wrong rows")
        })
        await assertNoLeakedIdentity("post-COMMIT userB")

        // Post-ROLLBACK
        await withTransaction(
          singlePool,
          config.userA,
          async (client) => {
            const seen = await client.query("SELECT id FROM public.journal_entries WHERE id = $1::uuid", [seedRowA])
            assert(seen.rows.length === 1, "Single-pool pre-rollback read failed")
          },
          { alwaysRollback: true }
        )
        await assertNoLeakedIdentity("post-ROLLBACK userA")

        // Post-error ROLLBACK
        await expectPgError(
          () =>
            withTransaction(singlePool, config.userA, (client) =>
              insertSyntheticEntry(client, tracker, { userId: config.userB, runId, label: "pool-error-rollback" })
            ),
          ["42501"],
          "Single-pool error-rollback probe"
        )
        await assertNoLeakedIdentity("post-error-ROLLBACK userA")

        // Autocommit non-persistence: set_config(..., true) outside BEGIN must NOT persist to next statement
        const rawClient = await singlePool.connect()
        try {
          await rawClient.query("SELECT set_config('app.user_id', $1, true)", [config.userA])
          const setting = await rawClient.query("SELECT current_setting('app.user_id', true) AS uid")
          const uid = setting.rows[0]?.uid ?? null
          assert(uid === null || uid === "", "Autocommit set_config(..., true) persisted to next statement")
          const leaked = await rawClient.query("SELECT id FROM public.journal_entries WHERE id = $1::uuid", [seedRowA])
          assert(leaked.rows.length === 0, "Autocommit set_config(..., true) leaked userA row to next statement")
        } finally {
          rawClient.release()
        }
      })

      // 9. Concurrent overlapping transactions under shared pool contention
      await runCheck("concurrent-transactions-under-pool", async () => {
        const runTenantTx = (label, userId, ownSeedId, otherSeedId, idx) =>
          withTransaction(mainPool, userId, async (client) => {
            const before = await client.query(
              "SELECT id FROM public.journal_entries WHERE id IN ($1::uuid, $2::uuid)",
              [seedRowA, seedRowB]
            )
            assert(before.rows.length === 1 && before.rows[0].id === ownSeedId, `Concurrent ${label}#${idx} initial read failed`)

            await client.query("SELECT pg_sleep(0.015)")

            const temp = await insertSyntheticEntry(client, tracker, { userId, runId, label: `concurrent-${label}-${idx}` })
            assert(temp.row && typeof temp.row.id === "string", `Concurrent ${label}#${idx} insert failed`)
            const tempId = temp.row.id

            const upd = await client.query(
              "UPDATE public.journal_entries SET mood = $2::int WHERE id = $1::uuid RETURNING id, mood",
              [tempId, 9]
            )
            assert(upd.rows.length === 1 && Number(upd.rows[0].mood) === 9, `Concurrent ${label}#${idx} update failed`)

            const after = await client.query(
              "SELECT id, user_id FROM public.journal_entries WHERE id IN ($1::uuid, $2::uuid, $3::uuid)",
              [seedRowA, seedRowB, tempId]
            )
            const seenIds = new Set(after.rows.map((r) => String(r.id)))
            assert(
              after.rows.length === 2 &&
                seenIds.has(ownSeedId) &&
                seenIds.has(tempId) &&
                !seenIds.has(otherSeedId) &&
                after.rows.every((r) => String(r.user_id).toLowerCase() === userId),
              `Concurrent ${label}#${idx} observed cross-tenant contamination`
            )

            const del = await client.query(
              "DELETE FROM public.journal_entries WHERE id = $1::uuid RETURNING id",
              [tempId]
            )
            assert(del.rows.length === 1, `Concurrent ${label}#${idx} delete failed`)
            tracker.untrack(userId, tempId)
          })

        const tasks = []
        for (let i = 0; i < concurrentPairs; i += 1) {
          tasks.push(runTenantTx("userA", config.userA, seedRowA, seedRowB, i))
          tasks.push(runTenantTx("userB", config.userB, seedRowB, seedRowA, i))
          tasks.push(
            withTransaction(mainPool, null, async (client) => {
              const before = await client.query(
                "SELECT id FROM public.journal_entries WHERE id IN ($1::uuid, $2::uuid)",
                [seedRowA, seedRowB]
              )
              assert(before.rows.length === 0, `Concurrent unset#${i} leaked rows before sleep`)
              await client.query("SELECT pg_sleep(0.015)")
              const after = await client.query(
                "SELECT id FROM public.journal_entries WHERE id IN ($1::uuid, $2::uuid)",
                [seedRowA, seedRowB]
              )
              assert(after.rows.length === 0, `Concurrent unset#${i} leaked rows after sleep`)
            })
          )
        }
        await Promise.all(tasks)

        // Post-burst sweep across pooled connections
        await Promise.all(
          Array.from({ length: 6 }, () =>
            withTransaction(mainPool, null, async (client) => {
              const setting = await client.query("SELECT current_setting('app.user_id', true) AS uid")
              const uid = setting.rows[0]?.uid ?? null
              assert(uid === null || uid === "", "Post-burst pool sweep found lingering app.user_id")
              const leaked = await client.query(
                "SELECT id FROM public.journal_entries WHERE id IN ($1::uuid, $2::uuid)",
                [seedRowA, seedRowB]
              )
              assert(leaked.rows.length === 0, "Post-burst pool sweep leaked rows")
            })
          )
        )
      })

      // 10. Serverless HTTP sql.transaction(...) check (when provided by driver)
      if (typeof driver.createHttpClient === "function") {
        await runCheck("serverless-http-transaction-isolation", async () => {
          const sql = driver.createHttpClient(config.databaseUrl)

          for (const { label, userId, expectedRow } of [
            { label: "userA", userId: config.userA, expectedRow: seedRowA },
            { label: "userB", userId: config.userB, expectedRow: seedRowB },
          ]) {
            const [, rows] = await sql.transaction((tx) => [
              tx`SELECT set_config('app.user_id', ${userId}, true)`,
              tx`SELECT id, user_id FROM public.journal_entries WHERE id IN (${seedRowA}::uuid, ${seedRowB}::uuid)`,
            ])
            assert(
              rows.length === 1 &&
                rows[0].id === expectedRow &&
                String(rows[0].user_id).toLowerCase() === userId,
              `HTTP transaction for ${label} returned unexpected rows`
            )
          }

          const rowsUnset = await sql`SELECT id FROM public.journal_entries WHERE id IN (${seedRowA}::uuid, ${seedRowB}::uuid)`
          assert(rowsUnset.length === 0, `Unset HTTP query leaked ${rowsUnset.length} row(s)`)

          await expectPgError(
            async () => {
              const [, inserted] = await sql.transaction((tx) => [
                tx`SELECT set_config('app.user_id', ${config.userA}, true)`,
                tx`INSERT INTO public.journal_entries (user_id, entry_date, title, content, mood, tags)
                   VALUES (${config.userB}::uuid, ${SYNTHETIC_ENTRY_DATE}::date, ${"http-forged"}, ${`Synthetic fixture [mindos-isolation:${runId}] (http-forged)`}, ${5}, ARRAY['isolation-test']::text[])
                   RETURNING id`,
              ])
              if (inserted?.[0] && typeof inserted[0].id === "string") {
                tracker.track(config.userB, inserted[0].id)
              }
            },
            ["42501"],
            "HTTP forged owner INSERT"
          )
        })
      }
    }
  } catch (err) {
    checks.push({
      name: "suite-execution",
      passed: false,
      durationMs: 0,
      error: sanitizeText(err, config),
    })
  } finally {
    if (singlePool) {
      try {
        await singlePool.end()
      } catch {
        // Ignore close errors
      }
    }
    cleanup = await tracker.cleanupAll(mainPool, config)
    try {
      await mainPool.end()
    } catch {
      // Ignore close errors
    }
  }

  const ok = checks.length > 0 && checks.every((c) => c.passed) && cleanup.errors.length === 0
  return { runId, expectedRole: config.expectedRole, ok, abortedPreflight, checks, cleanup }
}

/**
 * Render a sanitized human-readable report.
 * @param {SuiteReport} report
 * @returns {string}
 */
export function formatReport(report) {
  const lines = [
    "MindOS Neon RLS & Isolation Verification Harness",
    `Run tag: ${report.runId.slice(0, 8)} | Expected role: ${report.expectedRole}`,
  ]
  for (const check of report.checks) {
    lines.push(`  [${check.passed ? "PASS" : "FAIL"}] ${check.name} (${check.durationMs}ms)`)
    if (check.error) lines.push(`         ${check.error}`)
  }
  if (report.abortedPreflight) {
    lines.push("Aborted after pre-flight role/RLS check failed; no synthetic rows were written.")
  }
  lines.push(
    `Cleanup: deleted ${report.cleanup.deleted}/${report.cleanup.attempted} tracked synthetic row(s), ${report.cleanup.errors.length} error(s)`
  )
  for (const err of report.cleanup.errors) lines.push(`  [CLEANUP ERROR] ${err}`)
  const passedCount = report.checks.filter((c) => c.passed).length
  lines.push(`Result: ${passedCount}/${report.checks.length} checks passed (${report.ok ? "OK" : "FAILED"})`)
  return lines.join("\n")
}

async function main() {
  if (process.argv.includes("--help") || process.argv.includes("-h")) {
    console.log(formatUsage())
    process.exit(0)
  }

  const [major, minor] = process.versions.node.split(".").map(Number)
  if (major < 22 || (major === 22 && minor < 12)) {
    console.error(`Node.js 22.12+ is required (detected ${process.versions.node}).`)
    process.exit(2)
  }

  let config
  try {
    config = parseConfig(process.env)
  } catch (err) {
    console.error(sanitizeText(err))
    console.error("")
    console.error(formatUsage())
    process.exit(2)
  }

  let driver
  try {
    driver = await loadNeonDriver()
  } catch (err) {
    console.error(sanitizeText(err, config))
    process.exit(2)
  }

  const report = await runIsolationSuite(config, driver)
  console.log(formatReport(report))
  process.exit(report.ok ? 0 : 1)
}

const isDirectExecution =
  typeof process.argv[1] === "string" &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)

if (isDirectExecution) {
  main().catch((err) => {
    console.error(`Unexpected harness failure: ${sanitizeText(err)}`)
    process.exit(1)
  })
}
