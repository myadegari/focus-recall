# بازبینی فازهای اجراشده (۱ تا ۷)

> این سند بر اساس **ترتیب اجرایی واقعی** نوشته شده است. شمارهٔ برخی فازها در سند پلن اولیه با ترتیب اجرایی یکی نیست؛ برای تصمیم‌گیری بعدی، این سند مرجع وضعیت فعلی است.

## خلاصه

| فاز اجرایی | وضعیت | کارهای اصلی | موارد باقی‌مانده |
| --- | --- | --- | --- |
| ۱ | کامل | ناوبری هفت‌صفحه‌ای، خروج قابلیت‌های بهره‌وری، توقف Review Task، FSRS-only، پیش‌فرض انگلیسی، حفظ دادهٔ قدیمی | انتقال کامل Anki Import/Export به Library؛ حذف نهایی کد قدیمی |
| ۲ | کامل | مدل/اعتبارسنجی، Repository، SQLite schema v2، Assets، soft delete، Attempt immutable، پشتیبان کامل | اتصال Import/Export کامل در فازهای بعدی |
| ۳ | کامل (هسته) | هدف مطالعه، IELTS profile، روشن/تخمینی مهارت‌ها، برنامهٔ فازی، Mock schedule، Today/Plan، ذخیرهٔ PlanItem | Diagnostic به‌صورت آزمون واقعی (فعلاً خودارزیابی) |
| ۴ | کامل (هسته) | Test Runner Reading/Listening، همهٔ انواع سؤال، تایمر، Flag، AutoSave/Resume، Scoring، Review، Error queue، Import JSON | Import CSV؛ اتصال کامل به Library/Reader |
| ۵ | کامل (هسته) | Writing Lab و Speaking Lab، تایمرها، Draft، ضبط صوت، Asset، Model Answer، Self-assessment، Error Note | بازخورد AI/معلم (فاز ۱۲)؛ تست فیزیکی میکروفون |
| ۶ | کامل (هسته) | داشبورد حافظه، بودجهٔ زمانی، Forecast، Leech، Retention، Error→Card، ویرایش کارت در مرور | تمرین‌های گرامری مستقل؛ انتقال کامل Anki |
| ۷ | کامل (هسته) | Readiness، Progress، Mock History، Band Trend، Writing/Speaking Criteria، Vocab progress، Full-mock record، Plan auto-update، Today integration | Mock کامل به‌صورت یک جلسهٔ پیوسته؛ سناریوی اختصاصی هفتهٔ آخر |
| ۸ (اجرایی) | کامل (هسته) | Library/Reader برای متن، PDF، EPUB و لینک؛ هایلایت؛ یادداشت؛ ساخت کارت FSRS از هایلایت با منبع | Highlight درون‌خطی کامل، OCR، استخراج خودکار متن لینک |
| ۹ (اجرایی) | کامل (هسته) | Active Recall Studio؛ چهار نوع تمرین؛ جلسهٔ ترکیبی؛ تایمر؛ خودارزیابی؛ ذخیرهٔ پاسخ؛ ساخت سؤال | تبدیل خودکار پاسخ به کارت؛ تمرین مستقیم از خطاهای قبلی |
| ۱۰ (اجرایی) | کامل (هسته) | پشتیبان کامل با UI، لیست و بازیابی؛ خروجی/ورودی بستهٔ محتوای JSON؛ ورودی Anki از Review؛ import آزمون JSON | Import/Export CSV؛ انتقال کامل UI آنکی به Library |
| ۱۱ (اجرایی) | کامل (هسته) | بازخورد AI برای Writing/Speaking؛ سرویس رایگان پیش‌فرض؛ API Key محلی؛ رضایت صریح؛ تنظیمات Provider؛ CSP اتصال؛ موتورهای محلی Pokka (TTS) و TinyASR (ASR) به‌صورت helper جداگانه | تست واقعی Provider در دسکتاپ، امتیازدهی تلفظ، پخش متن Library با Pokka |
| ۱۲ (اجرایی) | کامل (هسته) | PWA قابل نصب با manifest و service worker آفلاین؛ ناوبری پایین صفحه؛ یادآور روزانه؛ همگام‌سازی دستی با پوشهٔ درایو ابری؛ Snapshot اتمیک؛ backup ایمنی قبل از Pull | یادآور پس‌زمینه وقتی برنامه بسته است؛ همگام‌سازی خودکار/تعارض‌ها؛ انتقال assetها در Sync |
| ۱۳ (اجرایی) | کامل (هسته) | 13A تا 13G: امنیت، رازها، قابلیت اطمینان، Lazy-load، دسترس‌پذیری، پاک‌سازی/انتشار و اعتبارسنجی نهایی | تست دستی نصب/ارتقا و ساخت نصب‌کننده در انتشار واقعی |

## جزئیات بازبینی

### فاز ۱ — ساده‌سازی

- ناوبری نهایی: Today، Practice، Review، Plan، Progress، Library، Settings.
- Tasks/Habits/Goals/Focus/History از ناوبری خارج شده‌اند.
- ساخت خودکار Review Task متوقف شده و داده‌های قدیمی حفظ شده‌اند.
- انتخاب روش ladder/FSRS از Settings حذف شده؛ مرور روی FSRS است.
- زبان پیش‌فرض انگلیسی است و فارسی قابل انتخاب است.
- **باقی‌مانده:** Import/Export آنکی هنوز در صفحهٔ مرور (Review) است؛ بخش Library هنوز فقط اسکلت است. حذف نهایی فایل‌های قدیمی به فاز ۱۳ موکول شده است.

### فاز ۲ — داده و زیرساخت

- مدل‌های normalize/validate برای StudyGoal، Resource، Test/Section/Question، Attempt، Writing/Speaking، Recall، Error، PlanItem، Session و MockSession.
- Repository مشترک با local fallback برای تست/مرورگر.
- جدول‌های SQLite جدا از payload اصلی، SCHEMA=2.
- Attempt بعد از finished تغییرناپذیر است.
- Assetها در فایل واقعی با محدودیت نوع/حجم ذخیره می‌شوند.
- پشتیبان کامل دیتابیس و assetها با restore امن و نسخهٔ ایمنی.
- **باقی‌مانده:** UI جداگانه برای مدیریت کامل پشتیبان‌ها و Import/Export گسترده در فازهای بعدی.

### فاز ۳ — هدف و برنامه

- StudySetup شامل IELTS Academic/General، تاریخ آزمون، Band هدف/فعلی، برآورد چهار مهارت، زمان روزانه و فرمت آزمون.
- موتور برنامه: فازها، تخصیص هفتگی، Mock Schedule، برنامهٔ روزانه ۱۵/۳۰/۶۰ دقیقه.
- Today وضعیت آیتم‌ها را در Repository ذخیره می‌کند.
- **باقی‌مانده:** Diagnostic واقعی به‌صورت یک مجموعه‌آزمون در فاز ۴/کتابخانه؛ فعلاً نمره‌ها خودگزارشی‌اند.

### فاز ۴ — Reading/Listening

- رندر همهٔ انواع سؤال، TestRunner با تایمر، Flag، Next/Previous، AutoSave، Resume.
- Scoring جدا برای Listening، Reading Academic و General.
- Review پس از پایان، آمار نوع سؤال، ثبت ErrorEntry.
- Import JSON آزمون‌ها اضافه شد.
- **باقی‌مانده:** Import CSV؛ Reader/PDF/EPUB و Highlight به فاز Library موکول است.

### فاز ۵ — Writing/Speaking

- Writing: تایمر، Word Count، Planning، AutoSave، سابقهٔ Draft، مقایسه، Model Answer، چهار معیار، ثبت Error Note.
- Speaking: Part 1/2/3، Cue Card، تایمر آماده‌سازی/پاسخ، MediaRecorder، Asset، Playback، Re-record، چهار معیار، Transcript/Notes.
- **باقی‌مانده:** AI/Teacher feedback در فاز ۱۲؛ ضبط واقعی میکروفون در محیط تست jsdom ارزیابی نشده است.

### فاز ۶ — حافظه

- داشبورد حافظه با due/new/learning/review، بودجهٔ ۱۵/۳۰/۶۰، تخمین زمان، Forecast ۷ روزه، Leech، Retention.
- Error Retry Queue و تبدیل خطا به کارت FSRS در دستهٔ IELTS.
- Edit Note در حین مرور اضافه شد؛ از Editor موجود استفاده می‌شود.
- **باقی‌مانده:** تمرین‌های گرامری مستقل؛ انتقال کامل Anki Import/Export؛ گزارش Retention به تفکیک مبحث.

### فاز ۷ — Mock/Progress

- Readiness مبتنی بر شواهد، Band کلی فقط با چهار مهارت، بازه، Confidence، Gap، Missing Skills و Next Action.
- Progress: Mock History، Band Trend، Question Type Accuracy، Error Breakdown، Weekly Load، Writing/Speaking Criteria، Vocabulary/Memory Progress.
- Full Mock Record از آخرین Reading/Listening Mock و Writing/Speaking خودارزیابی؛ با به‌روزرسانی خودکار برنامه.
- Today: نمایش Error Retry و دکمهٔ شروع برای آیتم‌ها.
- **باقی‌مانده:** Full Mock به‌صورت یک جلسهٔ پیوستهٔ چهارمهارتی در یک نشست؛ برنامهٔ اختصاصی هفتهٔ آخر؛ Mock History فعلی رکورد ترکیبی است نه آزمون زندهٔ پیوسته.

### فاز ۸ — Library/Reader

- ورود سند PDF/EPUB/متن/HTML و لینک
- Reader برای متن، فصل‌های EPUB و صفحه‌های PDF
- انتخاب متن، ذخیرهٔ هایلایت، یادداشت
- ساخت کارت FSRS از هایلایت با ارجاع به منبع
- جلوگیری از کارت تکراری، هشدار طولانی‌بودن، حذف منبع و هایلایت
- **باقی‌مانده:** هایلایت درون‌خطی کامل، OCR، استخراج خودکار محتوای لینک

### فاز ۹ — Active Recall Studio

- زبانهٔ Active Recall در Practice
- چهار نوع Recall: Short Answer، Free Recall، Teach-Back، Timed Quiz
- ساخت سؤال جدید و تعیین نکات مورد انتظار
- جلسهٔ ترکیبی با Interleaving
- تایمر برای Timed Quiz
- خودارزیابی ۰ تا ۵
- ذخیرهٔ پاسخ‌ها در `recallResponses`
- آمار میانگین خودارزیابی
- **باقی‌مانده:** تبدیل پاسخ به کارت، ساخت جلسهٔ مستقیم از خطاهای قبلی، ضبط صوتی Teach-Back

### فاز ۱۰ — داده، پشتیبان و مهاجرت

- پنل Data در Library
- ساخت پشتیبان کامل از کل SQLite و assetها
- لیست پشتیبان‌ها با تاریخ، تعداد asset و مسیر
- بازیابی پشتیبان با تأیید و reload
- خروجی و ورودی بستهٔ محتوای JSON (منابع، آزمون‌ها، Promptها، هایلایت‌ها)
- ورودی آزمون‌های JSON
- دسترسی به صفحهٔ Review برای Import/Export آنکی
- **باقی‌مانده:** Import/Export CSV، انتقال کامل UI آنکی به Library و پشتیبان ابری

### فاز ۱۱ — AI و مقیاس (شروع)

- بازخورد AI برای Writing و Speaking
- سرویس رایگان پیش‌فرض بدون ثبت‌نام
- امکان Provider سازگار با OpenAI و API Key کاربر
- رضایت صریح قبل از ارسال متن/Transcript
- ذخیرهٔ بازخورد در Attempt
- تنظیمات Provider در Settings
- CSP `connect-src` برای اتصال به Provider
- موتور محلی گفتار: Pokka برای TTS و TinyASR برای ASR
- رونویسی ضبط Speaking، سنجه‌های گفتار، پخش پاسخ نمونه با Pokka، تنظیمات مسیر helper و مدل‌ها، ورود فایل‌های `.gz`
- مستندات راه‌اندازی و لایسنس در `docs/speech-engines.md`
- **باقی‌مانده:** تست واقعی Provider در دسکتاپ، امتیازدهی تلفظ، پخش متن Library با Pokka

### فاز ۱۲ — PWA، موبایل، یادآور و Sync

- manifest و آیکون‌های PWA
- service worker برای app shell و assetهای hashed
- ثبت service worker فقط در build وب
- نوار ناوبری پایین در عرض‌های کمتر از 860px
- پشتیبانی از safe-area و `h-dvh`
- بنر آفلاین
- یادآور روزانه با Notification یا Toast
- تنظیم زمان، مجوز اعلان و تست یادآور
- sync با پوشهٔ OneDrive/Dropbox/Google Drive
- Snapshot شامل payload و همهٔ موجودیت‌های IELTS
- Push/Pull دستی، نوشتن اتمیک و Pull فقط به‌صورت upsert
- backup ایمنی کامل قبل از Pull
- **باقی‌مانده:** یادآور پس‌زمینه با برنامهٔ بسته، حل تعارض خودکار، انتقال assetها در Sync، همگام‌سازی خودکار

## قابلیت‌هایی که هنوز شروع نشده‌اند

این‌ها خارج از فازهای ۱ تا ۱۲ اجرایی‌اند و باید در فازهای بعدی انجام شوند:

- تکمیل Library: هایلایت درون‌خطی کامل، OCR و استخراج خودکار محتوای لینک.
- Import/Export CSV، انتقال کامل UI آنکی و پشتیبان ابری.
- یادآور پس‌زمینه، همگام‌سازی خودکار/تعارض‌ها و انتقال assetها در Sync.
- سخت‌سازی، عملکرد، امنیت نهایی و انتشار.

## نتیجهٔ تست‌ها

- JS: ۴۲ فایل، ۲۲۸ تست موفق
- Rust: ۹ تست موفق
- Lint: ۰ خطا
- Typecheck: موفق
- Build: موفق
