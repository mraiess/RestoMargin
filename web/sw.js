// Public assets only. Never cache authenticated responses, credentials or reports.
const cacheName="restomargin-shell-v17"
const assets=["/customize.mjs","/inventory.mjs","/replay.mjs","/promotion.mjs","/insight.mjs","/performance.mjs","/screens.mjs","/language.mjs","/qr.js","/scan.js","/","/site.mjs","/site.css","/app.mjs","/style.css","/burger.svg","/analytics.mjs",
  "/cash.mjs","/shift.mjs","/operations.mjs","/recovery.mjs","/export.mjs","/chart.js","/manrope.woff2","/manifest.webmanifest",
  "/icon.svg","/icon-192.png","/icon-512.png"]
self.addEventListener("install",event=>{
  event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(assets)))
})
self.addEventListener("activate",event=>{
  event.waitUntil((async()=>{
    const keys=await caches.keys()
    await Promise.all(keys.filter(key=>key.startsWith("restomargin-shell-") && key!==cacheName).map(key=>caches.delete(key)))
    await self.clients.claim()
  })())
})
self.addEventListener("fetch",event=>{
  const request=event.request
  const url=new URL(request.url)
  if (request.method!=="GET" || url.origin!==location.origin ||
      request.headers.has("Authorization") || !assets.includes(url.pathname)) return
  event.respondWith((async()=>{
    const cache=await caches.open(cacheName)
    try {
      const response=await fetch(request)
      if (response.ok && !response.redirected) await cache.put(url.pathname,response.clone())
      return response
    } catch {
      return await cache.match(url.pathname)??Response.error()
    }
  })())
})
