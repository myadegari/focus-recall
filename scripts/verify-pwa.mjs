// Checks the built PWA output: manifest fields, icon sizes, the service worker
// and the head tags. Run after `npm run build`.
import fs from 'node:fs'
import path from 'node:path'

const dist = path.resolve('dist')
const failures = []
const note = (condition, message) => { if (!condition) failures.push(message) }

note(fs.existsSync(dist), 'dist/ is missing; run npm run build first')
if (failures.length) {
  console.error(failures.join('\n'))
  process.exit(1)
}

const html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8')
for (const needle of ['rel="manifest"', 'viewport-fit=cover', 'theme-color', 'apple-mobile-web-app-capable']) {
  note(html.includes(needle), `index.html is missing ${needle}`)
}

const manifest = JSON.parse(fs.readFileSync(path.join(dist, 'manifest.webmanifest'), 'utf8'))
for (const key of ['name', 'short_name', 'start_url', 'display', 'icons']) {
  note(!!manifest[key], `manifest is missing ${key}`)
}
note(manifest.display === 'standalone', 'manifest display is not standalone')
note(Array.isArray(manifest.icons) && manifest.icons.length > 0, 'manifest has no icons')

for (const icon of manifest.icons || []) {
  const file = path.join(dist, icon.src.replace(/^\.\//, ''))
  if (!fs.existsSync(file)) {
    failures.push(`missing icon ${icon.src}`)
    continue
  }
  const png = fs.readFileSync(file)
  const isPng = png.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  if (!isPng) {
    failures.push(`${icon.src} is not a PNG`)
    continue
  }
  const width = png.readUInt32BE(16)
  const height = png.readUInt32BE(20)
  note(icon.sizes === `${width}x${height}`, `${icon.src} is ${width}x${height}, manifest says ${icon.sizes}`)
}

const sw = fs.readFileSync(path.join(dist, 'sw.js'), 'utf8')
for (const needle of ['focus-recall-shell', './index.html', 'self.skipWaiting', 'event.respondWith']) {
  note(sw.includes(needle), `sw.js is missing ${needle}`)
}

if (failures.length) {
  console.error(`PWA verification failed:\n- ${failures.join('\n- ')}`)
  process.exit(1)
}
console.log(JSON.stringify({
  ok: true,
  manifest: { name: manifest.name, display: manifest.display, icons: manifest.icons.length },
  serviceWorker: { bytes: sw.length },
  headTags: true,
}, null, 2))
