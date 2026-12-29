# موتورهای محلی گفتار

Focus Recall دو موتور صوتی **اختیاری** دارد:

| موتور | کار | لایسنس | محل اجرا |
| --- | --- | --- | --- |
| **Pokka** | متن → صدا (TTS) | Apache-2.0 (به‌همراه اجزای CC-BY و صدای‌های با لایسنس خودشان) | فرایند جداگانهٔ `pokka-tts` |
| **TinyASR** | صدا → متن (ASR) | GPL-3.0-or-later با استثنای App Store | فرایند جداگانهٔ `tinyasr-cli` |

هیچ‌کدام به‌صورت کتابخانه به بدنهٔ برنامه لینک نمی‌شوند و وزن مدل‌ها در Git قرار نمی‌گیرد. برنامه فقط این دو برنامهٔ کمکی را با فایل اجرا می‌کند و داده را از طریق فایل موقت و base64 جابه‌جا می‌کند. بنابراین:

- اگر TinyASR را توزیع کنی، تعهدات GPL متوجه خود `tinyasr-cli` و مدل‌هاست؛ سورس این helper در همین مخزن قرار دارد.
- مدل‌ها جداگانه توسط کاربر دانلود می‌شوند.

## ۱. ساخت برنامه‌های کمکی

پیش‌نیاز: Rust toolchain.

```powershell
# از ریشهٔ پروژه
cargo build --release --manifest-path src-tauri/engines/Cargo.toml -p pokka-tts
cargo build --release --manifest-path src-tauri/engines/Cargo.toml -p tinyasr-cli
```

خروجی‌ها:

```text
src-tauri/engines/target/release/pokka-tts.exe
src-tauri/engines/target/release/tinyasr-cli.exe
```

بررسی سریع:

```powershell
src-tauri\engines\target\release\tinyasr-cli.exe --version
```

## ۲. مدل Pokka (متن به گفتار)

1. پوشهٔ `pokka-mini-q8` را از [HuggingFace bgub/pokka](https://huggingface.co/bgub/pokka/tree/main/pokka-mini-q8) دانلود کن. این پوشه باید شامل `config.json`، `model.safetensors`، `tokenizer-v5.json`، پوشهٔ `assets` و پوشهٔ `voices` باشد.
2. `pokka-tts.exe` را بساز (بخش ۱).
3. در برنامه: **Settings → Local speech engines**:
   - **Text-to-speech**: `Pokka (local)`
   - **Pokka helper**: مسیر `pokka-tts.exe`
   - **Pokka model folder**: مسیر پوشهٔ `pokka-mini-q8`
   - **Voice**: یکی از صداها؛ مثلاً `en-us-f`، `en-gb-f`، `fa`
   - **Backend**: معمولاً `CPU`؛ روی Apple Silicon می‌توان `Metal` زد
4. دکمهٔ **Test voice** جملهٔ آزمایشی را می‌سازد و پخش می‌کند.

مدل کامل‌تر `pokka-q8` هم قابل استفاده است؛ فقط پوشهٔ آن را انتخاب کن. صدای `fa` فارسی است و برای IELTS عمدتاً از `en-us-*` / `en-gb-*` / `en-au-m` استفاده می‌شود.

## ۳. مدل TinyASR (گفتار به متن)

1. از [dkaraush/tinyasr](https://github.com/dkaraush/tinyasr/tree/main/models) این دو فایل را بگیر:
   - `en-fa.tzf.gz` (که از قبل داری)
   - `silero_vad.onnx.gz` (لازم است؛ بدون آن مدل بارگذاری نمی‌شود)
   - `tinylid.bin.gz` فقط اگر تشخیص خودکار زبان بخواهی؛ برنامه فعلاً زبان را مستقیم انتخاب می‌کند و به آن نیاز ندارد.
2. در **Settings → Local speech engines**:
   - **Local speech-to-text** را روشن کن.
   - **TinyASR helper**: `tinyasr-cli.exe`
   - کنار **TinyASR model** دکمهٔ **Import .gz model** را بزن و `en-fa.tzf.gz` را انتخاب کن. برنامه فایل را در
     `%APPDATA%\com.focusrecall.app\speech-models\en-fa.tzf` باز می‌کند.
   - کنار **Silero VAD model** دکمهٔ **Import .gz model** را بزن و `silero_vad.onnx.gz` را انتخاب کن.
   - **Recognition language**: English یا Persian.
3. اگر فایل‌ها را خودت از قبل باز کرده‌ای، می‌توانی با **Browse** مسیر `.tzf` و `.onnx` بازشده را انتخاب کنی.

## ۴. استفاده در برنامه

- **Speaking Lab:** بعد از ضبط، دکمهٔ **Transcribe with TinyASR** ظاهر می‌شود. متن پیاده در فیلد Transcript قرار می‌گیرد و می‌تواند مبنای **AI feedback** باشد.
- بعد از Transcribe، **Speaking metrics** نمایش داده می‌شود: تعداد واژه، سرعت (واژه در دقیقه)، مجموع مکث‌ها و طولانی‌ترین مکث. این‌ها از زمان‌بندی واژه‌ها می‌آیند و **نمرهٔ تلفظ نیستند**.
- در بخش **Model answer**، اگر TTS محلی فعال باشد، دکمهٔ **Play model answer (Pokka)** پاسخ نمونه را پخش می‌کند.

## ۵. محدودیت‌ها

- TinyASR فقط رونویسی می‌کند؛ امتیاز تلفظ یا روانی نمی‌دهد. اعداد بالا تخمینی‌اند.
- رونویسی به یک زبان در هر درخواست محدود است؛ زبان را در تنظیمات انتخاب کن.
- داده‌های ضبط‌شده به ۱۰ دقیقه محدود شده‌اند.
- TTS برای هر قطعه حداکثر ۶۰۰۰ نویسه است؛ متن‌های بلندتر باید تکه‌تکه شوند.
- برای GPU لازم است build با ویژگی‌های `wgpu-gpu` (در Cargo.toml مصرف‌کننده) فعال شود؛ helper فعلی با بک‌اند CPU هم کار می‌کند.
- در مرورگر (بدون Tauri) این بخش فقط تنظیمات را نشان می‌دهد و دکمه‌های اجرا غیرفعال‌اند.

## ۶. عیب‌یابی

- `the text-to-speech engine was not found` → مسیر helper را درست کن یا با `cargo build` بسازش.
- `the Pokka model folder was not found` → باید پوشهٔ شامل `config.json` انتخاب شود، نه خود فایل مدل.
- `could not load the TinyASR models` → احتمالاً فایل `.tzf` فشرده (.gz) انتخاب شده یا `silero_vad.onnx` ارسال نشده.
- خطای timeout → مدل بزرگ‌تر یا GPU/Threads بیشتر؛ محدودیت فعلی ۱۸۰ ثانیه برای TTS و ۳۰۰ ثانیه برای ASR است.
- خطای `could not start the engine` در ویندوز → مسیر فایل اجرایی را بررسی کن؛ helper نیازی به نصب جداگانه ندارد.

## ۷. تأیید انجام‌شده

- `tinyasr-cli` با مدل `en-fa.tzf` و `silero_vad.onnx` روی یک WAV انگلیسی ۱۶kHz که با Windows SAPI ساخته شد، جملهٔ
  «This is a test of the local speech recognition engine. Spacing helps retrieval.» را دقیق رونویسی کرد.
- `pokka-tts` با بستهٔ `pokka-mini-q8` روی CPU جملهٔ «This is a Focus Recall voice test. Spacing helps retrieval.» را در
  حدود ۴ ثانیه صدا و ۱.۳ ثانیه زمان پردازش ساخت. همان WAV با TinyASR برگشت داده شد:
  «This is a focus recall voice test, spacing helps retrieval.» — یعنی زنجیرهٔ TTS و ASR سرتاسری کار می‌کند.
- مدل‌ها در `%APPDATA%\com.focusrecall.app\speech-models` قرار می‌گیرند و در Git نیستند.
- تست‌های واحد JS برای تبدیل Float32 به base64، میکس کانال‌ها و محاسبهٔ سنجه‌های گفتار اضافه شده‌اند.
