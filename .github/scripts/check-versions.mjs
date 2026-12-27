// The updater compares the version from tauri.conf.json, while the tag, npm
// package and Cargo manifest each carry their own copy. A mismatch creates a
// release that looks newer but never offers an update, or an installer with the
// wrong file name. Fail the release before anything is published.
import fs from 'node:fs'

const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'))
const conf = JSON.parse(fs.readFileSync('src-tauri/tauri.conf.json', 'utf8'))
const cargo = fs.readFileSync('src-tauri/Cargo.toml', 'utf8')
const cargoVersion = /^version\s*=\s*"([^"]+)"/m.exec(cargo)?.[1]
const versions = [pkg.version, conf.version, cargoVersion].filter(Boolean)
if (new Set(versions).size !== 1) {
  console.error(`Version mismatch: package=${pkg.version}, tauri=${conf.version}, cargo=${cargoVersion}`)
  process.exit(1)
}
const version = pkg.version
const tag = process.env.TAG || ''
if (tag && tag !== `v${version}`) {
  console.error(`Tag ${tag} does not match package version v${version}`)
  process.exit(1)
}
console.log(`Release version v${version} is consistent.`)
