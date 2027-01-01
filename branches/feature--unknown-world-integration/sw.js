const release = {"id":"171b4dc17734","html":"<!doctype html>\n<html lang=\"en\">\n<head>\n  <meta charset=\"UTF-8\">\n  <meta name=\"viewport\" content=\"width=device-width, initial-scale=1, viewport-fit=cover\">\n  <meta name=\"theme-color\" content=\"#0c1c31\">\n  <meta name=\"referrer\" content=\"no-referrer\">\n  <meta name=\"mobile-web-app-capable\" content=\"yes\">\n  <meta name=\"apple-mobile-web-app-capable\" content=\"yes\">\n  <meta name=\"apple-mobile-web-app-title\" content=\"Commander Sim\">\n  <meta name=\"apple-mobile-web-app-status-bar-style\" content=\"black-translucent\">\n  <link rel=\"manifest\" href=\"./manifest.webmanifest\">\n  <link rel=\"apple-touch-icon\" sizes=\"180x180\" href=\"./apple-touch-icon.png\">\n  <link rel=\"icon\" href=\"./crest.svg\">\n  <title>Commander Sim — The Unknown World</title>\n  <script type=\"module\" crossorigin src=\"./assets/index-DhywKBHE.js\"></script>\n  <link rel=\"stylesheet\" crossorigin href=\"./assets/index-DWKZo_Tp.css\">\n  <meta name=\"commander-release\" content=\"0.2.0/171b4dc17734\">\n</head>\n<body>\n  <main id=\"app\"></main>\n</body>\n</html>\n","assets":["alder.png","crest.svg","manifest.webmanifest","apple-touch-icon.png","icon-192.png","icon-512.png","icon-maskable.png","assets/CanvasPool-CnT5iGkn.js","assets/CanvasRenderer-uH83_I0P.js","assets/RenderTargetSystem-BlcSsp9J.js","assets/WebGLRenderer-CcvQyUL7.js","assets/WebGPURenderer-Nm70D5jj.js","assets/barlow-latin-600-normal-CNwfPWQD.woff","assets/barlow-latin-600-normal-DILqtrty.woff2","assets/barlow-latin-700-normal-A9pxMQ4z.woff2","assets/barlow-latin-700-normal-__SGTsZ1.woff","assets/barlow-latin-800-normal-BdVooDN4.woff","assets/barlow-latin-800-normal-s1sAMnoV.woff2","assets/barlow-latin-900-normal-JOplfvoA.woff","assets/barlow-latin-900-normal-JU8sfp_B.woff2","assets/browserAll-DacPzufF.js","assets/canvasUtils-7Gk5qi5T.js","assets/getTexelRangeBoxes-DeU9uj28.js","assets/getTextureBatchBindGroup-BYlSQ3gE.js","assets/index-DWKZo_Tp.css","assets/index-DhywKBHE.js","assets/press-start-2p-latin-400-normal-KLytu4cr.woff","assets/press-start-2p-latin-400-normal-_wFEWmAB.woff2","assets/runner-CkwHLdif.js","assets/webworkerAll-CZ8Jxcl7.js","assets/world-NT6k6vMd.js"]}
// Vite inserts the immutable release description above this file.
const root = self.registration.scope
const key = 'commander-sim/' + root + '/'
const current = key + release.id
const absolute = path => new URL(path, root).href
const shell = absolute('index.html')
const allowed = new Set(release.assets.map(absolute))

async function download(url) {
  const response = await fetch(url, { cache: 'no-store', redirect: 'error', credentials: 'same-origin' })
  if (response.status !== 200 || response.type !== 'basic' || response.headers.get('content-type')?.includes('text/html')) {
    throw new Error('Missing game file')
  }
  return response
}

async function install() {
  const cache = await caches.open(current)
  try {
    // Only the generated game shell is stored. Login pages, deployment
    // toolbars, room links and access parameters never enter the cache.
    const page = await downloadPage()
    await Promise.all([...allowed].map(async url => cache.put(url, await download(url))))
    await cache.put(shell, new Response(page, { headers: { 'content-type': 'text/html;charset=utf-8' } }))
    await self.skipWaiting()
  } catch (error) {
    await caches.delete(current)
    throw error
  }
}

async function downloadPage() {
  const response = await fetch(root, { cache: 'no-store', redirect: 'error', credentials: 'same-origin' })
  const text = await response.text()
  if (!response.ok || !text.includes('/' + release.id + '"')) throw new Error('Build changed during download')
  const lan = '<meta name="commander-lan" content="1">'
  return text.includes(lan) ? release.html.replace('<head>', '<head>' + lan) : release.html
}

self.addEventListener('install', event => event.waitUntil(install()))

async function activate() {
  // Keep the prior hashed chunks for tabs that are already playing. Claiming
  // a page never reloads it. Only the idle title screen may apply an update.
  const keys = (await caches.keys()).filter(name => name.startsWith(key) && name !== current)
  const playing = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
  if (playing.some(client => client.url.startsWith(root))) keys.pop()
  await Promise.all(keys.map(name => caches.delete(name)))
  await self.clients.claim()
}
self.addEventListener('activate', event => event.waitUntil(activate()))

async function navigate(request) {
  try {
    // Prefer the live release on every launch. An HTTP denial is authoritative.
    return await fetch(request, { cache: 'no-store' })
  } catch {
    return await caches.match(shell, { cacheName: current }) || Response.error()
  }
}

async function asset(request) {
  const url = request.url
  if (allowed.has(url)) {
    const cached = await caches.match(url, { cacheName: current })
    if (cached) return cached
  } else {
    for (const name of await caches.keys()) {
      if (!name.startsWith(key) || name === current) continue
      const cached = await caches.match(url, { cacheName: name })
      if (cached) return cached
    }
  }
  return fetch(request)
}

self.addEventListener('fetch', event => {
  const req = event.request
  if (req.method !== 'GET' || !req.url.startsWith(root) || req.headers.has('Range')) return
  const url = new URL(req.url)
  if (req.mode === 'navigate') {
    if (url.pathname === new URL(root).pathname || url.pathname === new URL(shell).pathname)
      event.respondWith(navigate(req))
  } else if (!url.search && (allowed.has(req.url) || req.url.startsWith(absolute('assets/')))) {
    event.respondWith(asset(req))
  }
})
