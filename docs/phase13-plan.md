# تقسیم فاز ۱۳ به قطعه‌های کوچک

فاز ۱۳ از پلن محصول: سخت‌سازی، عملکرد، امنیت و انتشار. برای جلوگیری از
درخواست‌های بزرگ و خطای سقف درخواست مدل، به هفت قطعهٔ کوچک شکسته شد. هر
قطعه جداگانه تست و commit می‌شود.

| قطعه | دامنه | وضعیت |
| --- | --- | --- |
| **13A** | امنیت ۱: سیاست URL برای لینک‌ها و Endpoint هوش مصنوعی، بررسی CSP و Audit وابستگی‌ها | کامل و commit شد |
| **13B** | امنیت ۲: رازها، API Key، مسیر فایل‌ها، مرز helperها، مرور Capabilities و سند تهدیدها | کامل و commit شد |
| **13C** | قابلیت اطمینان و داده: Error Boundary، خطای ذخیره‌سازی، Backup/Restore، Migration و تغییرناپذیری | کامل و commit شد |
| **13D** | عملکرد: Lazy-load صفحه‌ها/تب‌های سنگین، کاهش باندل اولیه، بررسی chunkها | کامل و commit شد |
| **13E** | دسترس‌پذیری: کیبورد، Screen Reader، فوکوس، RTL و کاهش حرکت | کامل و commit شد |
| **13F** | پاک‌سازی و انتشار: کدهای منسوخ، مستندات، نسخه/CHANGELOG، Third-party notices، چک‌لیست انتشار | کامل و commit شد |
| **13G** | اعتبارسنجی نهایی: همهٔ تست‌ها، Rust، PWA، build و جمع‌بندی | کامل و commit شد |

## 13A — امنیت ۱ (شروع‌شده)

### کارها
- افزودن سیاست مشترک URL در `src/lib/security.js`
- الزام HTTPS برای AI Endpointهای غیرمحلی (HTTP فقط برای localhost)
- رد کردن URLهای دارای نام کاربری/رمز در لینک‌ها
- اعتبارسنجی لینک قبل از ذخیره و قبل از باز کردن در Library
- بررسی یکسان بودن CSP مرورگر و Tauri
- بررسی وابستگی‌ها با `npm audit`

### دلیل این کارها
- لینک‌های کاربر/بستهٔ محتوا می‌توانند `javascript:` یا `data:` باشند؛ اعتبارسنجی
  قبل از `window.open` و `open_external` جلوی اجرای اسکریپت/باز کردن طرح‌های
  ناخواسته را می‌گیرد.
- URL سازگار با OpenAI می‌تواند کلید API را حمل کند؛ درخواست HTTP به میزبان
  غیرمحلی کلید را در شبکه لو می‌دهد.
- CSP فعلی در هر دو محمل یکسان است؛ بازبینی شد و بدون تغییر باقی می‌ماند.

### اعتبارسنجی 13A
- `src/lib/security.test.js`
- تست‌های `src/ielts/ai.test.js` برای Endpoint ناامن و localhost
- `npm run lint` و `npm run typecheck`
- `npm audit --omit=dev`
- `npm run build` (برای اطمینان از CSP/باندل)

### نتیجهٔ اعتبارسنجی 13A

- `npm audit --omit=dev`: ۰ آسیب‌پذیری
- `npm test`: ۴۰ فایل، ۲۲۴ تست موفق
- `npm run lint`: ۰ خطا
- `npm run typecheck`: موفق
- `npm run build`: موفق
- CSP مرورگر و Tauri یکسان و بدون تغییر باقی ماند

- `npm audit` کامل: ۰ آسیب‌پذیری

## 13B — امنیت ۲ (کامل)

- مرور `capabilities/default.json`: فقط core، کنترل‌های پنجره، listen و
  updater/process؛ بدون fs/shell/http/dialog plugin.
- بررسی Tauri config: `withGlobalTauri` فعال نیست و CSP اعمال می‌شود.
- بررسی API Key: فقط در `localStorage` با کلید `focus-recall:ai-key`؛ در
  `cfg`، خروجی JSON، Sync و Backup کامل نیست؛ در Console لاگ نمی‌شود.
- بررسی لاگ‌ها: `console.log` در کد برنامه وجود ندارد.
- سخت‌سازی ورود مدل صوتی: فقط `.tzf.gz` و `.onnx.gz` پذیرفته می‌شود؛ نام
  مقصد از نام فایل مبدأ می‌آید و `.part` اتمیک است.
- تست Rust جدید: `speech::tests::imports_only_gzipped_tzf_and_onnx_models`.
- به‌روزرسانی `docs/security.md` با بخش‌های API Key، Capabilities و لاگ‌ها.

### نتیجهٔ اعتبارسنجی 13B
- `cargo test speech::`: ۳ تست موفق
- `cargo test` کامل: ۱۴ تست موفق

## 13C — قابلیت اطمینان و داده (کامل)

- Error Boundary سراسری (AppErrorBoundary) و Error Boundary صفحه‌ای در App:
  خطای رندر، صفحهٔ سفید ایجاد نمی‌کند و با تغییر صفحه یا Try again بازیابی می‌شود.
- ذخیره‌سازی IELTS: خطای پر بودن/در دسترس نبودن localStorage دیگر throw نمی‌کند؛
  همهٔ مسیرهای نوشتن (put/remove/restore/asset/backup) {ok:false} برمی‌گردانند.
- پشتیبان/بازیابی و Migration: تست‌های موجود Repository و Rust بازبینی شدند
  (Backup کامل با asset، Restore، migration از v1، تغییرناپذیری Attempt).
- تست جدید: ErrorBoundary (نمایش fallback و بازیابی با تغییر resetKey)
- تست جدید: گزارش خطای ذخیره‌سازی به‌جای throw شدن در Repository

### نتیجهٔ اعتبارسنجی 13C
- npm test: ۴۱ فایل، ۲۲۶ تست موفق
- npm run lint: ۰ خطا
- npm run typecheck: موفق
- npm run build: موفق

## 13D — عملکرد و باندل (کامل)

- صفحه‌های اصلی (Today، Practice، Review، Plan، Progress، Library، Settings)
  با React.lazy بارگذاری می‌شوند؛ هر صفحه chunk جداگانه دارد.
- تب‌های سنگین Practice (TestRunner، WritingLab، SpeakingLab، RecallLab) نیز
  lazy هستند.
- کتابخانه‌های پایه در chunkهای پایدار جدا شدند: vendor-react، vendor-motion،
  vendor-radix، vendor-ui و vendor-tauri.
- PDF.js همچنان فقط هنگام باز کردن یک سند PDF بارگذاری می‌شود.

### نتیجهٔ باندل
- قبل: chunk اصلی ۱٬۰۳۳٫۴۶ kB (gzip ۳۲۷٫۹۲ kB)
- بعد: chunk اصلی ۲۲۱٫۵۲ kB (gzip ۷۵٫۴۱ kB)
- chunkهای پایه: react ۱۶۶٫۳۰ (gzip ۵۴٫۷۷)، motion ۱۱۴٫۶۴ (۳۷٫۸۶)،
  radix ۸۹٫۲۳ (۲۹٫۱۹)، ui ۲۱٫۰۴ (۷٫۱۵)، tauri ۱۷٫۸۷ (۴٫۷۰)
- جمع اولیهٔ JS بعد از lazy-loading حدود ۶۳۰٫۶۰ kB (gzip ۲۰۹٫۰۸) در مقابل
  ۱٬۰۳۳٫۴۶ kB (gzip ۳۲۷٫۹۲) قبل؛ حدود ۳۹٪ کاهش در gzip.
- PDF chunk (۵۵۸٫۱۳ kB) فقط در صورت باز کردن PDF دانلود می‌شود؛ حد هشدار
  chunk روی ۶۵۰ تنظیم شد.

### نتیجهٔ اعتبارسنجی 13D
- npm test: ۴۱ فایل، ۲۲۶ تست موفق (تست‌های ناوبری، lazy pages را پوشش می‌دهند)
- npm run lint: ۰ خطا
- npm run typecheck: موفق
- npm run build: موفق و بدون هشدار chunk

## 13E — دسترس‌پذیری (کامل)

- لینک پرش به محتوای اصلی (Skip to main content) با ظاهر شدن در فوکوس.
- main دارای id="main-content" و tabIndex=-1 است؛ با تغییر صفحه فوکوس به
  main منتقل می‌شود تا Screen Reader زمینهٔ صفحهٔ جدید را اعلام کند.
- زبان و جهت اولیهٔ index.html به en/ltr تغییر کرد (هماهنگ با زبان پیش‌فرض)؛
  store بعد از راه‌اندازی lang/dir واقعی را اعمال می‌کند.
- Textarea پاسخ Recall برچسب aria-label گرفت.
- TabsList صفحهٔ Practice برچسب aria-label گرفت.
- Bar: با label به role=progressbar و aria-valuenow تبدیل می‌شود؛ بدون
  label از دید Screen Reader پنهان است. Progress بار مرور فلش‌کارت و
  بهینه‌ساز FSRS برچسب گرفتند.
- دکمهٔ بستن Dialog از right به end تغییر کرد (سازگار با RTL).
- دکمه‌های Toast و MobileNav حلقهٔ فوکوس visible گرفتند.
- بررسی شد که دکمه‌های icon-only دارای aria-label هستند و آیکون‌ها به‌صورت
  پیش‌فرض aria-hidden هستند.
- تست جدید phase13e: skip link، انتقال فوکوس به main و برچسب Bar.

### نتیجهٔ اعتبارسنجی 13E
- npm test: ۴۲ فایل، ۲۲۸ تست موفق
- npm run lint: ۰ خطا
- npm run typecheck: موفق
- npm run build: موفق

## 13F — پاک‌سازی و انتشار (کامل)

- حذف کدهای منسوخ:
  - صفحه‌های قدیمی بهره‌وری: AllTasks، Focus، Goals، Habits، History، Reading، Today
  - زیرصفحه‌های views/history
  - کامپوننت‌های وابسته: NewTaskDialog، ReturnDialog، ReferencesDialog، TaskPropStrip،
    GradeButtons، PeriodReview، PriorityMark، Streak، StudyPick
  - آیکون‌های بدون استفاده: bell-ring، kanban، moon، pencil، skip-forward
  - داده‌های قدیمی در store و خروجی JSON همچنان حفظ می‌شوند (سازگاری عقب‌رو).
- نسخه به ۰٫۴٫۰ رسید: package.json، package-lock.json، tauri.conf.json،
  Cargo.toml، Cargo.lock و مثال‌های tag در README.
- CHANGELOG.md با خلاصهٔ ۰٫۴٫۰ و محدودیت‌ها اضافه شد.
- THIRD-PARTY-NOTICES.md برای وابستگی‌های JS/Rust، فونت، آیکون‌ها، Pokka و TinyASR
  اضافه شد.
- docs/release-checklist.md با مراحل تست، انتشار، updater، لایسنس و rollback
  اضافه شد.
- README به‌روزرسانی شد: معرفی فعلی، لینک CHANGELOG و راهنمای انتشار.
- یادآوری: لایسنس خود برنامه هنوز انتخاب نشده است و باید قبل از انتشار عمومی
  مشخص شود.

### نتیجهٔ اعتبارسنجی 13F
- npm test: ۴۲ فایل، ۲۲۸ تست موفق
- npm run lint: ۰ خطا، ۲۵ هشدار (قبلاً ۳۲؛ حذف viewهای قدیمی آن‌ها را کم کرد)
- npm run typecheck: موفق
- npm run build: موفق
- cargo test: ۱۴ تست موفق

## 13G — اعتبارسنجی نهایی (کامل)

- اسکریپت جدید scripts/verify-release.mjs و دستور npm run verify:release:
  - یکسانی نسخه در package.json، package-lock.json، tauri.conf.json،
    Cargo.toml و Cargo.lock
  - وجود بخش نسخه در CHANGELOG و اشارهٔ README به tag و راهنمای انتشار
  - وجود فایل‌های انتشار، PWA و helperهای صدا
- README و release checklist به verify:release به‌روزرسانی شدند.

### نتیجهٔ اعتبارسنجی نهایی
- npm test: ۴۲ فایل، ۲۲۸ تست موفق (پس از یک اجرای موازی که یک تست در آن
  fail شد؛ اجرای مستقل دوباره کامل پاس شد)
- npm run lint: ۰ خطا، ۲۵ هشدار
- npm run typecheck: موفق
- npm run build: موفق
- npm run verify:pwa: موفق
- npm run verify:release: موفق (نسخه ۰٫۴٫۰)
- cargo test: ۱۴ تست موفق
- npm audit: ۰ آسیب‌پذیری

### اعتبارسنجی که در این مرحله انجام نشد
- ساخت نصب‌کنندهٔ ویندوز با npm run dist
- تست دستی نصب/ارتقا روی ویندوز تازه
- تست device واقعی PWA روی HTTPS
- تست کامل مکالمه/ضبط در محیط واقعی
این موارد در docs/release-checklist.md به‌عنوان مراحل انتشار ثبت شده‌اند.
