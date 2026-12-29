# Release checklist

Use this list before tagging a release. The current target is **0.4.0**.

## Version and metadata

- [ ] `package.json`, `package-lock.json`, `src-tauri/tauri.conf.json` and
      `src-tauri/Cargo.toml` all show the same version.
- [ ] `CHANGELOG.md` has a section for the version and date.
- [ ] `README.md` release tag examples point at the new version.
- [ ] `THIRD-PARTY-NOTICES.md` reflects any new dependency or model.
- [ ] The project license has been chosen (currently unset).

## Automated checks

Run from the repository root:

```powershell
npm test
npm run lint
npm run typecheck
npm run build
npm run verify:pwa
npm run verify:release
cargo test --manifest-path src-tauri/Cargo.toml
npm run dist
```

- [ ] Every check passes. Lint may report pre-existing `react-hooks` warnings;
      the release gate is zero errors.
- [ ] `dist/` contains `manifest.webmanifest`, `sw.js` and both icons.
- [ ] `npm audit` shows no vulnerabilities (or each one is reviewed).
- [ ] Optional, when available: `cargo audit` on `src-tauri/Cargo.lock`.

## Manual smoke test (built app)

- [ ] First launch creates the database and restores an existing legacy file
      if present.
- [ ] Today shows the plan, due reviews and the next mock.
- [ ] Practice: start and finish a sample Reading/Listening test; resume an
      in-progress attempt; complete Writing and Speaking attempts.
- [ ] Review: grade a flashcard; check due counts and the error-retry queue.
- [ ] Library: import a text/PDF/EPUB file, create a highlight and a card;
      confirm the card appears in Review.
- [ ] Progress: readiness, mock history and band trend render with test data.
- [ ] Settings: theme, language (English/Persian, LTR/RTL), backup/restore.
- [ ] Create a full backup and restore it; confirm entities and assets return.
- [ ] Sync: push to a folder, pull on the same or a second profile; confirm
      the replacement prompt and safety backup.
- [ ] AI: consent switch, custom endpoint validation (HTTPS only), and a
      request with a test key if available.
- [ ] Speech (optional): configure Pokka/TinyASR helpers and models; run a
      voice test and a transcription.
- [ ] PWA: build preview over localhost, install, reload offline, check the
      bottom navigation on a narrow window.
- [ ] Reminder: enable, allow notifications, send the test reminder.

## Publishing

- [ ] Commit the release changes.
- [ ] Tag and push:

  ```powershell
  git tag v0.4.0
  git push origin v0.4.0
  ```

- [ ] The GitHub Actions workflow builds the Windows installer and attaches it
      to the release.
- [ ] Verify the updater: `tauri.conf.json` public key and endpoint are intact;
      `latest.json` points at the new installer.
- [ ] Test an upgrade from the previous installed version; confirm the
      database and backups survive.
- [ ] Test a fresh install on a clean Windows profile.
- [ ] Publish the PWA build over HTTPS with the isolation headers from Vite.
- [ ] Review the release notes against `CHANGELOG.md`.

## Legal and privacy

- [ ] TinyASR helper and models: source/notice obligations met; the helper is
      still a separate process.
- [ ] No model weights, API keys or user data are included in the installer or
      repository.
- [ ] API keys stay in local storage and are not exported.
- [ ] Release notes state that folder sync is manual and that reminders need
      the app running.

## Rollback

- [ ] Keep the previous installer and `latest.json` until the new version is
      confirmed.
- [ ] If an upgrade fails, restore the previous installer and a database
      backup from `backups/`.

## Known limitations for 0.4.0

- Speech models are a separate download.
- TinyASR is GPL-3.0-or-later; the helper is not linked into the app.
- Folder sync is manual, does not merge conflicts and does not copy binary
  assets.
- The daily reminder does not run while the app is closed.
- Background sync, cloud sync and pronunciation scoring are not implemented.
