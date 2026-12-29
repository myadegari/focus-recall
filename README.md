# Focus Recall

<div dir="rtl">

**فارسی** | [English](#english)

اپلیکیشن دسکتاپ و PWA برای تمرین IELTS، بازیابی فعال و مرور فاصله‌دار؛ با موتورهای محلی گفتار، بازخورد AI اختیاری و همگام‌سازی پوشه‌ای.

![Focus Recall](logo.png)

## امکانات

- **امروز:** هدف مطالعه، شمارش معکوس، فاز فعلی، برنامهٔ روز با طول جلسهٔ ۱۵/۳۰/۶۰ دقیقه و مرورهای سررسید.
- **تمرین:** چهار زبانهٔ Tests، Writing، Speaking و Active Recall؛ آزمون‌های Reading/Listening با تایمر و نمره‌دهی، Writing Lab، Speaking Lab (با رونویسی اختیاری TinyASR و پخش پاسخ نمونه با Pokka) و تمرین‌های بازیابی فعال.
- **مرور:** داشبورد حافظه با کارت‌های سررسید، بودجهٔ زمانی، کارت‌های مشکل‌دار، پیش‌بینی ۷ روز، صف خطاها و ساخت کارت FSRS از خطاها؛ به‌همراه مرور روزانهٔ فلش‌کارت‌ها.
- **برنامه:** فازهای مطالعه، سهم هفتگی هر مهارت، تاریخ آزمون‌های آزمایشی و ویرایش هدف.
- **پیشرفت:** گزارش آمادگی بر اساس Mockها/خودارزیابی، بند کلی و بازهٔ محتمل، روند Band، تاریخ Mockها، ثبت Mock کامل چهارمهارتی، معیارهای Writing/Speaking، پیشرفت حافظه، دقت نوع سؤال، تفکیک خطاها و بار هفته.
- **کتابخانه:** ورود PDF/EPUB/متن/لینک، خواننده (Reader)، هایلایت و یادداشت، ساخت کارت FSRS از روی هایلایت، خروجی/ورودی محتوای JSON، پشتیبان کامل و دسترسی به مهاجرت Anki.
- **تنظیمات:** تم روشن و تیره، زبان انگلیسی (پیش‌فرض) و فارسی، شروع خودکار با ویندوز، پشتیبان‌گیری، بازخورد AI اختیاری و موتورهای محلی گفتار (Pokka و TinyASR). جزئیات راه‌اندازی در [docs/speech-engines.md](docs/speech-engines.md).
- **PWA و موبایل:** نسخهٔ وب قابل نصب با manifest و سرویس‌ورکر آفلاین، ناوبری پایین صفحه در حالت باریک، یادآور روزانه، و همگام‌سازی دستی با پوشهٔ درایو ابری. راهنما در [docs/pwa-and-sync.md](docs/pwa-and-sync.md).
- **داده‌های قدیمی:** تسک‌ها، عادت‌ها، اهداف، کتاب‌ها و یادداشت‌های نسخه‌های قبلی حذف نمی‌شوند؛ از ناوبری جدید پنهان‌اند و در خروجی JSON باقی می‌مانند.

## میان‌برها

| کلید | کار |
| --- | --- |
| `1` تا `6` | رفتن به صفحه‌ها |
| `T` | عوض کردن تم |
| `L` | عوض کردن زبان |
| `?` | راهنمای میان‌برها |
| `Ctrl + K` | جست‌وجوی همه‌چیز |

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
npm run verify:pwa # بررسی خروجی PWA بعد از build
npm run verify:release # بررسی یکسانی نسخه و مستندات انتشار
```

نصب‌کنندهٔ آماده در بخش [Releases](../../releases) همین مخزن است.

راهنمای انتشار: [docs/release-checklist.md](docs/release-checklist.md) · تغییرات نسخه‌ها: [CHANGELOG.md](CHANGELOG.md) · اعلان‌های شخص ثالث: [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)

## داده‌ها

همهٔ داده‌ها روی همین کامپیوتر و در یک فایل SQLite نگه داشته می‌شوند:

`%APPDATA%\com.focusrecall.app\focus-recall.db`

داده‌های IELTS در جدول‌های جداگانهٔ همین فایل ذخیره می‌شوند و فایل‌های صوتی/رسانه‌ای در پوشهٔ `assets` قرار می‌گیرند. پشتیبان روزانه علاوه بر payload اصلی، این جدول‌ها و فایل‌های رسانه را هم در بر می‌گیرد.

در اولین اجرا، اگر فایل نسخهٔ قدیمی در `%APPDATA%\Focus Recall` باشد، به جای تازه کپی می‌شود. هر روز یک پشتیبان خودکار هم گرفته می‌شود. از تنظیمات می‌توانید فایل پشتیبان JSON بگیرید یا برگردانید. زبان پیش‌فرض انگلیسی (چپ‌به‌راست) است؛ فارسی از تنظیمات در دسترس است.

## ساخت با GitHub Actions

ورک‌فلو `.github/workflows/release.yml` با هر تگ `v*` یا اجرای دستی از تب Actions، نسخهٔ ویندوز را می‌سازد و فایل `.exe` را به بخش Releases همان تگ اضافه می‌کند:

```bash
git tag v0.4.0
git push origin v0.4.0
```

## فناوری‌ها

React 18، Tailwind CSS v4، کامپوننت‌های shadcn/ui، Framer Motion و Tauri 2 (Rust و WebView2). تست‌ها با Vitest و Testing Library اجرا می‌شوند.

</div>

<a id="english"></a>

## English

Desktop and PWA app for IELTS practice, active recall and spaced-repetition review, with optional local speech engines, optional AI feedback, and folder-based sync.

### Features

- **Today:** study goal, countdown, active phase, a daily plan with 15/30/60-minute sessions, and due memory reviews.
- **Practice:** Tests, Writing, Speaking, and Active Recall tabs. Reading/Listening have a timed runner, autosaved attempts, scoring, review, and an error book. Writing has timed drafts, history, model answers, and rubric self-assessment. Speaking has preparation and speaking timers, recording, playback, rubric self-assessment, optional local transcription (TinyASR), and optional model-answer playback (Pokka). Active Recall supports short answers, free recall, teach-back, timed quizzes, and interleaved sessions.
- **Review:** a memory dashboard with due cards, a time budget, leech cards, a 7-day forecast, an error-retry queue, and error-to-FSRS-card creation, alongside daily flashcard review.
- **Plan:** study phases, weekly time per skill, mock-test dates, and goal editing.
- **Progress:** an evidence-based readiness report, overall band and likely range, band trend, mock history, full-mock recording, Writing/Speaking criteria, memory progress, question-type accuracy, error breakdown, and weekly load.
- **Library:** import PDF/EPUB/text/links, a Reader, highlights and notes, highlight-to-FSRS-card creation, content JSON export/import, full backups, and the Anki migration entry point.
- **Settings:** light/dark theme, English (default) and Persian, start with Windows, backups, optional AI feedback, and optional local speech engines (Pokka and TinyASR). Setup is documented in [docs/speech-engines.md](docs/speech-engines.md).
- **PWA and mobile:** installable web build with an offline service worker, bottom navigation on narrow screens, a daily reminder, and manual folder-based sync through a cloud-drive folder. See [docs/pwa-and-sync.md](docs/pwa-and-sync.md).
- **Legacy data:** tasks, habits, goals, books, and notes from earlier versions are preserved, hidden from the new navigation, and included in JSON export.

### Shortcuts

| Key | Action |
| --- | --- |
| `1` to `6` | Go to a page |
| `T` | Toggle theme |
| `L` | Toggle language |
| `?` | Shortcut help |
| `Ctrl + K` | Search everything |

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
npm run verify:pwa # check the PWA output after a build
npm run verify:release # check release versions and documents
```

A ready installer is attached to the [Releases](../../releases) page of this repository.

Release guide: [docs/release-checklist.md](docs/release-checklist.md) · Changes: [CHANGELOG.md](CHANGELOG.md) · Third-party notices: [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)

### Data

All data stays on your computer in one SQLite file:

`%APPDATA%\com.focusrecall.app\focus-recall.db`

IELTS entities live in separate tables in the same file, while audio and media files live in the `assets` directory. The daily backup includes those tables and assets as well as the main payload.

On first launch, the app copies the file from the old location (`%APPDATA%\Focus Recall`) if it exists. A daily backup is kept. Settings can export or import a JSON backup. The default language is English (left-to-right); Persian is available in Settings.

### Build with GitHub Actions

The workflow in `.github/workflows/release.yml` runs on any `v*` tag or from the Actions tab. It builds the Windows app and attaches the `.exe` to the release for that tag:

```bash
git tag v0.4.0
git push origin v0.4.0
```

### Tech stack

React 18, Tailwind CSS v4, shadcn/ui components, Framer Motion, and Tauri 2 (Rust and WebView2). Tests run with Vitest and Testing Library.
