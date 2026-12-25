<div dir="rtl">

<p align="center">
  <img src="docs/brand/durri-banner.svg" alt="دُرِّي — منصة إدارة مراكز تحفيظ القرآن الكريم" width="840" />
</p>

# دُرِّي — منصة إدارة مراكز تحفيظ القرآن الكريم

**﴿ كَأَنَّهَا كَوْكَبٌ دُرِّيٌّ ﴾ — النور: ٣٥**

منصة SaaS عربية كاملة (RTL) لإدارة مجمعات ومساجد ومركزات تحفيظ القرآن الكريم:
الحلقات والطلاب والمعلمون، جلسات التسميع والحفظ والمراجعة، الخطط الفردية والقوالب،
الحضور والأنشطة والاختبارات والشهادات والرواتب، التقارير والطباعة،
استيراد/تصدير CSV، نظام صلاحيات بالأدوار والنطاق (RBAC)، سجل تدقيق،
وبوابة مستقلة لأولياء الأمور — كل ذلك بواجهة عربية أصلية RTL بتصميم زجاجي مستوحى من المخطوط العربية.

<p align="center">
  <a href="https://github.com/Mohammedorax/durri/actions/workflows/ci.yml"><img src="https://github.com/Mohammedorax/durri/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <img src="https://img.shields.io/badge/Next.js-16-000?logo=nextdotjs" alt="Next.js 16" />
  <img src="https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Prisma-ORM-2D3748?logo=prisma" alt="Prisma" />
  <img src="https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql" alt="PostgreSQL" />
  <img src="https://img.shields.io/badge/Bun-runtime-F472B6?logo=bun" alt="Bun" />
  <img src="https://img.shields.io/badge/TailwindCSS-4-06B6D4?logo=tailwindcss" alt="Tailwind 4" />
  <img src="https://img.shields.io/badge/License-MIT-3DA639" alt="MIT License" />
  <img src="https://img.shields.io/badge/واجهة-عربية%20RTL-10B981" alt="Arabic RTL" />
</p>

<p align="center">
  <a href="https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FMohammedorax%2Fdurri&env=DATABASE_URL%2CAPP_SECRET&project-name=durri&repository-name=durri"><img src="https://vercel.com/button" alt="نشر على Vercel" height="34" /></a>
</p>

## لقطات من المنصة

| لوحة المؤشرات | شاشة الطلاب |
|---|---|
| <img src="docs/screenshots/dashboard.webp" alt="لوحة المؤشرات" width="100%"/> | <img src="docs/screenshots/students.webp" alt="شاشة الطلاب" width="100%"/> |

| جلسات التسميع | كشف الحضور |
|---|---|
| <img src="docs/screenshots/sessions.webp" alt="جلسات التسميع" width="100%"/> | <img src="docs/screenshots/attendance.webp" alt="كشف الحضور" width="100%"/> |

## المزايا

- **إدارة متعددة المستويات**: مجمعات ← مساجد ← حلقات ← طلاب، مع هوية بصرية موحدة لكل قسم قابلة للتخصيص.
- **نظام خطط حفظ كامل**: قوالب خطط قابلة للتصميم (خطوط/صفوف/أعمدة)، إصدار خطة لكل طالب، تسجيل التقدم اليومي (حفظ/مراجعة/تراكمي)، وطباعة الخطط لتوزيعها على الطلاب.
- **جلسات التسميع**: تسجيل الحفظ والمراجعة والتقييم لكل جلسة مع تتبع الأخطاء والدرجات.
- **الحضور**: كشوف حضور بالحلقات مع إحصاءات غياب متأخر.
- **الاختبارات والشهادات**: اختبارات بأنواعها (شهري/نهائي/تحديد مستوى)، شهادات برقم مسلسل محمي من التكرار وقابلة للطباعة.
- **الرواتب**: سطور رواتب شهرية للمعلمين (أساسي/مكافأة/خصم) مع اعتماد الصرف وتاريخه ووسيلة الدفع، وحماية السطر المعتمد من التعديل قبل إرجاعه إلى «مستحق».
- **تقارير وطباعة**: تقارير جاهزة + تصدير CSV (أعمدته تُضبط من الإعدادات) + طباعة موسومة بشعار المنصة.
- **بوابة ولي الأمر**: رمز عشوائي عالي الأمان (SHA-256 + APP_SECRET) يعرض للولي تقدم ابنه فقط — دون أي بيانات حساسة.
- **مصادقة ثنائية TOTP (RFC 6238)**: تفعيل ذاتي من تبويب «الأمان» برمز تحدٍّ موقّع بين الخطوتين و10 رموز استرداد أحادية الاستخدام مجزأة scrypt بملح مستقل لكل رمز، ومفتاح TOTP مشفر عند التخزين بمعيار AES-256-GCM بمفتاح مشتق من APP_SECRET مع هجرة شفافة للقيم القديمة — بلا حزم خارجية ([الدليل](docs/2FA.md)).
- **استرجاع كلمة المرور ذاتياً**: «نسيت كلمة المرور؟» يرسل رمزاً أحادي الاستخدام (15 دقيقة، مجزأً SHA-256) إلى البريد المسجل عبر قناة بريد مضبوطة (`MAIL_DRIVER=resend` أو `log`)، والرمز الصحيح يعيد التعيين ويُبطل كل الجلسات الحية — باستجابة عامة لا تعدّد الحسابات.
- **RBAC + نطاقات**: 6 أدوار (مدير نظام/مدير مجمع/مشرف مسجد/معلم/طالب/ولي أمر) — التحقق على الخادم في كل طلب.
- **أرشفة منطقية وسجل تدقيق**: لا حذف نهائي للسجلات المترابطة، و`AuditLog` للقراءة فقط لا يمكن تعديله من الواجهة.
- **استيراد CSV بمعاينة**: تحقق من الأعمدة والعلاقات والتكرار قبل أي كتابة، مع تقرير لكل صف.
- **PWA عربية**: تعمل على الجوال كتطبيق مثبت، مع عامل خدمة يكشف القشرة والأصول الثابتة دون أي استجابة API.

## البنية التقنية

- **الإطار**: Next.js 16 (App Router) + TypeScript — واجهة وAPI في تطبيق واحد.
- **قاعدة البيانات**: PostgreSQL عبر Prisma بترحيلات SQL مراجَعة في `prisma/migrations/`.
- **الواجهة**: Tailwind CSS 4 + shadcn/ui، RTL أصيل، خط [SA Hazm](public/fonts) للنصوص وأميري للعناوين، ونظام حركة موسّقي موحّد يسكن مع `prefers-reduced-motion`.
- **الخادم** (`src/server/`): جلسات في قاعدة البيانات، scrypt لكلمات المرور، تحديد محاولات دائم في قاعدة البيانات، CSRF (Origin + `x-requested-with` + SameSite=Lax)، ترويسات أمان OWASP من `next.config.ts`، وتوثيق OpenAPI 3.1 كامل في `docs/openapi.yaml`.
- **الجودة**: `bun test` (172 اختباراً — مصادقة، نطاقات، مسح أدوار 4×39 مسار، أمن تعودي، انحدارات التحقق الرسمي، عقد تباين الطباعة)، CI في GitHub Actions يشغّل البوابات كلها، وجدولة خارجية للتذكيرات عبر `vercel.json` (crons) محمية بـ`CRON_SECRET`.
- **التحقق الرسمي**: `bun run verify:tla` — 8 نماذج TLA-ts في `verification/` (رموز البوابة، الرواتب، حراسة المدراء، تسلسل الشهادات، الإعدادات، حاجز الدخول) مع تقرير في `docs/verification.md`.

## التشغيل محلياً

```bash
bun install
bun run db:up            # PostgreSQL محلي (embedded) على 5433
bun run db:migrate       # تطبيق الترحيلات
bun run bootstrap:admin  # أول مدير نظام: ADMIN_PASSWORD=... bun scripts/bootstrap-admin.ts --username admin
bun run dev              # التطبيق على http://localhost:3000
bun test                 # 172 اختباراً ضد الخادم الحي
bun run verify:tla       # 8 نماذج تحقق رسمي TLA-ts
```

متغيرات البيئة في `.env` (راجع `.env.example`): `DATABASE_URL` و`APP_SECRET` و`ALLOWED_ORIGINS` اختيارياً.
ملاحظة: ملف القفل `bun.lock` مُلتزَم في المستودع لتثبيت إصدارات الحزم بين الأجهزة وCI — حدّثه بـ`bun install` بعد أي تغيير في الاعتماديات.

## وضع المعاينة (بيانات وحسابات تجريبية)

- تُزرع البيانات التجريبية بأمر: `bun scripts/seed-demo.ts` (قبل التشغيل على قاعدة محلية، أو مع `ALLOW_DEMO_SEED=1` لقاعدة المعاينة السحابية). تُنشئ مجمع `[DEMO]` معزولاً (مسجدان، معلم، حلقة، 5 طلاب، جلسات، حضور، اختبار، راتب، نشاط، قالب خطة وخطة بتسجيلات، إشعار أولياء أمور).
- الحسابات التجريبية كلها **بلا دور ADMIN عام** (لا يوجد مدير نظام تجريبي مكشوف)، وكلمة مرورها `Demo#12345`:
  `demo_manager` (مدير المجمع) · `demo_supervisor` (مشرف المسجد) · `demo_teacher` (المعلم) · `demo_student` (الطالب).
- تظهر بطاقاتها في شاشة الدخول فقط عند بناء الواجهة بمتغير `NEXT_PUBLIC_DEMO_MODE=1` (مضبوط على مشروع Vercel للمعاينة)؛ وبدونه تبقى مخفية.
- حساب مدير النظام الحقيقي منفصل بكلمة مرور قوية ولا يُعرض أبداً. في الإنتاج الجاد: أزل `NEXT_PUBLIC_DEMO_MODE` واحذف بيانات `[DEMO]` عند الانتهاء.

## النشر على Vercel (مجاني)

الطريقة الأسهل: زر **Deploy to Vercel** أعلاه، ثم أضف `DATABASE_URL` (من [Neon](https://neon.tech) — خطة مجانية) و`APP_SECRET`، وسيطبّق البناء الترحيلات تلقائياً (`prisma migrate deploy && next build`).
الدليل المفصل خطوة بخطوة (بما فيه إنشاء أول مدير نظام بعد النشر): **[docs/DEPLOY.md](docs/DEPLOY.md)**.

## بنية المستودع

```
src/app/          الصفحات ومسارات API (Next.js App Router)
src/components/   الشاشات (29 شاشة) + مكونات shadcn/ui
src/lib/          العميل والخطافات والأدوات المشتركة
src/server/       نواة الخادم: RBAC، الصلاحيات، الجلسات، التدقيق
src/server/modules/  وحدات الأعمال: الطلاب، الحلقات، الجلسات، الخطط، الشهادات…
prisma/           السكيمة والترحيلات
docs/             OpenAPI، نظام الثيم (THEME.md)، الهوية (brand/)، دليل النشر
scripts/          التشغيل والصيانة (DB، بذر، فحص دخاني، نشر)
tests/            اختبارات الخادم
```

## ملاحظات أمان سريعة

- كلمات المرور: scrypt (N=131072 وفق توصية OWASP، بملح لكل مستخدم — التحقق يقرأ المعاملات من الوسم فيبقى متوافقاً مع التجزئات القديمة)؛ لا تخزين لأي سر خام.
- الكوكيز: httpOnly + SameSite=Lax + secure في الإنتاج.
- الحقول المخصصة أنواع آمنة فقط — لا تنفيذ أي شيفرة من مدخلات المستخدم.

## الرخصة

المشروع مرخّص تحت رخصة **MIT** — راجع [LICENSE](LICENSE).

</div>

---

<div dir="ltr" align="left">

## English

**Durri** — a full Arabic-first (RTL) SaaS platform for managing Quran memorization centers: multi-tenant complexes → mosques → halaqat → students, with recitation sessions, individual memorization plans (template designer + printing), attendance, exams, certificates with guarded serial numbers, payroll, reports, CSV import/export, a secure guardian portal, RBAC with 6 roles and server-side scope checks, soft-archive + immutable audit log, and a PWA Arabic UI.

**Stack**: Next.js 16 (App Router) · TypeScript · Prisma + PostgreSQL · Tailwind 4 + shadcn/ui · Bun · zod · react-query v5.

**Quickstart**: `bun install && bun run db:up && bun run db:migrate && bun run dev` — tests: `bun test`.

**Deploy**: Vercel + Neon (free tier) in ~10 minutes — see the Deploy button above and [docs/DEPLOY.md](docs/DEPLOY.md).

© 2026 [Mohammedorax](https://github.com/Mohammedorax) — MIT License. See [LICENSE](LICENSE).

</div>
