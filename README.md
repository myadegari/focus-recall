# Focus Recall

<div dir="rtl">

**فارسی** | [English](#english)

اپلیکیشن دسکتاپ برای مدیریت کارها، عادت‌ها، اهداف، مطالعه با مرور فاصله‌دار و تمرکز (پومودورو).

![Focus Recall](logo.png)

## امکانات

- **امروز:** جریان روز در یک نگاه؛ تسک‌های امروز، مرورهای عقب‌افتاده و مرورهای امروز جدا از هم دیده می‌شوند.
- **عادت‌ها:** کارهای روزانه و برنامهٔ صبح و عصر.
- **تسک‌ها:** فهرست و برد (انجام‌نشده، در حال انجام، انجام‌شده)، اولویت، تاریخ، تکرار، زیرکارها، برچسب و جست‌وجو.
- **اهداف:** هدف‌های هفتگی و مرور دوره‌ای آن‌ها.
- **مطالعه و مرور:** کتابخانه و کتاب‌ها؛ هر مطالعه با FSRS (پیش‌فرض) یا نردبان قابل تنظیم (پیش‌فرض ۱، ۳، ۷، ۱۴، ۳۰، ۶۰، ۱۲۰ و ۲۴۰ روز) مرور می‌شود. مرورهای عقب‌افتاده سقف روزانه دارند و مرورهای امروز سقف ندارند.
- **فلش‌کارت‌ها:** دسته‌ها و گروه‌ها، مرور روزانه با FSRS، ورود و خروجی Anki (`.apkg` و متن)، نوع‌های Cloze و Type-in-the-answer، جست‌وجو و ویرایش یادداشت‌ها.
- **تمرکز:** تایمر پومودورو با زمان‌های قابل تنظیم و ثبت جلسه‌ها.
- **تاریخچه:** گزارش کارها، برنامه، تمرکز، مطالعه و اهداف در دوره‌های مختلف.
- **تنظیمات:** تم روشن و تیره، زبان فارسی و انگلیسی، شروع خودکار با ویندوز، میان‌بر ثبت سریع و پشتیبان‌گیری.

## میان‌برها

| کلید | کار |
| --- | --- |
| `1` تا `8` | رفتن به صفحه‌ها |
| `N` | کار تازه |
| `T` | عوض کردن تم |
| `L` | عوض کردن زبان |
| `P` | شروع و توقف تایمر در صفحهٔ تمرکز |
| `?` | راهنمای میان‌برها |
| `Ctrl + K` | جست‌وجوی همه‌چیز |
| `Ctrl + Shift + Space` | ثبت سریع کار (وقتی روشن باشد) |

## نصب و اجرا

پیش‌نیازها: [Node.js](https://nodejs.org) (نسخهٔ LTS) و [Rust](https://rustup.rs). در ویندوز، «Desktop development with C++» را از Visual Studio Build Tools هم نصب کنید. WebView2 در ویندوز ۱۰ و ۱۱ هست.

```bash
npm install
npm start       # اجرای اپلیکیشن با بارگذاری خودکار
npm run dist    # ساخت نصب‌کنندهٔ ویندوز
npm test        # اجرای تست‌ها
npm run lint    # بررسی ESLint
npm run typecheck # بررسی نوع‌ها
npm run build   # ساخت نسخهٔ وب
```

نصب‌کنندهٔ آماده در بخش [Releases](../../releases) همین مخزن است.

## داده‌ها

همهٔ داده‌ها روی همین کامپیوتر و در یک فایل SQLite نگه داشته می‌شوند:

`%APPDATA%\com.focusrecall.app\focus-recall.db`

در اولین اجرا، اگر فایل نسخهٔ قدیمی در `%APPDATA%\Focus Recall` باشد، به جای تازه کپی می‌شود. هر روز یک پشتیبان خودکار هم گرفته می‌شود. از تنظیمات می‌توانید فایل پشتیبان JSON بگیرید یا برگردانید. زبان پیش‌فرض فارسی (راست‌به‌چپ) است.

## ساخت با GitHub Actions

ورک‌فلو `.github/workflows/release.yml` با هر تگ `v*` یا اجرای دستی از تب Actions، نسخهٔ ویندوز را می‌سازد و فایل `.exe` را به بخش Releases همان تگ اضافه می‌کند:

```bash
git tag v0.3.3
git push origin v0.3.3
```

## فناوری‌ها

React 18، Tailwind CSS v4، کامپوننت‌های shadcn/ui، Framer Motion و Tauri 2 (Rust و WebView2). تست‌ها با Vitest و Testing Library اجرا می‌شوند.

</div>

<a id="english"></a>

## English

Desktop app for tasks, habits, goals, spaced-repetition reading, and focus (Pomodoro).

### Features

- **Today:** the day stream at a glance. Today's tasks, late reviews, and today's reviews are shown separately.
- **Habits:** daily routines and morning/evening plans.
- **Tasks:** list and board views (to do, doing, done), priority, due date, repeat, subtasks, labels, and search.
- **Goals:** weekly goals and periodic reviews.
- **Reading & recall:** a library of books. Each reading item is reviewed with FSRS (default) or an editable ladder (default 1, 3, 7, 14, 30, 60, 120, and 240 days). Late reviews have a daily cap; today's reviews have no cap.
- **Flashcards:** decks and groups, daily FSRS review, Anki import/export (`.apkg` and text), Cloze and type-in-the-answer note types, browse and edit notes.
- **Focus:** a Pomodoro timer with adjustable durations and a session log.
- **History:** reports for tasks, plans, focus, reading, and goals over different periods.
- **Settings:** light and dark theme, Persian and English, start with Windows, quick-capture shortcut, and backups.

### Shortcuts

| Key | Action |
| --- | --- |
| `1` to `8` | Go to a page |
| `N` | New task |
| `T` | Toggle theme |
| `L` | Toggle language |
| `P` | Start or pause the timer on the Focus page |
| `?` | Shortcut help |
| `Ctrl + K` | Search everything |
| `Ctrl + Shift + Space` | Quick capture (when enabled) |

### Run and build

Prerequisites: [Node.js](https://nodejs.org) (LTS) and [Rust](https://rustup.rs). On Windows, also install "Desktop development with C++" from Visual Studio Build Tools. WebView2 is part of Windows 10 and 11.

```bash
npm install
npm start       # run the desktop app with hot reload
npm run dist    # build the Windows installer
npm test        # run the tests
npm run lint    # run ESLint
npm run typecheck # type-check TypeScript files
npm run build   # build the web bundle
```

A ready installer is attached to the [Releases](../../releases) page of this repository.

### Data

All data stays on your computer in one SQLite file:

`%APPDATA%\com.focusrecall.app\focus-recall.db`

On first launch, the app copies the file from the old location (`%APPDATA%\Focus Recall`) if it exists. A daily backup is kept. Settings can export or import a JSON backup. The default language is Persian (right-to-left).

### Build with GitHub Actions

The workflow in `.github/workflows/release.yml` runs on any `v*` tag or from the Actions tab. It builds the Windows app and attaches the `.exe` to the release for that tag:

```bash
git tag v0.3.3
git push origin v0.3.3
```

### Tech stack

React 18, Tailwind CSS v4, shadcn/ui components, Framer Motion, and Tauri 2 (Rust and WebView2). Tests run with Vitest and Testing Library.
