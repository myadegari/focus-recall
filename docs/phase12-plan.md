# تقسیم فاز ۱۲ به قطعه‌های کوچک

برای جلوگیری از خطای سقف درخواست مدل و کوچک‌تر شدن دامنهٔ هر تغییر، فاز ۱۲
به پنج قطعهٔ مستقل شکسته شد. هر قطعه باید جداگانه تست شود و در صورت تأیید،
جداگانه commit شود.

| قطعه | دامنه | فایل‌های اصلی | وضعیت |
| --- | --- | --- | --- |
| **12A1** | هستهٔ PWA: manifest، آیکون‌ها، متاتگ‌ها، service worker و ثبت آن | `public/manifest.webmanifest`، `public/sw.js`، آیکون‌ها، `src/lib/pwa.js`، `index.html`، `main.jsx` | پیاده‌سازی و commit شد |
| **12A2** | رابط PWA: دکمهٔ نصب/وضعیت نصب و بنر آفلاین | `AppSettings.jsx`، `App.jsx`، `src/lib/pwa.js`، `src/lib/pwa.test.js` | پیاده‌سازی و commit شد |
| **12A3** | اعتبارسنجی PWA و build | `scripts/verify-pwa.mjs`، `package.json`، `dist` | پیاده‌سازی و commit شد |
| **12B** | موبایل و ناوبری | `MobileNav.jsx`، تغییرات `App.jsx`، `h-dvh`، safe-area، CSS `body`، `phase12b.test.jsx` | بررسی، تکمیل و commit شد |
| **12C** | یادآور روزانه | `src/lib/reminder.js`، `AppSettings.jsx`، افکت یادآور در `App.jsx`، `reminder` در `cfg`، `phase12.test.jsx` | پیاده‌سازی و commit شد |
| **12D** | همگام‌سازی با پوشه | `src-tauri/src/sync.rs`، `src/lib/sync.js`، `DataPanel.jsx`، bridge در `tauri.js`، `phase12d.test.jsx` | بررسی، تکمیل و commit شد |
| **12E** | مستندات و جمع‌بندی | `docs/pwa-and-sync.md`، README، `docs/phase-audit.md`، تستهای نهایی | کامل و commit شد |

## اعتبارسنجی هر قطعه

- **12A1:** `npm run build` و وجود `manifest.webmanifest` / `sw.js` / آیکون‌ها در `dist`
- **12A2:** تست‌های `pwa.test.jsx` (حالت standalone، رویدادهای آنلاین/آفلاین، نصب) و `phase12.test.jsx`؛ دکمهٔ نصب در Settings در نسخهٔ دسکتاپ پنهان است
- **12A3:** `npm run build` و `npm run verify:pwa`؛ همچنین سرو محلی با `vite preview` و بررسی پاسخ ۲۰۰ برای `/`، `/manifest.webmanifest`، `/sw.js` و `/icon-192.png`

## نتیجهٔ 12A3

```
ok: true
manifest: { name: "Focus Recall", display: "standalone", icons: 3 }
serviceWorker: { bytes: 1809 }
headTags: true
```

سرو محلی روی `http://localhost:4173`:

- `/` → `text/html` ۲۰۰
- `/manifest.webmanifest` → `application/manifest+json` ۲۰۰
- `/sw.js` → `text/javascript` ۲۰۰
- `/icon-192.png` → `image/png` ۲۰۰

از این به بعد بعد از هر تغییر PWA این دو دستور کافی است:

```powershell
npm run build
npm run verify:pwa
```
- **12B:** تست‌های `app.test.jsx` برای هفت صفحه و ناوبری
- **12C:** `src/lib/reminder.test.js` و `src/phase12.test.jsx`

## نتیجهٔ 12B (بررسی کامل)

- ناوبری پایین صفحه فقط در عرض ≤ 860px نمایش داده می‌شود و سایدبار پنهان می‌شود.
- هر هفت صفحه (شش صفحهٔ مطالعه + Settings) در نوار پایین هستند.
- `aria-label` ناوبری حالا از ترجمه (`mainNav`) می‌آید.
- safe-area بالا به محتوای اصلی اضافه شد (`env(safe-area-inset-top)`) تا در
  حالت standalone موبایل، محتوا زیر نوار وضعیت نرود.
- بنر آفلاین در عرض باریک بالای نوار پایین قرار می‌گیرد (`bottom-20`).
- تست `phase12b.test.jsx` پنهان‌شدن سایدبار، وجود ۷ دکمه و جابه‌جایی بین
  Practice و Settings را بررسی می‌کند.

## نتیجهٔ 12C (بررسی و تکمیل)

- هستهٔ یادآور از قبل در `src/lib/reminder.js` و افکت `App.jsx` بود.
- تکمیل شد: هنگام روشن‌کردن یادآور، اگر مجوز اعلان هنوز گرفته نشده باشد،
  درخواست مجوز به‌صورت خودکار (در همان کلیک کاربر) انجام می‌شود.
- تست یکپارچه اضافه شد: با یادآور فعال در ساعت `00:00`، اعلان ساخته می‌شود
  و `lastNotified` برای امروز ذخیره می‌شود.
- تست‌های `reminder.test.js` حالت‌های زمانی را پوشش می‌دهند.

## نتیجهٔ 12D (بررسی کامل)

- Push قبل از نوشتن، Snapshot موجود در پوشه را می‌خواند. اگر Snapshot وجود
  داشته باشد، تاریخ آن نمایش داده می‌شود و کاربر باید جایگزینی را تأیید کند
  (جلوگیری از بازنویسی ناخواستهٔ دادهٔ دستگاه دیگر).
- دکمه‌های «انتخاب پوشه»، Push و Pull در نسخهٔ مرورگر غیرفعال‌اند و پیام
  «فقط در نسخهٔ دسکتاپ» نمایش داده می‌شود.
- در Pull، Attemptهای finished دوباره نوشته نمی‌شوند (چون در کلاینت و Rust
  تغییرناپذیرند) و بقیهٔ موجودیت‌ها upsert می‌شوند.
- تست‌های جدید:
  - UI: Push یک Snapshot با payload و موجودیت‌ها (شامل منبع IELTS) می‌سازد.
  - UI: پیام عدم دسترسی در مرورگر نمایش داده می‌شود.
  - lib: Attempt تمام‌شده هنگام Pull نادیده گرفته می‌شود.
- تست‌های Rust اتمیک‌بودن نوشتن و خطای پوشهٔ ناموجود را پوشش می‌دهند.
- **12D:** `src/lib/sync.test.js` و تست‌های Rust `sync_write` / `sync_read`
- **12E:** اجرای کامل `npm test`، `cargo test`، `lint`، `typecheck` و `build`

## نکته‌های مهم برای ادامه

- در تست `sync`، Attemptهای تمام‌شده هنگام Pull دوباره نوشته نمی‌شوند؛ این
  مورد در `applySyncData` هندل شده است تا Pull دوباره روی آیتم‌های
  تغییرناپذیر خطا ندهد.
- محتوای `sync` شامل assetهای صوتی/سندی نیست؛ برای انتقال کامل فایل‌ها از
  Full backup استفاده شود.
- یادآور فقط وقتی برنامه باز یا PWA در حال اجراست کار می‌کند؛ زمان‌بندی
  پس‌زمینهٔ سیستم‌عامل پیاده نشده است.
- همهٔ قطعه‌های فاز ۱۲ جداگانه commit شده‌اند (بدون push).

## نتیجهٔ 12E (جمع‌بندی فاز ۱۲)

اعتبارسنجی نهایی روی همین درخت کاری:

| بررسی | نتیجه |
| --- | --- |
| `npm test` | ۳۹ فایل، ۲۲۰ تست موفق |
| `npm run lint` | ۰ خطا، ۳۲ هشدار موجود |
| `npm run typecheck` | موفق |
| `npm run build` | موفق |
| `npm run verify:pwa` | موفق؛ manifest، ۳ آیکون، service worker و متاتگ‌ها |
| `cargo test --manifest-path src-tauri/Cargo.toml` | ۱۳ تست موفق |

### جمع وضعیت فاز ۱۲

- 12A1 تا 12A3: PWA، نصب، service worker، اعتبارسنجی — کامل
- 12B: ناوبری موبایل و safe-area — کامل
- 12C: یادآور روزانه — کامل
- 12D: همگام‌سازی پوشه‌ای — کامل
- 12E: مستندات و اعتبارسنجی نهایی — کامل

### محدودیت‌های شناخته‌شده (برای فازهای بعد)

- یادآور پس‌زمینه وقتی برنامه کاملاً بسته است کار نمی‌کند.
- Sync دوطرفهٔ خودکار نیست و تعارض‌ها را حل نمی‌کند؛ Push/Pull دستی است.
- فایل‌های asset (صوت، PDF و...) در Snapshot همگام‌سازی نیستند.
