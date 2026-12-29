/// <reference lib="webworker" />

// Bump this to clear every browser's old cache: activation deletes all other MindOS caches.
const CACHE_NAME = "mindos-public-v3"
// In development, script addresses stay the same when the code changes, so a cached copy would hide
// every edit. A production build gives each changed file a new address, so caching is safe there.
const IS_LOCAL = ["localhost", "127.0.0.1", "[::1]"].includes(self.location.hostname)
const PUBLIC_ASSETS = [
  "/icon-192x192.png",
  "/icon-384x384.png",
  "/icon-512x512.png",
  "/apple-touch-icon.png",
  "/manifest.json",
]

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PUBLIC_ASSETS))
      .then(() => self.skipWaiting())
  )
})

self.addEventListener("activate", (event) => {
  // The old mindos-v1 cache can contain private HTML. Delete it before taking over tabs.
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith("mindos-") && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  )
})

function isPublicAsset(request) {
  if (request.method !== "GET" || request.mode === "navigate" || request.destination === "document") return false
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return false
  const accept = request.headers.get("accept") || ""
  if (accept.includes("text/html") || accept.includes("text/x-component") || request.headers.has("rsc")) return false

  // Only bundled assets and the explicit public list qualify; /_next/data and /_next/image do not.
  return PUBLIC_ASSETS.includes(url.pathname) || (
    !IS_LOCAL && url.pathname.startsWith("/_next/static/") &&
    /\.(?:css|js|woff2?|ttf|otf|png|svg|jpe?g|webp|avif|gif|ico)$/.test(url.pathname)
  )
}

self.addEventListener("fetch", (event) => {
  const { request } = event
  // Page navigations, APIs and RSC payloads use the network without a cache fallback.
  if (!isPublicAsset(request)) return

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME)
    const cached = await cache.match(request)
    if (cached) return cached

    const response = await fetch(request)
    const contentType = response.headers.get("content-type") || ""
    const publicContent = /^(?:image\/|font\/|text\/css\b|(?:text|application)\/javascript\b|application\/(?:font-|x-font-|manifest\+json\b|json\b))/.test(contentType)
    if (response.ok && !response.redirected && publicContent) {
      await cache.put(request, response.clone())
    }
    return response
  })())
})
