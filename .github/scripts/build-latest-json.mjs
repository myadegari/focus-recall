// Builds latest.json from scratch for one release: direct download links, the signature from
// the .sig asset, and the release text as notes. Used to repair a manifest that is missing.
import fs from 'node:fs'

const repo = process.env.GITHUB_REPOSITORY
const tag = process.env.TAG
const release = JSON.parse(fs.readFileSync('release.json', 'utf8'))
const signature = fs.readFileSync('sig.txt', 'utf8').trim()
const installer = release.assets.find(a => a.name.endsWith('.exe'))
if (!installer) throw new Error('no installer asset')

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

const url = `https://github.com/${repo}/releases/download/${tag}/${installer.name}`
const platform = { signature, url }
const manifest = {
  version: tag.replace(/^v/, ''),
  notes: clean(release.body).slice(0, 1200),
  pub_date: release.published_at,
  platforms: { 'windows-x86_64': platform, 'windows-x86_64-nsis': { ...platform } },
}

fs.writeFileSync('latest.json', JSON.stringify(manifest, null, 2) + '\n')
console.log(JSON.stringify(manifest, null, 2))
