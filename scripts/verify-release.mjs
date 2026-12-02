import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'

const dist = new URL('../dist/', import.meta.url)
const file = (path) => readFile(new URL(path, dist))
const text = (path) => readFile(new URL(path, dist), 'utf8')

const [html, worker, registration, manifestJson, redirects, headers, assets] = await Promise.all([
  text('index.html'), text('sw.js'), text('registerSW.js'), text('manifest.webmanifest'),
  text('_redirects'), text('_headers'), readdir(new URL('assets/', dist)),
])
const manifest = JSON.parse(manifestJson)
assert.equal(manifest.name, 'NAKA · Naka na ba?')
assert.equal(manifest.start_url, '/')
assert.equal(manifest.scope, '/')
assert.equal(manifest.display, 'standalone')
assert.match(html, /rel="manifest" href="\/manifest\.webmanifest"/)
assert.match(html, /src="\/registerSW\.js"/)
assert.match(registration, /serviceWorker\.register\(['"]\/sw\.js['"]/)
assert.match(redirects, /^\/\*\s+\/index\.html\s+200$/m)
assert.match(headers, /^\/sw\.js\s+Cache-Control: no-cache$/m)
assert.match(headers, /^\/assets\/\*\s+Cache-Control: public, max-age=31536000, immutable$/m)

const paths = Array.from(worker.matchAll(/\burl:"([^"]+)"/g), match => match[1])
const precached = new Set(paths)
assert.equal(precached.size, paths.length, 'Service worker has duplicate cache entries.')
assert.match(worker, /createHandlerBoundToURL\("index\.html"\)/)
const workbox = worker.match(/"\.\/(workbox-[^"]+)"/)?.[1]
assert.ok(workbox, 'The service worker must reference a compiled Workbox file.')
await file(`${workbox}.js`)

for (const path of ['index.html', 'registerSW.js', 'manifest.webmanifest', 'icons/naka-180.png', ...assets.map(asset => `assets/${asset}`)]) {
  assert.ok(precached.has(path), `Offline precache is missing ${path}.`)
}

for (const size of [192, 512]) {
  const icon = manifest.icons.find(item => item.sizes === `${size}x${size}`)
  assert.ok(icon && icon.type === 'image/png', `Manifest is missing the ${size}px PNG.`)
  assert.ok(precached.has(icon.src), `Offline precache is missing ${icon.src}.`)
  if (size === 512) assert.ok(icon.purpose.split(/\s+/).includes('maskable'))
  const png = await file(icon.src)
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
  assert.equal(png.readUInt32BE(16), size)
  assert.equal(png.readUInt32BE(20), size)
}
console.log(`Release verified: SPA routing and cache rules, manifest and icons, ${precached.size} offline assets.`)

