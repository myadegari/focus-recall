// tauri-action writes latest.json with GitHub API asset links. The updater downloads that URL
// without an Accept header, so it gets JSON instead of the installer. Rewrite each link to the
// public releases/download path before the file goes back to the release.
import fs from 'node:fs'

const repo = process.env.GITHUB_REPOSITORY
const tag = process.env.TAG
const release = JSON.parse(fs.readFileSync('release.json', 'utf8'))
const nameById = Object.fromEntries(release.assets.map(a => [String(a.id), a.name]))
const manifest = JSON.parse(fs.readFileSync('latest.json', 'utf8'))

for (const platform of Object.values(manifest.platforms)) {
  const id = (platform.url.match(/\/assets\/(\d+)$/) || [])[1]
  if (id && nameById[id]) platform.url = `https://github.com/${repo}/releases/download/${tag}/${nameById[id]}`
}

fs.writeFileSync('latest.json', JSON.stringify(manifest, null, 2) + '\n')
for (const [key, platform] of Object.entries(manifest.platforms)) console.log(`${key}: ${platform.url}`)
