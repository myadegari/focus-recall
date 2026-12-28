# پلن جامع Focus Recall: خودآموزی + آمادگی IELTS

## وضعیت و قاعدهٔ دامنه

- **دامنه:** کامل. تمام قابلیت‌های گفته‌شده در این سند پیاده می‌شوند.
- **خارج از دامنه وجود ندارد:** همهٔ ویژگی‌های این سند پیاده می‌شوند. فازها فقط ترتیب اجرا هستند. واژهٔ «اختیاری» در این سند فقط به انتخاب کاربر درون محصول اشاره دارد، نه حذف قابلیت.
- **اولویت:** دسکتاپ Tauri 2 پایه؛ Android با Tauri 2 و iOS با PWA؛ همگام‌سازی، یادآور و بازخورد AI همگی داخل دامنه.
- **آزمون اصلی:** IELTS Academic؛ General Training با همان موتور و جدول نمرهٔ جداگانه در ادامه.
- **زبان:** انگلیسی پیش‌فرض؛ فارسی کامل و قابل انتخاب.
- **AI:** سرویس پیش‌فرض رایگان و بدون ثبت‌نام؛ امکان ثبت Provider/API Key توسط کاربر؛ ارسال داده فقط با رضایت.
- **محدودیت حقوقی:** آزمون‌های رسمی Cambridge/IELTS و کتاب‌های تجاری داخل برنامه توزیع نمی‌شوند. موتور برنامه با Import محتوای خود کاربر یا منابع آزاد کار می‌کند.
- **فلسفهٔ محصول:** «یادگیری بدون فراموشی» به‌معنای واقعی وجود ندارد؛ هدف درست، بالا نگه‌داشتن احتمال بازیابی در زمان نیاز با کمترین بار روزانه است.

## وضعیت اجرا

- **فاز ۰:** خروجی‌ها آماده‌اند: [تصمیم‌ها و واژه‌نامه](phase-0-decisions.md)، `src/ielts/fixtures/phase0.js`، صوت مصنوعی Listening و تست اعتبارسنجی fixtureها. تصمیم‌های اصلی تأیید شدند؛ موارد باقی‌ماندهٔ همگام‌سازی/AI در فاز ۱۲ نهایی می‌شوند.
- **فاز ۱:** هستهٔ فاز انجام شد: ناوبری هفت‌صفحه‌ای (Today/Practice/Review/Plan/Progress/Library/Settings)، خروج Tasks/Habits/Goals/Focus/History از ناوبری، توقف ساخت خودکار Review Task، حذف روش ladder از Settings، پیش‌فرض انگلیسی با حفظ فارسی، و حفظ/خروجی داده‌های قدیمی. انتقال کامل Anki به Library و حذف نهایی کد قدیمی در فازهای ۶/۸/۱۳ تکمیل می‌شود.
- **فاز ۲:** پایهٔ داده آماده شد: مدل‌های normalize/validate در `src/ielts/model.js`، Repository مشترک در `src/ielts/repository.js`، جدول‌های IELTS در SQLite با SCHEMA=2، CRUD و soft delete، Attempt تغییرناپذیر پس از پایان، مخزن asset با فایل‌های واقعی و محدودیت اندازه/نوع، پشتیبان کامل دیتابیس + assetها، restore امن با نسخهٔ ایمنی، و تست‌های JS/Rust. اتصال صفحه‌ها به این Repository و Import/Export کامل در فازهای ۳/۴/۸ ادامه می‌یابد.
- **فاز ۳:** انجام شد: راه‌اندازی و ویرایش هدف مطالعه (IELTS Academic/General، تاریخ آزمون، نمره هدف/فعلی، نمره‌های تخمینی مهارت‌ها، زمان روزانه، فرمت آزمون)، موتور برنامهٔ مطالعه با فازها/سهم هفتگی/زمان‌بندی Mock، برنامهٔ روزانهٔ قطعی برای ۱۵/۳۰/۶۰ دقیقه، صفحهٔ Today متصل به Repository (وضعیت آیتم‌ها ذخیره می‌شود) و صفحهٔ Plan با فازها، سهم هفتگی و تاریخ Mockها.
- **فاز ۴:** هستهٔ تمرین Reading/Listening آماده شد: تبدیل نمرهٔ خام به Band برای Listening/Academic/General، رندر انواع سؤال، Test Runner با تایمر، Flag، ناوبری سؤال، ذخیرهٔ خودکار Attempt، ادامهٔ Attempt نیمه‌کاره، نمره‌دهی و آمار نوع سؤال، مرور پاسخ‌ها، ثبت خطا در دفتر خطا، و بارگذاری دو آزمون نمونه (Reading/Listening). Import کامل JSON/CSV و Writing/Speaking در فازهای بعدی.
- **فاز ۵:** هستهٔ Writing/Speaking آماده شد: کتابخانهٔ Prompt، Writing Lab با تایمر، شمارش کلمات، یادداشت برنامه‌ریزی، ذخیرهٔ خودکار، سابقهٔ پیش‌نویس‌ها، پاسخ نمونه و خودارزیابی چهار معیار؛ Speaking Lab با بخش‌های ۱/۲/۳، Cue Card، تایمر آماده‌سازی/پاسخ، ضبط با MediaRecorder، ذخیرهٔ صوت در assetها، پخش، خودارزیابی چهار معیار و ضبط مجدد؛ زبانه‌های Tests/Writing/Speaking در Practice. بازخورد AI/معلم و ثبت کامل خطاهای نوشتاری/گفتاری در فازهای بعدی.
- **فاز ۶:** هستهٔ حافظه آماده شد: داشبورد حافظه با شمارش due/new/learning/review، بودجهٔ ۱۵/۳۰/۶۰ دقیقه، تخمین زمان، کارت‌های leech، retention اخیر، پیش‌بینی ۷ روزه، صف مستقل بازآزمایی خطاها، و تبدیل خطای سؤال به کارت FSRS در دستهٔ IELTS (با جلوگیری از تکرار کارت). مرور همچنان از موتور FSRS موجود استفاده می‌کند؛ ویرایش کارت در حین مرور و تمرین‌های گرامری در فازهای بعدی کامل می‌شوند.
- **فاز ۷:** تکمیل شد: صفحهٔ Progress واقعی با آمادگی مبتنی بر شواهد، بند تخمینی و بازهٔ محتمل، سطح اطمینان، فاصله تا هدف، مهارت‌های بدون داده، اقدام بعدی، تاریخ Mockها، روند Band، دقت نوع سؤال، تفکیک خطاها، بار هفته، معیارهای Writing/Speaking، پیشرفت حافظه، و ثبت Mock کامل چهارمهارتی از آخرین بخش‌های تکمیل‌شده با به‌روزرسانی خودکار برنامه. Today هم اکنون Error Retry و دکمهٔ شروع آیتم‌های برنامه را نشان می‌دهد. Mock کامل به‌صورت «رکورد ترکیبی» از بخش‌های خوانده‌شده ساخته می‌شود، نه یک جلسهٔ پیوستهٔ چهارساعته.

## ۱. چرخهٔ اصلی محصول

هر قابلیت باید در یکی از این حلقه‌ها قرار بگیرد:

```text
منبع
  → سؤال‌سازی / خلاصه
  → بازیابی فعال
  → مرور فاصله‌دار
  → تمرین و آزمون
  → تشخیص ضعف
  → اصلاح برنامه
```

### دو نوع محتوا

| نوع | نمونه | سرنوشت |
| --- | --- | --- |
| **Practice Item** | Passage، سؤال Reading/Listening، Prompt Writing/Speaking، آزمونک | زمان‌دار، نمره‌دار، تحلیل خطا؛ خودکار وارد FSRS نمی‌شود |
| **Memory Item** | واژه، Collocation، Paraphrase، گرامر، استراتژی سؤال، Fact | وارد FSRS می‌شود |

خطاهای Practice Item می‌توانند به Memory Item یا صف خطا تبدیل شوند، اما خودِ Passage/آزمون هرگز به‌صورت خودکار وارد صف مرور فاصله‌دار نمی‌شود.

## ۲. حذف و جایگزینی قابلیت‌های فعلی

### حذف از هسته

| قابلیت فعلی | تصمیم |
| --- | --- |
| تسک‌ها، برد Kanban، چهار سطح اولویت، زیرکار، تکرار، برچسب، Pin | حذف از هسته؛ فقط «تکالیف برنامه» ساده مثل «Reading Test 2» باقی می‌ماند |
| Today با قورباغه/سه کار مهم/لیست Skip | حذف آیین بهره‌وری؛ جایگزینی با برنامهٔ مطالعهٔ امروز |
| عادت‌ها، روتین صبح/عصر، چالش روزانه | حذف |
| اهداف هفتگی/ماهانه/سالانه، Align، Verdict، Carry | حذف؛ جایگزینی با هدف مطالعه/آزمون و برنامهٔ آموزش |
| پومودورو به‌عنوان صفحهٔ مستقل و چرخهٔ ۴تایی | حذف صفحه؛ تایمر داخل جلسهٔ مطالعه و آزمون |
| تسک‌های خودکار «مرور» | حذف کامل؛ صف مرور مستقل |
| نردبان قابل تنظیم مرور در کنار FSRS | حذف انتخاب دو روش؛ FSRS تنها روش اصلی |
| تب‌های تاریخچه برای تسک/برنامه/تمرکز/اهداف | حذف؛ تاریخچهٔ یادگیری و آمادگی آزمون |
| باکس‌ها و یادداشت‌های پروژه‌ای | حذف از هسته؛ یادداشت فقط به‌عنوان منبع/زمینه |
| گروه‌بندی پیچیدهٔ دسته‌ها و ویرایشگر پیشرفتهٔ نوع یادداشت | پشت Advanced؛ نه صفحهٔ اصلی |
| Streak و اعداد انگیزشی | جایگزینی با پیوستگی مرور و هشدار بار مطالعه |
| Anki import/export در قلب محصول | انتقال به بخش مهاجرت/پشتیبان |

### نگه‌داشتن و عمیق‌ترکردن

- FSRS
- Cloze
- Type-in-the-answer
- Anki import/export (به‌عنوان مهاجرت)
- آفلاین‌بودن
- RTL/فارسی/انگلیسی
- TTS موجود
- SQLite محلی

### قواعد حفظ داده

- داده‌های تسک/عادت/هدف/باکس/پروژه حذف فیزیکی نمی‌شوند؛ در دیتابیس آرشیو می‌مانند و در بخش «داده‌های قدیمی/خروجی» قابل بازیابی‌اند.
- هیچ migration مخربی انجام نمی‌شود.
- پس از یک نسخه، کد UI قدیمی قابل حذف است، اما داده و export باقی می‌مانند.

## ۳. معماری اطلاعات

### ناوبری اصلی نهایی

| صفحه | نقش |
| --- | --- |
| **امروز** | جلسهٔ امروز، برنامهٔ روز، شمارش معکوس، شروع سریع |
| **تمرین** | Reading، Listening، Writing، Speaking، Drill نوع سؤال، آزمونک، Active Recall |
| **مرور** | FSRS، خطاهای موعددار، کارت‌های leech |
| **برنامه** | برنامهٔ هفتگی/آزمون، Mock Schedule، سهم مهارت‌ها |
| **پیشرفت** | نمره‌ها، روند، ضعف‌ها، آمادگی، گزارش یادگیری |
| **کتابخانه** | منابع، Reader، هایلایت‌ها، Import/Export، رسانه‌ها |
| **تنظیمات** | پروفایل، فایل‌ها، پشتیبان، زبان/ظاهر، اتصال‌ها |

صفحه‌های Task، Habits، Goals، Focus، History و Reading ladder از ناوبری حذف می‌شوند.

### جلسهٔ مطالعه

جلسه واحد اصلی است:

- شروع از Today یا Practice
- زمان‌سنج اختیاری
- یک کارت/سؤال در مرکز
- کیبورد کامل
- Undo
- نمایش فاصلهٔ بعدی
- نمایش منبع
- خلاصهٔ پایان جلسه
- بار فردا
- ثبت SessionLog برای گزارش‌ها

### راه‌اندازی هدف مطالعه

پرسش‌های عمومی:

- چه چیزی را می‌خواهی یاد بگیری؟ درس، زبان، مهارت یا آزمون؟
- تا چه تاریخی؟
- روزی چقدر وقت داری؟
- چند فصل/مبحث/موضوع داری؟

برای IELTS:

- Academic یا General Training؟
- تاریخ آزمون؟
- Band هدف؟
- Band فعلی تقریبی؟
- آزمون کاغذی یا کامپیوتری؟
- تعداد ساعات/روز؟
- کدام مهارت‌ها ضعیف‌ترند؟

خروجی: یک برنامهٔ واقع‌بینانه، نه داشبورد خالی.

## ۴. قابلیت‌های کامل محصول

### ۴.۱ قابلیت‌های عمومی خودآموزی

- **ورودی یادگیری:** متن، PDF، EPUB، فایل درسی، لینک، صوت، فایل‌های آزمون.
- **Reader:** خواندن سند، هایلایت، یادداشت، ذخیرهٔ موقعیت، ارجاع صفحه/فصل.
- **ساخت سؤال از هایلایت:** Cloze، Q&A، خلاصه، «توضیح بده»، «چرا؟»، Image Occlusion.
- **کیفیت سؤال:** هشدار کارت مبهم/تکراری/بلند، محدودیت‌های Cloze، بررسی کیفیت.
- **صف واحد مطالعه:** کارت‌های due، بخش‌های موعددار، تمرین‌های برنامه، خطاهای موعددار.
- **نمایش بار امروز/فردا:** زمان تقریبی، تعداد کارت/تمرین، پیشنهاد جلسه.
- **«حداقل قابل قبول»:** ۱۵ / ۳۰ / ۶۰ دقیقه.
- **بازیابی فعال فراتر از فلش‌کارت:** Free Recall، Teach-Back، سؤال تشریحی کوتاه، تست زمان‌دار، آزمونک، Interleaving.
- **دفتر خطاها:** ثبت علت، پاسخ درست من، تکرار، بازآزمایی.
- **گزارش یادگیری:** retention به تفکیک مبحث، leech، زمان پاسخ، استفاده از راهنما، پیش‌بینی بار، پوشش سرفصل.
- **یادآور روزانه.**
- **موبایل/PWA، همگام‌سازی اختیاری و رمزگذاری‌شده.**
- **ساخت کارت از دل مطالعه** با منبع و تأیید کاربر.
- **ویرایش کارت در حین مرور.**
- **سنجش کیفیت، نه فقط تعداد.**

### ۴.۲ قابلیت‌های IELTS

- **پروفایل آزمون و برنامهٔ معکوس از تاریخ آزمون.**
- **موتور آزمون:** Reading/Listening با انواع سؤال، Writing، Speaking.
- **انواع سؤال Reading/Listening:**
  - Multiple choice
  - True/False/Not Given
  - Yes/No/Not Given
  - Matching headings
  - Matching information/features
  - Sentence completion
  - Summary/table/note completion
  - Map/plan labelling
  - Short answer
- **Metadata هر سؤال:** مهارت، نوع سؤال، سطح، منبع، پاسخ، توضیح، تله، زمان، Paraphrase/کلیدواژه.
- **Mock Test واقعی:** تایمر هر بخش، بدون افشای پاسخ، Flag، محدودیت پخش صوت، Writing ۲۰/۴۰ دقیقه، Speaking ۱/۲ دقیقه.
- **نتیجهٔ Mock:** نمره خام، Band Academic/General، Band هر مهارت، Band کل، مقایسه با هدف، ضعف‌ها، خطاها.
- **ماتریس نوع سؤال و استراتژی:** دقت/زمان/خطا به تفکیک نوع، پرتکرارترین تله.
- **دفتر خطا و بازآزمایی هدفمند.**
- **Writing Lab:** بانک Task 1/2، تایمر، Word Count، Planning، Draftها، چهار معیار، مشق خطا، نمونه پاسخ، بازخورد اختیاری معلم/AI.
- **Speaking Lab:** Part 1/2/3، Cue Card، تایمر، ضبط، پخش، پاسخ نمونه، چهار معیار، تعداد توقف/تکرار/سرعت، تبدیل گفتار به متن، تکرار همان Prompt.
- **بانک واژگان و Paraphrase:** AWL، واژگان موضوعی، Collocations، Paraphrase Pairs، Word Families، متضاد/مترادف، مثال، تلفظ/IPA، Cloze از متن واقعی.
- **گرامر پیوسته به نمره:** استخراج/ثبت خطا از Writing/Speaking، الگوها، تمرین کوتاه، تمرین مجدد در متن.
- **گزارش آمادگی:** نمره فعلی/هدف، روند Mock، دقت به تفکیک نوع سؤال، معیارهای Writing/Speaking، پیشرفت واژگان، ضعف‌ها، بار هفته، اقدام بعدی.

### ۴.۳ زیرساخت لازم برای همهٔ موارد بالا

- Repository جدا برای IELTS
- جدول‌های SQLite برای محتوا، Attempt، Writing، Speaking، Error، PlanItem
- فایل‌های رسانه در assets (نه JSON)
- پشتیبان کامل کل دیتابیس + assets
- Import/Export
- نسخه‌بندی schema/payload
- تست‌های واحد/یکپارچه/Rust
- CI: test، lint، typecheck، build، cargo
- دسترس‌پذیری، RTL/EN
- امنیت فایل‌ها و لینک‌ها
- عملکرد با محتوای بزرگ

## ۵. معماری فنی

### ماژول‌هایپیشنهادی

```text
src/
  ielts/
    model.js          // normalize/validate
    scoring.js        // raw → band → overall
    plan.js           // plan engine
    errors.js         // error taxonomy + retry
    quality.js        // card/test quality checks
    repository.js     // data access contract
    state.js          // hooks/state
    ui/
      Onboarding.jsx
      Today.jsx
      Plan.jsx
      PracticeHome.jsx
      TestRunner.jsx
      QuestionRenderer.jsx
      AnswerReview.jsx
      WritingLab.jsx
      SpeakingLab.jsx
      ActiveRecall.jsx
      ReviewQueue.jsx
      Progress.jsx
      Library.jsx
      ResourceEditor.jsx
      Reader.jsx
      AssetManager.jsx
  libros/
    /* Reader، Highlight، Citation */
  flashcards/
    /* FSRS موجود، کارت‌های IELTS، Review */
```

```text
src-tauri/src/
  db.rs
  ielts_repo.rs       // CRUD
  assets.rs           // رسانه
  reader.rs           // استخراج متن/لینک/فایل
```

### مدل داده

#### Goal/Profile

```js
StudyGoal {
  id, title, kind, // exam | course | skill | custom
  examType, // academic | general
  deadline, target, current, dailyMinutes,
  testMode, // computer | paper
  topics, createdAt, updatedAt
}

Plan {
  id, goalId, phases, weeklyAllocation,
  mockDates, createdAt, updatedAt
}
```

#### Resource/Annotation

```js
Resource {
  id, type, // test | passage | audio | pdf | epub | link | prompt | vocab | text
  title, author, source, license, tags, createdAt
}

Annotation {
  id, resourceId, kind, // highlight | note | bookmark
  text, page, chapter, para, note, color, createdAt
}
```

#### Test/Section/Question

```js
Test {
  id, resourceId, title, skill, format, durationSec, sections, tags, source, license
}

Section {
  id, testId, order, part, title, instructions,
  timeLimitSec, audioAssetId, passage, questions
}

Question {
  id, sectionId, order, type, skill, subskill,
  prompt, options, answer, acceptedAnswers, explanation,
  keywords, paraphrase, trapType, difficulty, points, assets
}
```

#### Attempt/Answer

```js
Attempt {
  id, testId, mode, // practice | mock | drill
  startedAt, finishedAt, status,
  durationSec, timePerSection, answers, rawScore, band, notes
}

Answer {
  questionId, value, correct, timeSec, flagged,
  errorReason, reviewedAt
}
```

#### Writing/Speaking

```js
WritingPrompt {
  id, task, // task1 | task2
  taskType, prompt, timeLimitSec, minWords,
  modelAnswer, rubricRef, source
}

WritingAttempt {
  id, promptId, text, wordCount, durationSec,
  draftOf, selfScores, // TR/TA, CC, LR, GRA
  feedbackEntries, errors, createdAt
}

SpeakingPrompt {
  id, part, prompt, cueCard, prepTimeSec, speakTimeSec,
  modelAnswer, source
}

SpeakingAttempt {
  id, promptId, audioAssetId, durationSec,
  transcript, selfScores, // FC, LR, GRA, Pronunciation
  feedbackEntries, notes, createdAt
}
```

#### RecallPrompt/Response

```js
RecallPrompt {
  id, kind, // short-answer | free-recall | teach-back | timed-quiz
  prompt, sourceRef, expectedPoints, tags, createdAt
}

RecallResponse {
  id, promptId, text, timeSec, selfScore,
  aiFeedback, createdAt
}
```

#### Error/Plan/Session

```js
ErrorEntry {
  id, sourceType, sourceId, attemptId, questionId,
  skill, category, note, createdAt, resolved, retryAt
}

PlanItem {
  id, date, skill, kind, refId, title,
  minutes, status, reason, priority
}

SessionLog {
  id, date, startedAt, endedAt, minutes,
  items, summary
}
```

### ذخیره‌سازی

- **JSON اصلی:** تنظیمات، پروفایل IELTS، خلاصهٔ Plan، فلش‌کارت‌های موجود، داده‌های legacy.
- **SQLite:** Resources، Tests، Sections، Questions، Attempts، Writing، Speaking، Errors، PlanItems، SessionLogs.
- **Assets:** فایل‌های صوتی/تصویری/PDF در پوشهٔ assets برنامه؛ JSON فقط metadata.
- **پشتیبان:** نسخهٔ کامل از SQLite + assets؛ نه فقط JSON اصلی.
- **Import/Export:** نسخه‌دار؛ بررسی schema؛ rollback در خطا.
- **حذف:** soft delete یا تأیید + پشتیبان.
- **دسترسی:** فقط از طریق Repository؛ UI به SQL دسترسی ندارد.

### پردازش لینک و فایل

- لینک: ذخیرهٔ URL و عنوان + امکان دریافت متن با اجازهٔ کاربر؛ استخراج خودکار در Reader.
- PDF/EPUB: استخراج متن و صفحه؛ نگه‌داشتن ارجاع صفحه/فصل.
- صوت: Import، پخش، محدودیت تعداد پخش، ذخیرهٔ metadata.
- هر فایل ورودی باید محدودیت حجم/نوع داشته باشد و خطای خوانا بدهد.
- محتوای نامعتبر یا فایل بزرگ نباید برنامه را فریز کند.

## ۶. الگوریتم‌ها

### ۶.۱ مرور

- Memory Itemها با FSRS.
- Practice Itemها هرگز خودکار وارد FSRS نمی‌شوند.
- Error Retry با فاصله‌های ۱/۳/۷/۱۴ یا سیاست مشابه؛ در صف جداگانه.
- سقف روزانه و زمان تقریبی جلسه به کاربر نشان داده شود.
- بازیابی پاسخ‌های غلط:
  - Repeat اگر کارت mکرراً fail شود، leech علامت بخورد.
  - کارت/سؤال معیوب به صف اصلاح برود.

### ۶.۲ برنامهٔ مطالعه

ورودی: تاریخ، Band هدف، Band فعلی، زمان روزانه، نتیجهٔ Diagnostic، تاریخچهٔ Mock، بار FSRS.

قواعد:

- هر مهارت حداقل سهم دارد؛ Writing و Speaking قربانی Reading نمی‌شوند.
- سهم مهارت ضعیف‌تر بیشتر می‌شود.
- Mock هر ۱۰–۱۴ روز؛ هفتهٔ آخر فشرده‌تر.
- روز Mock = تمرین جدید کم + تحلیل + مرور.
- عقب‌افتادگی باعث انفجار صف نشود؛ «حداقل جلسه» و «جلسهٔ جبرانی» پیشنهاد شود.
- پس از هر Mock/آزمونک/خطا، وزن‌های هفتهٔ بعد اصلاح شود.
- روزهای نزدیک آزمون: Mock کامل، تحلیل خطا، مرور واژگان/Paraphrase، Speaking و بازنویسی Writing، کاهش محتوای جدید.

### ۶.۳ جلسهٔ پیش‌فرض

مثال ۴۵ دقیقه:

```text
۱۰ دقیقه مرور واژگان/Paraphrase
۱۵ دقیقه Reading یا Listening زمان‌دار
۱۰ دقیقه Writing یا Speaking
۵ دقیقه مرور خطاها
۵ دقیقه جمع‌بندی
```

### ۶.۴ نمره‌دهی

- **Reading/Listening:** نمره خام → جدول جدا برای Academic/General/Listening → Band.
- **Writing:** چهار معیار، خودارزیابی/معلم/AI؛ هیچ نمرهٔ قطعی خودکار بدون ارزیاب.
- **Speaking:** چهار معیار، ضبط و خودارزیابی/معلم/AI.
- **Overall:** فقط با هر چهار مهارت کامل؛ در غیر این صورت «جزئی».
- **Readiness:** بازهٔ Band + شواهد + سطح اطمینان؛ اگر داده کم است، صریح بگوید.
- **گزارش‌ها:** نمره/دقت/زمان/خطا، نه تعداد خام کارت.

### ۶.۵ کیفیت کارت/سؤال

- هشدار تکراری با normalize متن.
- هشدار طولانی/مبهم/بدون سؤال روشن.
- هشدار Cloze زیاد.
- نشان دادن نوع تله/منبع.
- امکان ویرایش در حین مرور.
- امکان حذف/آرشیو.
- نشان دادن کارت‌های leech.

## ۷. فازهای اجرایی

> همهٔ فازها اجباری‌اند. فازهای بعدی بدون تکمیل معیار پذیرش فاز قبلی شروع نمی‌شوند، مگر بخش‌هایی که وابستگی مستقیم ندارند.

### فاز ۰ — آماده‌سازی و تصمیم‌ها

**هدف:** قفل‌کردن دامنه و ساخت داده‌های تست.

کارها:

- تأیید Academic/General و تاریخ آزمون در محصول
- تأیید موبایل/PWA و همگام‌سازی
- تعیین سیاست AI و حریم خصوصی
- تعریف واژه‌نامه: Practice Item، Memory Item، RecallPrompt، Mock، Attempt، Readiness
- ساخت fixtureهای مصنوعی:
  - Reading Test با انواع سؤال
  - Listening Test با صوت کوتاه
  - Writing Task 1/2
  - Speaking Part 2
  - Vocabulary/Paraphrase cards
  - Free Recall/Teach-Back prompt
- تنظیم معیارهای موفقیت

**معیار پذیرش:** سند تأییدشده، fixtureها در تست‌ها، هیچ محتوای دارای حق نشر.

---

### فاز ۱ — ساده‌سازی و ناوبری

**هدف:** حذف شلوغی بهره‌وری و ساخت ناوبری آمادگی آزمون.

کارها:

- حذف Tasks/Habits/Goals/Focus/History از ناوبری
- حذف Today Frog/MITs/Skip
- حذف Reading ladder و انتخاب FSRS/Ladder
- توقف ساخت Review Task
- توقف استفاده از باکس/پروژه/یادداشت مستقل
- نگهداری داده‌های قدیمی و export
- ساخت صفحه‌های Today/Practice/Review/Plan/Progress/Library/Settings
- حفظ Settings، زبان، RTL، تم، پشتیبان
- حذف `rev-item` از منطق Task
- انتقال Anki به بخش Import/Export

**معیار پذیرش:**

- ناوبری نهایی کار می‌کند.
- هیچ Review Task خودکار ساخته نمی‌شود.
- داده‌های legacy قابل export هستند.
- تست‌های migration پاس می‌شوند.

---

### فاز ۲ — مدل داده، Repository، Assets و پشتیبان

**هدف:** زیرساخت قابل اتکا برای همهٔ محتوا و Attemptها.

کارها:

- مدل‌های JS + validate/normalize
- جدول‌های SQLite
- Repository در Rust + پل Tauri
- CRUD منابع/آزمون/سؤال/Attempt/Writing/Speaking/Errors/PlanItems
- assets: import/read/delete
- پشتیبان کامل
- migration نسخه‌بندی‌شده
- تست Rust

**معیار پذیرش:**

- CRUD و migration تست شده.
- پشتیبان/بازیابی Attempt + صوت را برمی‌گرداند.
- ذخیرهٔ نیمه‌کاره رکورد ناقص نمی‌سازد.
- payload اصلی از داده‌های حجیم متورم نمی‌شود.
- حجم فایل/نوع فایل اعتبارسنجی دارد.

---

### فاز ۳ — راه‌اندازی هدف، پروفایل IELTS، برنامه و Today

**هدف:** کاربر از ابتدا برنامهٔ روشن دارد.

کارها:

- Onboarding عمومی + IELTS
- Diagnostic اختیاری/قابل رد کردن
- موتور Plan:
  - فازبندی
  - سهم هفتگی
  - Mock Dates
  - PlanItem روزانه
  - حداقل جلسه
  - جبرانی
- صفحهٔ Today:
  - شمارش معکوس
  - آیتم‌های امروز
  - شروع سریع
  - زمان تقریبی
  - وضعیت عقب‌افتادگی
- صفحهٔ Plan

**معیار پذیرش:**

- تغییر تاریخ آزمون/زمان روزانه برنامه را بازتولید می‌کند.
- Diagnostic/Mock بعدی وزن‌ها را تغییر می‌دهد.
- Today برای ۱۵/۳۰/۶۰ دقیقه معنی دارد.
- هر PlanItem دلیل دارد.

---

### فاز ۴ — کتابخانه و ورودی یادگیری

**هدف:** همهٔ منابع یادگیری وارد و خوانده شوند.

کارها:

- Resource types: test/passage/audio/pdf/epub/link/prompt/vocab/text
- Import فایل/لینک/متن
- Reader:
  - نمایش متن/PDF/EPUB
  - ذخیرهٔ موقعیت
  - جست‌وجو
  - هایلایت/یادداشت
- Annotation model
- ارجاع صفحه/فصل/پاراگراف
- مدیریت asset
- حذف/آرشیو منبع با هشدار وابستگی

**معیار پذیرش:**

- یک PDF/EPUB/متن/لینک وارد و باز می‌شود.
- هایلایت ذخیره و بازیابی می‌شود.
- کارت/سؤال می‌تواند به منبع ارجاع دهد.
- فایل ناخوانا/نامعتبر خطای واضح بدهد.

---

### فاز ۵ — ساخت سؤال/کارت و کیفیت

**هدف:** تولید سؤال خوب از دل مطالعه.

کارها:

- تبدیل هایلایت به:
  - Cloze
  - Q&A
  - خلاصه
  - «توضیح بده»
  - «چرا؟»
- Image Occlusion
- کارت‌های واژه/Collocation/Paraphrase/Word family/Grammar/Strategy
- تأیید و ویرایش کاربر
- هشدارهای کیفیت
- اتصال به SourceRef
- Import Anki/فهرست واژه (پایه)

**معیار پذیرش:**

- از هایلایت یک کارت با منبع ساخته می‌شود.
- کاربر قبل از ذخیره آن را تأیید/ویرایش می‌کند.
- هشدار تکراری/مبهم/بلند کار می‌کند.
- کارت بدون منبع هم قابل ساخت است، اما منبع اختیاری ثبت می‌شود.

---

### فاز ۶ — موتور Reading و Listening

**هدف:** تمرین و سنجش واقعی دو مهارت ورودی.

کارها:

- ResourceEditor/TestEditor
- همهٔ انواع سؤال این سند
- TestRunner:
  - Passage/صوت
  - تایمر
  - سؤال‌ها
  - Flag/Next/Previous
  - AutoSave
  - پایان
- حالت‌ها: Drill، Section، Timed Practice، Mock
- Scoring و جدول Band
- review پس از پایان
- زمان هر سؤال
- خطا و ErrorEntry
- آمار نوع سؤال

**معیار پذیرش:**

- یک Test کامل Reading/Listening اجرا و نمره‌دهی می‌شود.
- در Mock پاسخ قبل از پایان دیده نمی‌شود.
- نمره با fixture هم‌خوان است.
- هر خطا می‌تواند ثبت و دسته‌بندی شود.
- از دست رفتن Attempt در crash/بستن برنامه قابل قبول نیست.

---

### فاز ۷ — Writing Lab و Speaking Lab

**هدف:** پوشش کامل مهارت‌های تولیدی.

#### Writing

- Promptها: Academic Task 1، General Task 1، Task 2 (انواع)
- تایمر، Word Count، AutoSave، Draft
- Planning area
- چهار معیار
- ثبت خطا
- مقایسهٔ Draftها
- مدل پاسخ
- بازخورد اختیاری معلم/AI با برچسب

#### Speaking

- Promptهای Part 1/2/3
- Cue Card
- تایمر prep/speak
- ضبط با MediaRecorder
- ذخیرهٔ صوت به‌عنوان asset
- پخش/توقف
- خودارزیابی چهار معیار
- مقایسه با نمونه
- تکرار همان Prompt در تاریخ بعد
- تبدیل گفتار به متن اختیاری

**معیار پذیرش:**

- Writing Attempt + چند Draft ذخیره می‌شود.
- Speaking Attempt با صوت ضبط/پخش می‌شود.
- نمره‌دهی خودکار قطعی وجود ندارد.
- مقایسهٔ چند تلاش یک Prompt ممکن است.
- میکروفون و خطای دسترسی درست مدیریت می‌شود.

---

### فاز ۸ — Active Recall Studio

**هدف:** بازیابی فعال فراتر از فلش‌کارت.

کارها:

- RecallPrompt:
  - Short Answer
  - Free Recall
  - Teach-Back
  - Timed Quiz
- پاسخ تشریحی/متنی/صوتی
- خودارزیابی + بازخورد اختیاری
- زمان‌سنج
- interleaving: ترکیب تصادفی مباحث
- مرور خطاهای قبلی
- اتصال به منبع
- اختیار تبدیل RecallPrompt به MemoryItem
- گزارش mastery/زمان پاسخ/کیفیت توضیح

**معیار پذیرش:**

- هر چهار نوع RecallPrompt اجرا می‌شود.
- پاسخ ذخیره و قابل مرور است.
- ترکیب مباحث (interleaving) قابل فعال‌سازی است.
- پاسخ‌ها به منبع/خطا وصل می‌شوند.

---

### فاز ۹ — واژگان، Paraphrase، گرامر و FSRS

**هدف:** حافظهٔ بلندمدت و ابزار زبان.

کارها:

- FSRS تنها روش.
- کنترل‌ها: Retention، سقف روزانه، زمان تقریبی، پیش‌بینی بار.
- Memory Item metadata و کارت‌های IELTS.
- صف Review:
  - کارت‌های due
  - Retry خطاها
  - تفکیک صف‌ها
- ویرایش کارت در حین مرور.
- Leech.
- گزارش retention.
- متن/پاراگراف منبع در جلسه.
- گرامر: خطاهای Writing/Speaking، تمرین کوتاه، تمرین مجدد.
- صف روزانه با بودجهٔ زمانی و «حداقل جلسه» و «جلسهٔ جبرانی» شفاف.
- Anki Import/Export (موارد واژگان) در Import/Export.

**معیار پذیرش:**

- کارت از خطا ساخته و در FSRS مرور می‌شود.
- Passage وارد FSRS نمی‌شود.
- صف مرور با صف تمرین قاطی نمی‌شود.
- سقف و بار روزانه قابل مشاهده است.
- کارت در جلسه قابل ویرایش است.
- داده‌های FSRS موجود حفظ می‌شوند.

---

### فاز ۱۰ — Mock، آمادگی، Today نهایی و Progress

**هدف:** سنجش و بستن حلقهٔ برنامه.

کارها:

- Mock Test کامل چهارمهارتی
- تاریخچهٔ Mock
- Mock schedule
- روند Band
- Readiness:
  - Band بازه‌ای
  - سطح اطمینان
  - کمبود داده
  - اقدام بعدی
- Progress:
  - نمره هر مهارت
  - دقت نوع سؤال
  - Writing/Speaking criteria
  - واژگان/Paraphrase
  - خطاهای پرتکرار
  - بار هفتهٔ بعد
- Today نهایی: ترکیب FSRS + Practice + Writing/Speaking + Error Retry + Mock
- برنامه‌ریزی روزهای آخر
- گزارش هفتگی/آمادگی

**معیار پذیرش:**

- Mock کامل ذخیره و مقایسه می‌شود.
- Readiness با دادهٔ کم ادعای قطعی ندارد.
- هر گزارش اقدام دارد.
- Today ترکیب واقعی از همهٔ منابع می‌سازد.
- برنامه پس از Mock اصلاح می‌شود.

---

### فاز ۱۱ — Import/Export، مهاجرت و پشتیبان کامل

**هدف:** مالکیت داده و انتقال بدون از دست رفتن.

کارها:

- Import/Export آزمون JSON/CSV
- Import Anki (واژگان) و حفظ سازگاری
- Import/Export فهرست واژه/Paraphrase
- پشتیبان کامل (DB + assets)
- بازیابی
- گزارش خطای Import
- حذف امن/بازیابی
- License/Source metadata
- خروجی داده‌های legacy
- مهاجرت از ساختار قبلی

**معیار پذیرش:**

- Import نامعتبر داده را نصفه ذخیره نمی‌کند.
- پشتیبان کامل Attempt/صوت/کارت را برمی‌گرداند.
- Anki apkg سازگار با فایل‌های قدیمی کار می‌کند.
- کاربر می‌تواند همهٔ محتوای خود را export کند.
- assets یتیم مدیریت می‌شوند.

---

### فاز ۱۲ — موبایل/PWA، همگام‌سازی، یادآور و AI

**هدف:** استفادهٔ روزانه و بازخورد حرفه‌ای.

کارها:

- نسخهٔ Android با Tauri 2 و iOS با PWA
- UI موبایل برای Today/Review/Speaking recording
- همگام‌سازی اختیاری:
  - رمزگذاری
  - conflict resolution
  - append-only attempts
  - آخرین تغییر settings/profile
- یادآور روزانه:
  - زمان دلخواه
  - درخواست مرور
  - احترام به time zone
- AI:
  - Writing feedback بر چهار معیار
  - Speaking feedback بر چهار معیار
  - نمایش برچسب تخمینی
  - رضایت کاربر برای ارسال داده
  - fallback بدون AI
- Fluency analytics: pauses, speed, repetition
- TTS برای نمونهٔ پاسخ/واژگان

**معیار پذیرش:**

- مرور روزانه روی موبایل/ PWA ممکن است.
- همگام‌سازی داده را گم نمی‌کند.
- یادآور محلی کار می‌کند.
- AI بدون رضایت داده ارسال نمی‌کند.
- نمرهٔ AI به‌عنوان تخمینی/غیررسمی نشان داده می‌شود.

---

### فاز ۱۳ — سخت‌سازی، عملکرد، امنیت و انتشار

**هدف:** محصول پایدار برای استفادهٔ واقعی.

کارها:

- تست واحد/یکپارچه/Rust
- تست عملکرد با هزاران سؤال/Attempt/صوت
- تست backup/restore
- تست migration
- امنیت: فایل، لینک، CSP، مسیرها، ثبت لاگ
- دسترس‌پذیری: کیبورد، Screen Reader، فوکوس، RTL
- چک‌های CI کامل
- مستندات کاربر/توسعه‌دهنده
- حذف کدهای منسوخ
- انتشار و بررسی نسخه

**معیار پذیرش:**

- همهٔ تست‌ها و buildها پاس می‌شوند.
- یک Mock کامل، Writing، Speaking و Review در نسخهٔ واقعی کار می‌کند.
- پشتیبان/بازیابی تست شده است.
- هیچ مسیر عادی داده را بی‌صدا حذف نمی‌کند.
- UI فارسی/انگلیسی و RTL/LTR سالم است.

## ۸. آزمایشگاه‌ها و قواعد IELTS

### Reading

- زمان‌بندی بخش
- نمایش زمان
- دقت/سرعت
- WPM
- نوع سؤال
- T/F/NG و Y/N/NG
- پارافریز و کلیدواژه
- توضیح پاسخ
- گزارش نوع سؤال
- متن/پاراگراف مرجع

### Listening

- پخش صوت
- تعداد پخش
- مکث/سرعت
- Transcript بعد از تلاش
- Dictation
- املای پاسخ
- لهجه/سرعت
- ثبت زمان
- نوع سؤال

### Writing

- Task 1 Academic/General
- Task 2 انواع
- Timer
- Word count
- Planning
- Rubric
- Draft
- Model answer
- Error tagging
- Feedback
- مقایسه

### Speaking

- Part 1/2/3
- Cue Card
- Timer
- Recording
- Playback
- Model
- Rubric
- Transcript
- Pauses/speed/repetition
- Reattempt

## ۹. نمره‌دهی و آمادگی

- جدول نمرهٔ خام به Band جدا برای Listening، Reading Academic، Reading General.
- Writing/Speaking: چهار معیار + خودارزیابی/معلم/AI.
- Overall فقط در صورت کامل بودن چهار مهارت.
- Readiness بازه‌ای؛ هیچ عدد قطعی بدون شواهد کافی.
- گزارش باید نشان دهد:
  - Band فعلی/هدف هر مهارت
  - روند Mock
  - دقت نوع سؤال
  - نمره/معیار Writing/Speaking
  - واژگان و Paraphrase
  - ضعف‌ها
  - بار مستقیم
  - اقدام بعدی

## ۱۰. تست و تضمین کیفیت

### واحد

- `scoring.test.js`
- `plan.test.js`
- `errors.test.js`
- `quality.test.js`
- `model.test.js`
- `fsrs`/`review` موجود
- Rust: migration، CRUD، backup/restore، assets

### یکپارچه

- TestRunner کامل
- Writing Attempt + Draft
- Speaking Record
- RecallPrompt
- کارت از خطا
- Mock + Progress
- Import/Export
- migration legacy

### داده و Fixtures

- Reading با همهٔ انواع سؤال
- Listening با صوت
- Writing Task 1/2
- Speaking Part 1/2/3
- کارت‌های واژه/Paraphrase
- Attemptهای نمونه

### غیرعملکردی

- حجم زیاد
- خاموش/روشن شدن در میانهٔ Attempt
- خطای فایل/میکروفون
- مسیرهای فارسی/عربی
- RTL/LTR
- Screen reader
- keyboard

## ۱۱. مهاجرت و سازگاری

- `VERSION` payload و `SCHEMA` دیتابیس افزایش می‌یابد.
- داده‌های تسک/عادت/هدف/باکس/کتاب حذف فیزیکی نمی‌شوند.
- Review Taskهای قدیمی پس از اختیار کاربر آرشیو/حذف می‌شوند.
- Reading Itemهای قدیمی حذف نمی‌شوند؛ در آرشیو می‌مانند.
- Flashcardهای موجود حفظ می‌شوند.
- پشتیبان قبل از migration.
- rollback در صورت خطا.
- تست migration از نسخهٔ ۰.۳.۳.

## ۱۲. ریسک‌ها و راه‌حل‌ها

| ریسک | راه‌حل |
| --- | --- |
| بازگشت به بهره‌وری | هر فیچر باید خروجی یادگیری/آمادگی داشته باشد |
| دامنهٔ بزرگ | فازها و معیار پذیرش؛ هر فاز مستقل تست‌پذیر |
| از دست رفتن داده | backup، migration، عدم حذف فیزیکی |
| حجم صوت/PDF | assets، نه JSON |
| کندی | SQLite، ایندکس، pagination، repository |
| نمره‌دهی غیرواقعی | برچسب تخمینی، ارزیابی انسان/AI اختیاری |
| حق نشر | Import محتوای کاربر، license/source |
| پیچیدگی UI | ۷ صفحهٔ اصلی؛ بقیه Advanced |
| AI و حریم خصوصی | رضایت، fallback، قابلیت خاموش کردن |
| موبایل/همگام‌سازی | فاز ۱۲؛ conflict handling |

## ۱۳. تصمیم‌های باز

تأییدشده:

1. **آزمون:** IELTS Academic مسیر اصلی؛ General Training با همان موتور و جدول نمرهٔ جداگانه در ادامه.
2. **پلتفرم:** دسکتاپ Tauri 2؛ Android با Tauri 2؛ iOS با PWA.
3. **AI:** سرویس پیش‌فرض رایگان و بدون ثبت‌نام با سهمیهٔ مناسب؛ امکان Provider/API Key کاربر؛ ارسال داده فقط با رضایت.
4. **زبان:** انگلیسی پیش‌فرض؛ فارسی کامل و قابل انتخاب.

باقی‌مانده برای فاز ۱۲:

1. سرویس/روش همگام‌سازی.
2. Provider پیش‌فرض AI و بررسی پایداری/شرایط آن در زمان پیاده‌سازی.
3. حجم محتوای نمونهٔ آزاد.
4. محدودیت فایل‌ها و سطح دسترسی به فایل‌های کاربر.

## ۱۴. Definition of Done

برای هر فاز:

- کد + UI
- تست واحد/یکپارچه
- migration/backup
- دسترس‌پذیری و RTL/LTR
- مستندات کوتاه
- تست با دادهٔ واقعی/مصنوعی
- معیار پذیرش پاس
- هیچ داده‌ای بی‌صدا حذف نمی‌شود

## ۱۵. ترتیب اجرای کامل

```text
فاز ۰ → ۱ → ۲ → ۳ → ۴ → ۵ → ۶ → ۷ → ۸ → ۹ → ۱۰ → ۱۱ → ۱۲ → ۱۳
```

در طول فازها، این وابستگی‌ها رعایت می‌شود:

- فاز ۳ پیش‌نیاز Today/Plan است.
- فاز ۴ و ۵ پیش‌نیاز ساخت محتوای واقعی‌اند.
- فاز ۶ و ۷ موتور تمرین و تولید را می‌سازند.
- فاز ۸ و 9 بازیابی فعال و حافظه را کامل می‌کنند.
- فاز ۱۰ حلقهٔ سنجش/برنامه را می‌بندد.
- فاز ۱۱ مالکیت داده را تکمیل می‌کند.
- فاز ۱۲ مصرف روزانه و کیفیت بازخورد را اضافه می‌کند.
- فاز ۱۳ محصول را برای انتشار آماده می‌کند.
