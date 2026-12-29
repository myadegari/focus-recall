# Third-party notices

Focus Recall is built on open-source software. This file summarizes the
components that ship with, or are used by, the application. It is a practical
notice, not legal advice; always keep the full license texts that come with
each package.

The application's own license has not been chosen yet. Decide it before a
public release.

## JavaScript dependencies (runtime)

| Package | License |
| --- | --- |
| react, react-dom | MIT |
| framer-motion | MIT |
| radix-ui and `@radix-ui/*` | MIT |
| class-variance-authority | Apache-2.0 |
| clsx, tailwind-merge | MIT |
| @fontsource-variable/vazirmatn | SIL Open Font License 1.1 |
| @open-spaced-repetition/binding and its WASI binding | MIT |
| ts-fsrs | MIT |
| sql.js | MIT |
| fflate, fzstd | MIT |
| pdfjs-dist | Apache-2.0 |
| @tauri-apps/api and plugins | MIT OR Apache-2.0 |

Development-only tools (Vite, TypeScript, ESLint, Vitest, Testing Library,
Tailwind CSS, React plugin) are licensed under their respective MIT/Apache-2.0
terms and are not part of the runtime bundle.

## Rust dependencies

| Crate | License |
| --- | --- |
| tauri, tauri-build and tauri plugins | MIT OR Apache-2.0 |
| serde, serde_json | MIT OR Apache-2.0 |
| rusqlite | MIT |
| rfd | MIT |
| open | MIT |
| flate2 | MIT OR Apache-2.0 |
| Tauri transitive crates | as listed in `src-tauri/Cargo.lock` |

The full license text of each crate is available from crates.io and from the
Cargo registry cache.

## Icons and fonts

- **Hairline UI icons** (`src/components/icons/`): MIT, copyright 2026 Hairline UI.
- **Vazirmatn** variable font: SIL Open Font License 1.1, via
  `@fontsource-variable/vazirmatn`.

## Speech engines (optional, installed by the user)

Neither engine's weights are bundled in this repository or installer.

- **Pokka** — text to speech. Code and weights: Apache-2.0
  (<https://github.com/bgub/pokka>). It incorporates **Kyutai Mimi**
  (CC-BY-4.0). Voice presets keep their individual licenses; see
  `voices/ATTRIBUTION.md` in a downloaded Pokka model bundle. Helper source:
  `src-tauri/engines/pokka-tts/`.
- **TinyASR** — speech to text. Library and models: GPL-3.0-or-later, with an
  additional app-store permission (<https://github.com/dkaraush/tinyasr>,
  `<https://huggingface.co/TelegramMessenger/TinyASR>`). Helper source:
  `src-tauri/engines/tinyasr-cli/`. If you distribute the helper or the model
  files, provide the corresponding source and notices as required by the GPL.
  Silero VAD is MIT.
- If you publish a build containing the TinyASR helper, include its `LICENSE`
  and `LICENSE-EXCEPTION.md` and state where the source is available.

## Sample content

The bundled Phase 0 fixture (test content and synthetic listening audio) is
CC0-1.0. Sample prompts and recall prompts are authored for this project.

## Licenses of model files

Model files are downloaded separately by the user into the app data folder and
are not part of `package.json`, the installer, or the repository. Their own
licenses apply.

## Updating this file

When adding a dependency, add it here (or note that it is dev-only) and keep
the license text in the distribution. For a release, also check
`npm audit`, the Rust lockfile, and the licenses of any new speech model.
