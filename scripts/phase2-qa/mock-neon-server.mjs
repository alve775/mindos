import crypto from "node:crypto"
import http from "node:http"

export const QA_USER = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "qa-synthetic@example.test",
  password: "SyntheticPassword!2026",
  name: "qa-synthetic",
}

export const QA_USER_B = {
  id: "22222222-2222-4222-8222-222222222222",
  email: "qa-synthetic-b@example.test",
  password: "SyntheticPasswordB!2026",
  name: "qa-synthetic-b",
}

const QA_USERS = [QA_USER, QA_USER_B]

const SESSION_COOKIE = "__Secure-neon-auth.session_token"

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    req.on("data", chunk => chunks.push(chunk))
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")))
    req.on("error", reject)
  })
}

function parseCookies(cookieHeader) {
  const out = new Map()
  if (!cookieHeader) return out
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=")
    if (idx === -1) continue
    const name = part.slice(0, idx).trim()
    const value = part.slice(idx + 1).trim()
    if (name) out.set(name, decodeURIComponent(value))
  }
  return out
}

function parsePgTextArray(raw) {
  if (Array.isArray(raw)) return raw.map(String)
  if (typeof raw !== "string") return []
  const trimmed = raw.trim()
  if (!trimmed.startsWith("{") || !trimmed.endsWith("}")) return trimmed ? [trimmed] : []
  const inner = trimmed.slice(1, -1)
  if (!inner) return []
  const result = []
  let current = ""
  let inQuotes = false
  let escaped = false
  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i]
    if (escaped) {
      current += ch
      escaped = false
      continue
    }
    if (ch === "\\" && inQuotes) {
      escaped = true
      continue
    }
    if (ch === '"') {
      inQuotes = !inQuotes
      continue
    }
    if (ch === "," && !inQuotes) {
      result.push(current)
      current = ""
      continue
    }
    current += ch
  }
  result.push(current)
  return result
}

function formatPgTextArray(arr) {
  if (!arr || arr.length === 0) return "{}"
  const escaped = arr.map(v => `"${String(v).replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`)
  return `{${escaped.join(",")}}`
}

function classifySql(queryText) {
  const normalized = queryText.replace(/\s+/g, " ").trim().toLowerCase()
  if (normalized.startsWith("select id, entry_date")) return "list"
  if (normalized.startsWith("insert into public.journal_entries")) return "insert"
  if (normalized.startsWith("update public.journal_entries")) return "update"
  if (normalized.startsWith("delete from public.journal_entries")) return "delete"
  return "other"
}

export function createMockNeonServer() {
  let tokenCounter = 0
  let entryCounter = 0
  const sessions = new Map() // token -> { id, userId, token, createdAt, updatedAt, expiresAt }
  const entries = []

  const stats = {
    signInCalls: 0,
    signOutCalls: 0,
    getSessionCalls: 0,
    refreshCookiesIssued: 0,
    dbOps: [],
  }

  let dbFaults = { all: false, list: false, insert: false, update: false, delete: false }
  let refreshAuthOnAction = false
  const gates = new Map() // op -> queue of { onEnter, releasePromise }

  function reset() {
    entries.length = 0
    sessions.clear()
    dbFaults = { all: false, list: false, insert: false, update: false, delete: false }
    refreshAuthOnAction = false
    for (const queue of gates.values()) {
      for (const item of queue) item.release()
    }
    gates.clear()
    stats.signInCalls = 0
    stats.signOutCalls = 0
    stats.getSessionCalls = 0
    stats.refreshCookiesIssued = 0
    stats.dbOps.length = 0
  }

  function findUserById(userId) {
    return QA_USERS.find(u => u.id === userId) || QA_USER
  }

  function issueSession(user = QA_USER) {
    tokenCounter += 1
    const token = `qa-synthetic-session-token-${tokenCounter}`
    const now = new Date()
    const expires = new Date(now.getTime() + 60 * 60 * 1000)
    const session = {
      id: crypto.randomUUID(),
      userId: user.id,
      token,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      expiresAt: expires.toISOString(),
    }
    sessions.set(token, session)
    return session
  }

  function revokeUserSessions(userId) {
    for (const [token, session] of sessions.entries()) {
      if (!userId || session.userId === userId) {
        sessions.delete(token)
      }
    }
  }

  function seedEntry({
    id = crypto.randomUUID(),
    userId = QA_USER.id,
    entryDate = new Date().toISOString().slice(0, 10),
    createdAt = new Date().toISOString(),
    title = null,
    content,
    tags = [],
    mood = null,
  }) {
    const row = {
      id,
      user_id: userId,
      entry_date: entryDate,
      created_at: createdAt,
      title,
      content,
      tags: [...tags],
      mood,
    }
    entries.push(row)
    return { ...row }
  }

  function getEntries() {
    return entries.map(e => ({ ...e, tags: [...e.tags] }))
  }

  function setDbFault(faultConfig) {
    dbFaults = { all: false, list: false, insert: false, update: false, delete: false, ...faultConfig }
  }

  function setAuthRefreshOnAction(enabled) {
    refreshAuthOnAction = Boolean(enabled)
  }

  function armGate(op) {
    let resolveEntered
    let resolveRelease
    const entered = new Promise(resolve => { resolveEntered = resolve })
    const releasePromise = new Promise(resolve => { resolveRelease = resolve })
    const gate = {
      onEnter: info => resolveEntered(info),
      releasePromise,
      release: () => resolveRelease(),
    }
    if (!gates.has(op)) gates.set(op, [])
    gates.get(op).push(gate)
    return { entered, release: gate.release }
  }

  function sessionPayload(session) {
    const nowIso = session.createdAt
    const user = findUserById(session.userId)
    return {
      session,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        emailVerified: true,
        image: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    }
  }

  function sendJson(res, status, data, extraHeaders = {}) {
    res.writeHead(status, {
      "Content-Type": "application/json",
      ...extraHeaders,
    })
    res.end(JSON.stringify(data))
  }

  async function handleAuth(req, res, url) {
    const subPath = url.pathname.replace(/^\/neon-auth\/?/, "")
    if (req.method === "POST" && subPath === "sign-in/email") {
      stats.signInCalls += 1
      const raw = await readBody(req)
      const body = raw ? JSON.parse(raw) : {}
      const user = QA_USERS.find(u => u.email === body.email && u.password === body.password)
      if (!user) {
        return sendJson(res, 401, { code: "INVALID_EMAIL_OR_PASSWORD", message: "Invalid credentials" })
      }
      const session = issueSession(user)
      const payload = sessionPayload(session)
      return sendJson(
        res,
        200,
        { token: session.token, user: payload.user, session: payload.session },
        {
          "Set-Cookie": `${SESSION_COOKIE}=${encodeURIComponent(session.token)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=3600`,
        },
      )
    }

    if (req.method === "GET" && subPath === "get-session") {
      stats.getSessionCalls += 1
      const cookies = parseCookies(req.headers.cookie)
      const token = cookies.get(SESSION_COOKIE)
      const session = token ? sessions.get(token) : null
      if (!session) {
        return sendJson(res, 200, null)
      }

      const disableRefresh = url.searchParams.get("disableRefresh") === "true"
      const headers = {}
      if (!disableRefresh && refreshAuthOnAction) {
        const refreshed = issueSession(findUserById(session.userId))
        // Keep previous token valid too so concurrent RSC re-render with incoming cookies succeeds
        stats.refreshCookiesIssued += 1
        headers["Set-Cookie"] = `${SESSION_COOKIE}=${encodeURIComponent(refreshed.token)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=3600`
        return sendJson(res, 200, sessionPayload(refreshed), headers)
      }

      return sendJson(res, 200, sessionPayload(session), headers)
    }

    if (req.method === "POST" && subPath === "sign-out") {
      stats.signOutCalls += 1
      const cookies = parseCookies(req.headers.cookie)
      const token = cookies.get(SESSION_COOKIE)
      const activeSession = token ? sessions.get(token) : null
      if (activeSession) {
        // Revoke all sessions for the signing-out user (mirrors single-session signout for two tabs sharing the cookie)
        revokeUserSessions(activeSession.userId)
      } else {
        sessions.clear()
      }
      return sendJson(
        res,
        200,
        { success: true },
        {
          "Set-Cookie": `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`,
        },
      )
    }

    return sendJson(res, 404, { error: `Unhandled mock auth route: ${req.method} ${subPath}` })
  }

  async function handleDb(req, res) {
    const raw = await readBody(req)
    const payload = raw ? JSON.parse(raw) : {}
    const queries = Array.isArray(payload.queries) ? payload.queries : [payload]
    if (queries.length !== 2) {
      res.writeHead(400, { "Content-Type": "application/json" })
      res.end(JSON.stringify({ message: "Expected 2-query RLS transaction batch" }))
      return
    }

    const [setConfigQuery, mainQuery] = queries
    const userId = setConfigQuery.params?.[0]
    const op = classifySql(mainQuery.query || "")
    const params = mainQuery.params || []
    stats.dbOps.push({ op, userId, timestamp: Date.now() })

    // Wait on armed gate before executing (for deterministic slow-network / race tests)
    const queue = gates.get(op)
    if (queue && queue.length > 0) {
      const gate = queue.shift()
      gate.onEnter({ op, userId, params })
      await gate.releasePromise
    }

    if (dbFaults.all || dbFaults[op]) {
      res.writeHead(503, { "Content-Type": "text/plain" })
      res.end(`Simulated Neon database outage during ${op}`)
      return
    }

    const setConfigResult = {
      command: "SELECT",
      rowCount: 1,
      fields: [{ name: "set_config", dataTypeID: 25 }],
      rows: [[userId]],
    }

    let mainResult
    if (op === "list") {
      const filtered = entries
        .filter(e => e.user_id === userId)
        .sort((a, b) =>
          b.entry_date.localeCompare(a.entry_date) || b.created_at.localeCompare(a.created_at),
        )
      mainResult = {
        command: "SELECT",
        rowCount: filtered.length,
        fields: [
          { name: "id", dataTypeID: 25 },
          { name: "entry_date", dataTypeID: 25 },
          { name: "title", dataTypeID: 25 },
          { name: "content", dataTypeID: 25 },
          { name: "tags", dataTypeID: 1009 },
          { name: "mood", dataTypeID: 23 },
          { name: "created_at", dataTypeID: 25 },
        ],
        rows: filtered.map(e => [
          e.id,
          e.entry_date,
          e.title,
          e.content,
          formatPgTextArray(e.tags),
          e.mood == null ? null : String(e.mood),
          e.created_at,
        ]),
      }
    } else if (op === "insert") {
      // params: [userId, entryDate, title, content, mood, tags]
      entryCounter += 1
      const id = crypto.randomUUID()
      const createdAt = new Date(Date.now() + entryCounter * 1000).toISOString()
      const [paramUserId, entryDate, title, content, mood, tags] = params
      if (paramUserId !== userId) {
        res.writeHead(400, { "Content-Type": "application/json" })
        res.end(JSON.stringify({ message: "RLS mismatch", code: "42501" }))
        return
      }
      entries.push({
        id,
        user_id: userId,
        entry_date: String(entryDate),
        created_at: createdAt,
        title: title ?? null,
        content: String(content),
        tags: parsePgTextArray(tags),
        mood: mood == null ? null : Number(mood),
      })
      mainResult = {
        command: "INSERT",
        rowCount: 1,
        fields: [{ name: "id", dataTypeID: 25 }],
        rows: [[id]],
      }
    } else if (op === "update") {
      // params: [title, content, mood, tags, id, userId]
      const [title, content, mood, tags, id, paramUserId] = params
      const row = entries.find(e => e.id === id && e.user_id === userId && e.user_id === paramUserId)
      if (row) {
        row.title = title ?? null
        row.content = String(content)
        row.mood = mood == null ? null : Number(mood)
        row.tags = parsePgTextArray(tags)
      }
      mainResult = {
        command: "UPDATE",
        rowCount: row ? 1 : 0,
        fields: [{ name: "id", dataTypeID: 25 }],
        rows: row ? [[row.id]] : [],
      }
    } else if (op === "delete") {
      // params: [id, userId]
      const [id, paramUserId] = params
      const idx = entries.findIndex(e => e.id === id && e.user_id === userId && e.user_id === paramUserId)
      let deletedId = null
      if (idx !== -1) {
        deletedId = entries[idx].id
        entries.splice(idx, 1)
      }
      mainResult = {
        command: "DELETE",
        rowCount: deletedId ? 1 : 0,
        fields: [{ name: "id", dataTypeID: 25 }],
        rows: deletedId ? [[deletedId]] : [],
      }
    } else {
      res.writeHead(400, { "Content-Type": "application/json" })
      res.end(JSON.stringify({ message: `Unsupported mock SQL query: ${mainQuery.query}` }))
      return
    }

    return sendJson(res, 200, { results: [setConfigResult, mainResult] })
  }

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || "/", "http://127.0.0.1")
      if (url.pathname.startsWith("/neon-auth")) {
        await handleAuth(req, res, url)
      } else if (url.pathname.startsWith("/neon-db")) {
        await handleDb(req, res)
      } else {
        sendJson(res, 404, { error: "Not found" })
      }
    } catch (error) {
      res.writeHead(500, { "Content-Type": "application/json" })
      res.end(JSON.stringify({ error: error instanceof Error ? error.message : String(error) }))
    }
  })

  return {
    start() {
      return new Promise((resolve, reject) => {
        server.once("error", reject)
        server.listen(0, "127.0.0.1", () => {
          const addr = server.address()
          resolve({ port: addr.port, origin: `http://127.0.0.1:${addr.port}` })
        })
      })
    },
    stop() {
      return new Promise(resolve => {
        for (const queue of gates.values()) {
          for (const item of queue) item.release()
        }
        gates.clear()
        server.close(() => resolve())
      })
    },
    reset,
    revokeUserSessions,
    seedEntry,
    getEntries,
    setDbFault,
    setAuthRefreshOnAction,
    armGate,
    stats,
  }
}
