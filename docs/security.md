# امنیت و حریم خصوصی

این سند سیاست‌های امنیتی پیاده‌شده و کارهای باقی‌مانده را نگه می‌دارد. با هر
قطعهٔ فاز ۱۳ به‌روزرسانی می‌شود.

## URL و لینک‌ها

- `src/lib/security.js` تنها طرح‌های `http:` و `https:` را برای لینک‌های وب
  می‌پذیرد؛ `javascript:`، `data:`، `file:` و مسیرهای نسبی رد می‌شوند.
- URLهای دارای نام کاربری/رمز (`user:pass@host`) رد می‌شوند.
- Library قبل از ذخیرهٔ لینک و قبل از باز کردن آن همان سیاست را اعمال می‌کند.
- در Tauri، `open_external` در Rust دوباره طرح را بررسی می‌کند
  (`http`، `https`، `mailto`).
- لینک‌های داخل کارت‌ها هم در `CardView` فقط `http(s)` و `mailto` را باز
  می‌کنند.

## سرویس AI

- ارائه‌دهندهٔ پیش‌فرض رایگان است و نیازی به حساب ندارد.
- ارسال متن/Transcript فقط با رضایت صریح (`ai.consent`) انجام می‌شود.
- Endpoint سفارشی باید HTTPS باشد؛ HTTP فقط برای `localhost`، `127.0.0.1` و
  `::1` مجاز است تا کلید API در شبکهٔ باز ارسال نشود.
- کلید API در `localStorage` با کلید `focus-recall:ai-key` نگه داشته می‌شود و
  در `exportData`، بستهٔ محتوای JSON و Snapshot همگام‌سازی قرار نمی‌گیرد.
- `requestAi` فقط چت‌کامپلیشن OpenAI-compatible را صدا می‌زند و پاسخ را به
  صورت متن نشان می‌دهد؛ HTML پاسخ به‌صورت خام تزریق نمی‌شود.

## CSP

CSP مرورگر (`index.html`) و Tauri (`tauri.conf.json`) یکسان‌اند:

```text
default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:;
media-src 'self' data: blob:; font-src 'self' data:;
script-src 'self' 'wasm-unsafe-eval'; worker-src 'self';
connect-src 'self' https: http://localhost:* http://127.0.0.1:*;
object-src 'none'; base-uri 'none'; form-action 'none'
```

- `connect-src` گسترده است چون کاربر می‌تواند Provider سازگار با OpenAI را
  وارد کند؛ سیاست HTTPS در کد (`safeAiBaseUrl`) اعمال می‌شود.
- `object-src`، `base-uri` و `form-action` بسته‌اند.
- `unsafe-inline` فقط برای استایل است؛ اسکریپت درون‌خطی مجاز نیست.

## فایل‌ها، پشتیبان و همگام‌سازی

- Backup کامل و Restore فقط داخل پوشهٔ backup برنامه انجام می‌شود
  (`restoreBackup` مسیرهای بیرون از آن را رد می‌کند).
- Restore قبل از جای‌گذاری، manifest، نسخهٔ schema و integrity دیتابیس را بررسی
  می‌کند و نسخهٔ ایمنی می‌سازد.
- Snapshot همگام‌سازی فقط با نام ثابت `focus-recall-sync.json` در پوشهٔ
  انتخاب‌شده نوشته می‌شود؛ نوشتن اتمیک است (فایل موقت + rename).
- Pull قبل از اعمال، backup کامل می‌گیرد و Attemptهای finished را دوباره
  نمی‌نویسد.
- مدل‌ها و فایل‌های asset در Git نیستند؛ Snapshot همگام‌سازی فقط JSON است.

## برنامه‌های کمکی صدا

- Pokka و TinyASR به‌صورت فرایند جداگانه اجرا می‌شوند و به بدنهٔ برنامه لینک
  نمی‌شوند.
- مسیر helper و مدل‌ها توسط کاربر انتخاب می‌شود؛ برنامه فقط فایل‌های وجود
  داشته را اجرا می‌کند.
- خروجی/خطای helper به ۶۰۰ نویسه محدود و در صورت خطا نمایش داده می‌شود.
- مدل‌ها از `.gz` باز می‌شوند و در پوشهٔ دادهٔ برنامه (`speech-models`) ذخیره
  می‌شوند.
- فقط فایل‌های `.tzf.gz` و `.onnx.gz` پذیرفته می‌شوند؛ نام مقصد از آخرین جزء
  نام فایل مبدأ ساخته می‌شود و امکان نوشتن خارج از پوشه یا با پسوند دلخواه
  وجود ندارد.

## API Key و رازها

- کلید API فقط در `localStorage` مرورگر/WebView با کلید
  `focus-recall:ai-key` ذخیره می‌شود و هیچ‌گاه وارد `cfg`، خروجی JSON،
  Snapshot همگام‌سازی یا Backup کامل نمی‌شود.
- ورودی کلید از نوع `password` است و در هیچ‌جا `console.log` نمی‌شود
  (به‌طور کلی در کد برنامه `console.log` وجود ندارد).
- کلید فقط در هدر `Authorization` درخواست به Provider سفارشی استفاده می‌شود.
- درخواست بدون رضایت (`ai.consent`) اصلاً ساخته نمی‌شود.

## Tauri: Capabilities و مجوزها

`src-tauri/capabilities/default.json` فقط این‌ها را می‌دهد:

- `core:default`
- کنترل‌های پنجرهٔ اصلی: drag، minimize، toggle-maximize، is-maximized،
  set-title، close، destroy
- `core:event:allow-listen`
- `updater:default` و `process:default`

هیچ Plugin برای `fs`، `shell`، `http` یا `dialog` مجاز نیست و دستورهای سفارشی
همه از `main.rs`/`speech.rs`/`sync.rs` می‌آیند. `withGlobalTauri` فعال نیست
و CSP هم اعمال می‌شود.

## لاگ‌ها و پیام‌های خطا

- کد فرانت‌اند از `console.log` استفاده نمی‌کند؛ خطاها به‌صورت Toast/متن در
  UI نمایش داده می‌شوند.
- خطای Helperهای صدا به ۶۰۰ نویسه محدود شده و خطای Provider به ۳۰۰ نویسه.
- خطاهای Backup/Sync پیام‌های محلی هستند و مسیر مدل/کلید را برنمی‌گردانند.

## Audit وابستگی‌ها

- `npm audit` کامل در 13A: **۰ آسیب‌پذیری**.
- بررسی Rust (`cargo audit` در صورت نصب) در قطعه‌های بعدی ثبت می‌شود.

## کارهای باقی‌مانده (13B و بعد)

- مرور Rust (cargo audit در صورت نصب)
- Error Boundary و رفتار خطای ذخیره‌سازی
- تست Backup/Restore و Migration در مقیاس
- بررسی دسترس‌پذیری و RTL
- حذف کدهای منسوخ و چک‌لیست انتشار
