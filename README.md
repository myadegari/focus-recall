# Focus Recall

React + Tailwind CSS v4 + shadcn/ui components (RTL-first, Farsi UI style) + Framer Motion, packaged with **Tauri 2** (Rust + the system WebView instead of a bundled Chromium: a much smaller, faster app).

1. Install Node.js (LTS) from nodejs.org
2. Install the Rust toolchain: https://rustup.rs (on Windows also install "Desktop development with C++" from the Visual Studio Build Tools; WebView2 is part of Windows 10/11)
3. `npm install`
4. `npm start`        — opens the desktop app with hot reload
5. `npm run dist`     — builds the Windows installer (in `src-tauri/target/release/bundle`)
6. `npm test`         — runs the UI tests

Data is stored locally in one SQLite file (`%APPDATA%\com.focusrecall.app\focus-recall.db`); the first launch copies the file from the old Electron location (`%APPDATA%\Focus Recall`) if it exists. Default language is Persian (RTL); switch to English with the language button.
