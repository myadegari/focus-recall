// tauri-action writes latest.json with GitHub API asset links and empty notes. The updater
// downloads that URL without an Accept header, so it gets JSON instead of the installer.
// Rewrite each link to the public releases/download path, and copy the release text into
// notes so the update window can show what changed. When the release text says nothing,
// use the commit subjects between the previous release and this tag.
import fs from 'node:fs'

const repo = process.env.GITHUB_REPOSITORY
const tag = process.env.TAG
const release = JSON.parse(fs.readFileSync('release.json', 'utf8'))
const nameById = Object.fromEntries(release.assets.map(a => [String(a.id), a.name]))
const manifest = JSON.parse(fs.readFileSync('latest.json', 'utf8'))

// Keep the window readable: drop headings, links, the changelog line and the bump commits.
function clean(text) {
  return String(text || '')
    .split('\n')
    .filter(line => !/^\s*(\*\*)?(Full Changelog|Contributors)/i.test(line))
    .join('\n')
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/^\s*[-*]\s+/gm, '• ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\s*\(?https?:\/\/\S+\)?/g, '')
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function commits() {
  if (!fs.existsSync('compare.json')) return ''
  const list = JSON.parse(fs.readFileSync('compare.json', 'utf8')).commits || []
  const seen = new Set()
  const lines = []
  for (const c of list) {
    const subject = String(c.commit?.message || '').split('\n')[0].trim()
    if (!subject || seen.has(subject)) continue
    if (/^(merge |bump version)/i.test(subject)) continue
    seen.add(subject)
    lines.push(`• ${subject}`)
    if (lines.length == 10) break
  }
  return lines.join('\n')
}

for (const [key, platform] of Object.entries(manifest.platforms)) {
  const id = (platform.url.match(/\/assets\/(\d+)$/) || [])[1]
  if (!id || !nameById[id]) {
    console.error(`Cannot map the download URL for ${key}: ${platform.url}`)
    process.exit(1)
  }
  platform.url = `https://github.com/${repo}/releases/download/${tag}/${nameById[id]}`
}

manifest.notes = (clean(release.body) || commits()).slice(0, 1200)

fs.writeFileSync('latest.json', JSON.stringify(manifest, null, 2) + '\n')
for (const [key, platform] of Object.entries(manifest.platforms)) console.log(`${key}: ${platform.url}`)
console.log(`notes: ${manifest.notes.length} chars`)
