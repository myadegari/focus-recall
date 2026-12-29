# Changelog

All notable changes to Focus Recall are recorded here. The app follows a
phase-by-phase plan; see `docs/` for the detailed audit trail.

## 0.4.0 — 2026-12-29

This release completes the learning system: practice, memory, progress,
library, recall, data, speech and PWA support.

### IELTS study

- Study goal, daily plan, weekly skill allocation, mock schedule and plan phases.
- Reading and Listening runner with all question types, timers, flags,
  autosave/resume, scoring, review and an error book.
- Writing Lab with timers, drafts, model answers and four-criterion self-assessment.
- Speaking Lab with preparation/response timers, recordings, rubric self-assessment
  and optional local transcription.
- Memory dashboard with due counts, time budget, leech cards, 7-day forecast,
  retention, error-retry queue and error-to-FSRS-card creation.
- Progress/readiness report: overall band and likely range, confidence, gaps,
  band trend, mock history, full-mock recording, question-type accuracy, error
  breakdown and weekly load.

### Active recall and library

- Active Recall Studio: short answer, free recall, teach-back, timed quiz,
  interleaved sessions, self-scores and saved responses.
- Library/Reader for PDF, EPUB, Markdown, HTML, plain text and links; highlights,
  notes, and highlight-to-card creation with source references.
- Full backups, content JSON import/export, test JSON import and the Anki
  migration entry point.

### Speech and AI

- Optional local text-to-speech with Pokka (Apache-2.0 helper).
- Optional local speech-to-text with TinyASR (GPL-3.0-or-later helper).
- Optional AI writing/speaking feedback with a free default provider or a
  user-supplied OpenAI-compatible endpoint; consent-gated and key excluded from
  exports.
- Transcription metrics (words per minute, pauses) and model-answer playback.

### PWA, sync and reminders

- Installable PWA with offline app shell and service worker.
- Bottom navigation on narrow screens, safe-area support and an offline banner.
- Daily reminder with browser notifications or in-app toast fallback.
- Manual folder-based sync through a cloud-drive folder; atomic snapshots and a
  safety backup before applying a pull.

### Hardening

- URL policy for links and AI endpoints; HTTPS required for remote AI providers.
- Minimal Tauri capabilities; API key kept out of exports, sync and logs.
- Error boundaries and safe handling of storage write failures.
- Lazy-loaded pages and tabs; vendor chunk splitting.
- Accessibility: skip link, focus management, labelled progress bars, RTL fixes.
- Rust and JS test suites; `npm run verify:pwa` checks the built PWA.

### Known limitations

- Speech model weights are not bundled; users download them separately.
- TinyASR is GPL-3.0-or-later; its helper is a separate program. See
  `THIRD-PARTY-NOTICES.md`.
- Folder sync is manual and does not transfer binary assets.
- The daily reminder only runs while the app (or installed PWA) is running.
- Background sync/conflict resolution is not implemented.

## 0.3.3

Baseline release before the IELTS learning phases: seven-page study shell,
spaced-repetition review, and the initial data foundation.
