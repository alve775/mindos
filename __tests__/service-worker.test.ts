import { readFileSync } from "node:fs"
import { runInNewContext } from "node:vm"
import { describe, expect, it } from "vitest"

const origin = "https://mindos.test"
const source = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8")

// Execute the shipped worker with an in-memory CacheStorage and network boundary.
function worker(hostname = "mindos.test") {
  const stores = new Map<string, Map<string, Response>>()
  const handlers = new Map<string, (event: unknown) => void>()
  let offline = false
  let networkResponse = new Response("public asset", { headers: { "content-type": "image/png" } })
  const key = (request: Request | string) => new URL(typeof request === "string" ? request : request.url, origin).href
  const caches = {
    keys: async () => [...stores.keys()],
    delete: async (name: string) => stores.delete(name),
    open: async (name: string) => {
      if (!stores.has(name)) stores.set(name, new Map())
      const store = stores.get(name)!
      return {
        addAll: async (paths: string[]) => { for (const path of paths) store.set(key(path), new Response("precache")) },
        put: async (request: Request | string, response: Response) => { store.set(key(request), response.clone()) },
        match: async (request: Request | string) => store.get(key(request))?.clone(),
      }
    },
    match: async (request: Request | string) => {
      for (const store of stores.values()) if (store.has(key(request))) return store.get(key(request))!.clone()
    },
  }
  runInNewContext(source, {
    self: { location: { origin, hostname }, addEventListener: (type: string, callback: (event: unknown) => void) => handlers.set(type, callback), skipWaiting: async () => {}, clients: { claim: async () => {} } },
    caches, URL,
    fetch: async () => { if (offline) throw new Error("Offline"); return networkResponse.clone() },
  })
  return {
    stores, caches,
    offline: () => { offline = true },
    response: (response: Response) => { networkResponse = response },
    lifecycle: async (type: string) => {
      const pending: Promise<unknown>[] = []
      handlers.get(type)!({ waitUntil: (promise: Promise<unknown>) => pending.push(promise) })
      await Promise.all(pending)
    },
    fetch: async (path: string, options?: RequestInit) => {
      let response: Promise<Response> | undefined
      const pending: Promise<unknown>[] = []
      handlers.get("fetch")!({ request: new Request(new URL(path, origin), options), respondWith: (promise: Promise<Response>) => { response = promise }, waitUntil: (promise: Promise<unknown>) => pending.push(promise) })
      const result = await response
      await Promise.all(pending)
      return result
    },
  }
}

describe("offline cache privacy", () => {
  it("precaches public assets without saving any page", async () => {
    const sw = worker()
    await sw.lifecycle("install")
    const paths = [...sw.stores.values()].flatMap(store => [...store.keys()].map(url => new URL(url).pathname))
    expect(paths).toContain("/icon-192x192.png")
    expect(paths).not.toContain("/")
    expect(paths).not.toContain("/login")
  })

  it("removes old MindOS private pages while preserving unrelated caches", async () => {
    const sw = worker()
    await (await sw.caches.open("mindos-v1")).put("/journal", new Response("private journal"))
    await (await sw.caches.open("other-app")).put("/other", new Response("unrelated"))
    await sw.lifecycle("activate")
    expect(await sw.caches.match("/journal")).toBeUndefined()
    expect(await (await sw.caches.open("other-app")).match("/other")).toBeDefined()
  })

  it.each(["/", "/journal", "/focus", "/settings", "/login"])("never intercepts or caches HTML at %s", async path => {
    const sw = worker()
    sw.response(new Response("private page", { headers: { "content-type": "text/html" } }))
    expect(await sw.fetch(path, { headers: { accept: "text/html" } })).toBeUndefined()
    expect(await sw.caches.match(path)).toBeUndefined()
  })

  it("does not serve an old private journal while offline", async () => {
    const sw = worker()
    await (await sw.caches.open("mindos-v1")).put("/journal", new Response("private journal"))
    await sw.lifecycle("activate")
    sw.offline()
    expect(await sw.fetch("/journal", { headers: { accept: "text/html" } })).toBeUndefined()
  })

  it.each(["/journal?_rsc=123", "/_next/data/build/journal.json", "/_next/image?url=%2Fjournal", "/api/private.png", "https://mindos.test.evil/icon-192x192.png"])("leaves private data and non-public requests to the network: %s", async path => {
    const sw = worker()
    expect(await sw.fetch(path)).toBeUndefined()
  })

  it("serves a previously fetched public icon offline", async () => {
    const sw = worker()
    expect(await (await sw.fetch("/icon-192x192.png"))!.text()).toBe("public asset")
    sw.offline()
    expect(await (await sw.fetch("/icon-192x192.png"))!.text()).toBe("public asset")
  })

  it.each([
    ["/_next/static/chunks/app.js", "application/javascript"],
    ["/_next/static/css/app.css", "text/css"],
    ["/_next/static/media/font.woff2", "font/woff2"],
  ])("keeps the public bundle asset %s available offline", async (path, contentType) => {
    const sw = worker()
    sw.response(new Response("bundled asset", { headers: { "content-type": contentType } }))
    await sw.fetch(path)
    sw.offline()
    expect(await (await sw.fetch(path))!.text()).toBe("bundled asset")
  })

  it("never keeps scripts on this computer, where a cached copy would hide code changes", async () => {
    const sw = worker("localhost")
    expect(await sw.fetch("/_next/static/chunks/app.js")).toBeUndefined()
    expect(await (await sw.fetch("/icon-192x192.png"))!.text()).toBe("public asset")
  })

  it.each<RequestInit>([
    { method: "POST" },
    { headers: { accept: "text/html" } },
    { headers: { accept: "text/x-component" } },
    { headers: { rsc: "1" } },
  ])("does not intercept document, RSC or mutation requests even at an asset URL: %j", async options => {
    const sw = worker()
    expect(await sw.fetch("/icon-192x192.png", options)).toBeUndefined()
  })

  it("does not keep a failed asset response", async () => {
    const sw = worker()
    sw.response(new Response("not found", { status: 404, headers: { "content-type": "image/png" } }))
    expect((await sw.fetch("/icon-192x192.png"))!.status).toBe(404)
    expect(await sw.caches.match("/icon-192x192.png")).toBeUndefined()
  })

  it.each(["text/html", "text/x-component"])("does not store %s returned from an asset URL", async contentType => {
    const sw = worker()
    sw.response(new Response("private payload", { headers: { "content-type": contentType } }))
    await sw.fetch("/icon-192x192.png")
    expect(await sw.caches.match("/icon-192x192.png")).toBeUndefined()
  })
})
