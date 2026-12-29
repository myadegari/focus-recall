// Final release metadata check. Run after `npm run build`.
// Confirms the version is the same across the JS app, the Tauri config and the
// Rust crate, and that the release documents and PWA files exist.
import fs from 'node:fs'
import path from 'node:path'

const root = process.cwd()
const failures = []
const note = (condition, message) => { if (!condition) failures.push(message) }
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8')

const pkg = JSON.parse(read('package.json'))
const version = pkg.version
const lock = JSON.parse(read('package-lock.json'))
const tauri = JSON.parse(read('src-tauri/tauri.conf.json'))
const cargo = read('src-tauri/Cargo.toml')
const cargoLock = read('src-tauri/Cargo.lock')

note(/^\d+\.\d+\.\d+$/.test(version), `package.json has an invalid version: ${version}`)
note(lock.version === version, `package-lock.json version ${lock.version} differs from ${version}`)
note(lock.packages?.['']?.version === version, `package-lock root package version differs from ${version}`)
note(tauri.version === version, `src-tauri/tauri.conf.json version ${tauri.version} differs from ${version}`)
const cargoVersion = cargo.match(/^version\s*=\s*"([^"]+)"/m)?.[1]
note(cargoVersion === version, `src-tauri/Cargo.toml version ${cargoVersion} differs from ${version}`)
const lockVersion = cargoLock.match(/name = "focus-recall"\s*\nversion = "([^"]+)"/)?.[1]
note(lockVersion === version, `src-tauri/Cargo.lock focus-recall version ${lockVersion} differs from ${version}`)

const changelog = fs.existsSync(path.join(root, 'CHANGELOG.md')) ? read('CHANGELOG.md') : ''
note(changelog.includes(`## ${version}`), `CHANGELOG.md has no section for ${version}`)
const readme = fs.existsSync(path.join(root, 'README.md')) ? read('README.md') : ''
note(readme.includes(`v${version}`), `README.md does not mention the v${version} tag`)
note(readme.includes('release-checklist.md'), 'README.md does not link the release checklist')

for (const file of [
  'CHANGELOG.md',
  'THIRD-PARTY-NOTICES.md',
  'docs/release-checklist.md',
  'public/manifest.webmanifest',
  'public/sw.js',
  'public/icon-192.png',
  'public/icon-512.png',
  'src-tauri/engines/Cargo.toml',
]) {
  note(fs.existsSync(path.join(root, file)), `missing ${file}`)
}

const distIndex = path.join(root, 'dist/index.html')
if (fs.existsSync(distIndex)) {
  for (const file of ['dist/manifest.webmanifest', 'dist/sw.js', 'dist/icon-192.png', 'dist/icon-512.png']) {
    note(fs.existsSync(path.join(root, file)), `missing ${file}; run npm run build`)
  }
} else {
  console.log('note: dist/ is not built; PWA output checks will run after npm run build')
}

if (failures.length) {
  console.error(`Release verification failed:\n- ${failures.join('\n- ')}`)
  process.exit(1)
}
console.log(JSON.stringify({
  ok: true,
  version,
  checked: ['package.json', 'package-lock.json', 'src-tauri/tauri.conf.json', 'src-tauri/Cargo.toml', 'src-tauri/Cargo.lock'],
  docs: ['CHANGELOG.md', 'THIRD-PARTY-NOTICES.md', 'docs/release-checklist.md'],
  pwa: fs.existsSync(distIndex) ? 'dist checked' : 'dist not built',
}, null, 2))
