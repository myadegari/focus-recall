# Focus Recall UI redesign — design plan (Plan v2, steps A/B)

## A. Audit summary
- Screens/flows (A2): Dashboard, Today, Goals, Tasks, Board, Reading (log + library tabs),
  Focus, History (tasks/plan/focus/read/goals tabs + weekly review), Settings, quick capture
  modal, Start my day modal, shortcuts help modal, TaskGuide modal, StudyPick flows.
- Native controls found outside `src/components/ui` (A4): raw button/input/label/select in
  Settings, Today, Reading, Tasks, Board, Goals, Dashboard, App, TitleBar, Modal, StartDay,
  TaskGuide, PeriodReview, history/Focus, history/Tasks (~52). All must become library parts.
- VibeFarsi (checked this PC): not an npm component package; `npx vibefarsi add …` copies
  files into `components/ui/`. No registry configured here and Tailwind here is v4 with its
  own tokens, so per plan stop-rule: build the needed time control as a library-style part in
  `src/components/ui/time-picker.jsx` on Radix Popover + shadcn Select, and use the existing
  shadcn-style parts (already VibeFarsi-shaped files in `src/components/ui`, e.g. date-picker)
  elsewhere. Substitution reported, never a native control.

## B. Design plan
- B1 Tokens: keep existing semantic tokens (light/dark) in `src/index.css`; one accent
  (`--primary`); spacing stays on Tailwind's 4px-based rem scale (p-4 cards, gap-4 between
  cards, px-5/md:px-12 page margins). Card radius 18px→ kept for this app's soft study feel
  (deviation from Fluent 8px, deliberate: calm reading app, see B5).
- B2 Type ramp (rem, root 16px at Normal; Large = root ×1.15, XL = root ×1.3):
  caption 0.75rem/12px · 0.8125rem/13px small · body-small 0.875rem/14px · body 0.9375rem/15px ·
  subtitle 1.25rem/20px · page title 1.75rem/28px (`.large-title`). All `text-[Npx]` become rem,
  so text-size scales once via root font-size; the CSS `zoom` hack is removed (C6).
- B3 Layout: Sidebar rail (collapses <768px), Settings pinned at bottom, one primary action
  per page, existing shortcuts kept (1–8 nav, N new, T theme, L language, P timer, ? help,
  Ctrl+Shift+Space quick capture when enabled), Empty part for every empty list.
- B4 Part map: every control is Button, Input/InputGroup, Textarea, Select, Switch, Checkbox,
  Label, Tabs, Dialog (via Modal), SidebarMenuButton, DatePicker, TimePicker (new, Popover+
  Select), Toggle pills = Button with aria-pressed. No cell says "native".
- B5 Self-review vs generic defaults: soft grouped cards + blue accent kept (calm study app,
  data already in these tokens); rem type + root scaling kept from windows-design ramp;
  sentence-case labels and verb-first buttons kept from BAWA ux-design.

## C/D — outcome (2026-12-10)
- C: px→rem type ramp, zoom rules removed, root scaling (Normal 16px, Large 18.4px, XL 20.8px);
  Label/Checkbox/TimePicker parts added; every raw button/input/textarea/select/label outside
  `src/components/ui` replaced with library parts (reminder select → TimePicker, same "HH:MM" value).
- D1: search = 0 hits outside `src/components/ui`. D2: build + 13/13 tests pass.
- D3/D4 (live app via CDP): titles 28px at Normal (32.2 Large, 36.4 XL, once only);
  all pages fit at 1280px and 380px XL with no horizontal overflow; light/dark, fa/en checked.
- D5: reminder test appended exactly one log line; 0 native `<select>` in DOM.
  Re-verified after the redesign (live app): Pomodoro ticks 25:00 → 24:56 in 4.5s and holds on
  pause; Settings quick-capture switch calls the Rust command — `quick_capture_info` reports
  on:true → off (aria-pressed false) → on; scheduled task `Focus Recall daily reminder` run with
  the app closed appended one `mode=daily due=1 toast=true` line, exit 0, app stayed closed.
  (First scheduled attempt used a relative exe path and did nothing; the app itself always
  registers the full path via `current_exe`, so the saved task is unaffected.)
- D6: `tauri build` OK, installer 2.08 MiB; silent install → reminder task created → uninstall:
  task gone, unrelated sentinel task untouched, exe removed.
- Data layer untouched: no changes to db.rs/reminders.rs/main.rs/store rules or payload v2.
