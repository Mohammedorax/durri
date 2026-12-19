# تقرير التدقيق والإصلاح — دُرِّي (2026-12-19)

## خط الأساس
- `main @ d92a072` — CI أخضر (run `50431413360`): ESLint · tsc · TLA-ts 6/6 · build · 90/90 اختبار.
- `bun audit`: ثغرتان High (`deepmerge-ts <8`، `effect ≤3.22`).
- `designlint`: 0 أخطاء / 12 تحذيراً.
- لم يُعدَّل أي كود قبل اعتماد الخطة.

## النتائج والإصلاحات المنفذة

| # | الشدة | النتيجة | الإصلاح | الحالة |
|---|---|---|---|---|
| F1 | عالية | XSS مخزَّن عبر `logoUrl` في نافذة طباعة التقارير | `isSafeLogoDataUrl` (Base64 لصيغ محددة) في `policies/settings.ts` + تطبيق في `validateSectionValue` و`resolvedPrintIdentity` و`/api/auth/me` و`/api/identity` + تهريب `logoUrl` في `reports.tsx` | مُصلَح ومختبر (وحدات + حفظ API) |
| F2 | عالية | بيانات دخول تجريبية ظاهرة دائماً في شاشة الدخول | إخفاء الصندوق خلف `NEXT_PUBLIC_DEMO_MODE=1` وتوحيد كلمات المعاينة مع `seed-demo` (`Demo#12345`) | مُصلَح (اختبار ثابت + بناء الإنتاج يخفي) |
| F3 | عالية | `bun audit`: ثغرتان عاليتان في اعتماديات وسيطة | إزالة `@hookform/resolvers` غير المستخدم + `overrides`: `deepmerge-ts ^8.0.2` و`effect ^3.22.6` + خطوة `bun audit` في CI | مُصلَح (`bun audit`: No vulnerabilities; `prisma generate`/migrate/build سليمة) |
| F4 | متوسطة | تجاوز نطاق في `POST /api/settings?action=preview` | `assertInScope(ctx, { complexId })` قبل قراءة المعاينة | مُصلَح ومختبر (مدير مجمع A → مجمع B = 403) |
| F5 | متوسطة | قناة توقيت: `DUMMY_HASH` بـ`N=16384` مقابل `N=131072` | تجزئة وهمية بمعاملات `s2$131072$8$1$...` الحالية | مُصلَح (اختبار ثابت؛ قياس التوقيت لم يُنفَّذ) |
| F6 | متوسطة | سباق سعة الحلقات وسباق تكرار الخطط النشطة | أقفال `pg_advisory_xact_lock` داخل معاملات في `createStudent`/`transferStudent`/`enrollStudents`/`updateHalaqah`/`createPlansFromTemplate` + هجرة فهرس فريد جزئي `StudentPlan_active_template_unique` + نموذجا TLA-ts (`capacity`، `plan-unique`) | مُصلَح ومختبر (99/99 + نماذج 8/8) |
| F7 | متوسطة | استيراد الطلاب يتجاوز السعة ويكتب خارج معاملة | إعادة استخدام `createStudent` الموحّد داخل `commitImport` (نطاق + سعة ذرّية + معاملة) | مُصلَح ومختبر (استيراد لحلقة ممتلئة → created=0 ومرفوض بسبب) |
| F8 | متوسطة | إشعار مستخدم داخل المجمع عبر المسجد يُرفض خطأً | جلب `mosque.complexId` لكل التعيينات بلا `take:5` وفحص النطاق الكامل | مُصلَح ومختبر (داخل=201، خارج=403) |
| F9 | متوسطة | `updateExam` بلا تحقق من الحلقة/الممتحن الجديد | تحقق من Archived والمسجد وملكية المعلم للحلقة الجديدة + وجود الممتحن؛ منع `null` للمعلم | مُصلَح ومختبر (حلقة معلم آخر/مسجد آخر/ممتحن مفقود → 4xx، تعديل مشروع 200) |
| F10 | منخفضة | جسم multipart للاستيراد بلا حد عند غياب Content-Length | `readBodyBytesLimited` قراءة متدفقة بحد بايتات فعلي + إعادة بناء `Request` لـ`formData` | مُصلَح ومختبر يدوياً (multipart سليم 200) |
| F11 | منخفضة/سياقية | `TRUST_PROXY` مفعّل افتراضياً | صار الافتراضي **`false`** (آمن للنشر المباشر) ويتفعّل تلقائياً على Vercel (`process.env.VERCEL`) أو بـ`TRUST_PROXY=true` صراحةً خلف Caddy/بروكسي؛ وُثّق في `.env.example` و`docs/DEPLOY.md`، وCI يضبطه `true` لمحاكاة البروكسي | مُصلَح (لم يُختبر نشر Vercel فعلي بعد) |
| F12 | تحصين | offset غير محدود، scrypt 128MB/محاولة، تحذيرات تصميم، وصولية/أداء حي | حد `page` = 10,000 في `parseListArgs` و`getPagination`؛ بقية البنود موثقة كمخاطر/توصيات | جزئي (حد الصفحة مُصلَح؛ أداء/وصولية غير مُتحققين) |

## الاختبارات والتحقق النهائي (محلياً قبل الرفع)
- `bun x eslint .`: بلا أخطاء.
- `bun x tsc --noEmit`: بلا أخطاء.
- `bun run verify:tla`: **8/8 نماذج ناجحة** (6 سابقة + `capacity.tla.ts` + `plan-unique.tla.ts`).
- `bun audit`: **No vulnerabilities found**.
- `next build`: ناجح.
- `prisma migrate reset` محلياً: طبّق الهجرة الجديدة `20261219090000_student_plan_active_unique` بنجاح.
- `bun test`: **99/99 اختباراً** (11 ملفات) على قاعدة نظيفة + `bootstrap-admin` + `seed-demo` وخادم الإنتاج المبني، بما فيها 9 اختبارات جديدة في `tests/audit-regressions.test.ts`.
- فحص multipart يدوي: `POST /api/import` بـ`FormData` → 200 وتقرير معاينة صحيح.
- CI على GitHub بعد الرفع (commit `f4245db`): نجح التشغيل [50434783319](https://github.com/Mohammedorax/durri/actions/runs/50434783319) في 1د23ث — شمل `bun audit` و`bunx tla` (8 نماذج) و99 اختباراً.

## المخاطر المتبقية (صريحة)
- F1: أُثبت بالإصلاح والاختبارات الساكنة/الوحدات؛ لم يُختبر هجوم XSS حي بمتصفح آلي (غير متوفر).
- F5: تساوي التوقيت مستنتج من توحيد المعاملات؛ لم يُقس بالبنشمارك.
- F11: الافتراضي الآن `false`؛ عند النشر خلف Caddy أو بروكسي غير Vercel يجب ضبط `TRUST_PROXY=true` مع ضمان استبدال البروكسي لترويسات IP.
- `scrypt N=131072 r=8` يستهلك ~128MB لكل تحقق؛ الحاجز يحدّ المحاولات لكل حساب/IP لكن هجوماً موزعاً على حسابات/IPs كثيرة قد يرفع الذاكرة — يحتاج حمل اختبار/حدود اتصال في النشر.
- الأداء والوصولية الحية (لوحة مفاتيح/قارئ شاشة) غير مُتحققين آلياً.
- `bun audit` يفحص الشجرة الحالية وقت التشغيل؛ ثغرات جديدة مستقبلاً تحتاج تحديثاً دورياً.

## التراجع (Rollback)
- كل الإصلاحات في دفعة واحدة قابلة للعكس: `git revert <commit-sha>` (يعيد الكود والهجرة؛ الفهرس الفريد يُحذف بـ`DROP INDEX "StudentPlan_active_template_unique";` إن لزم).
- ملاحظة: الهجرة أضافت فهرساً فريداً جزئياً؛ إن وُجدت بيانات إنتاج فيها خطتان نشطتان مسبقاً لنفس (طالب، قالب) ستفشل الهجرة ويجب تنظيف التكرار أولاً.

## الملفات المعدلة/المضافة
`.github/workflows/ci.yml`, `.gitignore`, `README.md`, `bun.lock`, `package.json`, `tsconfig.json`, `prisma/migrations/20261219090000_student_plan_active_unique/migration.sql`, `src/server/api.ts`, `src/server/policies/settings.ts`, `src/server/modules/{settings,notifications,exams,people,halaqat,student-plans,import,list}.ts`, `src/app/api/{auth/login/route,settings/route,import/route}.ts`, `src/app/api/auth/me/route.ts`, `src/app/api/identity/route.ts`, `src/components/screens/{reports,login}.tsx`, `verification/{capacity,plan-unique}.tla.ts`, `tests/audit-regressions.test.ts`, `docs/verification.md`, `docs/verification/report.html`, `docs/audit-report.md`, `docs/audit/report.html`.

اللوحة المرئية النهائية: [`docs/audit/report.html`](audit/report.html).
