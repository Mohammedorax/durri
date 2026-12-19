# التحقق الرسمي بـ TLA-ts — منصة دُرِّي

تقرير مختصر لنماذج التحقق الرسمي (Model Checking) المضافة في `verification/`، والأخطاء التي كشفتها، وإصلاحاتها، والتحقق النهائي.

- **الأداة**: حزمة `tla@0.0.22` (TLA-ts) — تُثبَّت كاعتمادية تطوير.
- **التشغيل محلياً (كل الأنظمة)**: `bun run verify:tla` (أو `node scripts/tla-run.mjs verification`).
- **التشغيل في CI (Linux)**: `bunx tla "verification/*.tla.ts" -noTE`.
- **سبب السكربت `scripts/tla-run.mjs`**: إصدار CLI ‏0.0.22 يفترض فواصل مسارات POSIX في محلّل الوحدات فينهار على مسارات Windows؛ السكربت يستدعي نفس المكتبة العامة (`compile` + `check`) بأسماء ملفات مطبَّعة، ويعمل على Windows/Linux/macOS بنتائج مطابقة.

## النماذج والحدود والنتائج

| النموذج | الكود المرتبط | الحدود المفحوصة | الثوابت | قبل الإصلاح | بعد الإصلاح |
|---|---|---|---|---|---|
| `tokens.tla.ts` | `modules/tokens.ts` · `api/portal/route.ts` · `policies/tokens.ts` | رمز أصلي واحد، فاعلان A/B، قيم TTL حدّية | `oneSuccessorPerToken` · `revokedTokenHasNoPortalSession` · `ttlWithinPolicy` | مخالفتان | ناجح — 133 حالة، 16 مميزة، عمق 3 |
| `payroll.tla.ts` | `modules/payroll.ts` · `modules/schemas.ts` · `policies/payroll.ts` | صف راتب واحد، فاعلان، مبالغ `{0,1}`، `PENDING/PAID`، `frozenBase` شبحي | `paidRequiresReceipt` · `paidAmountsImmutable` | مخالفتان | ناجح — 73 حالة، 24 مميزة، عمق 9 |
| `admin-guard.tla.ts` | `modules/users.ts` | مديران نشطان، فاعلان | `atLeastOneActiveAdmin` | مخالفة | ناجح — 3 حالات، 3 مميزة، عمق 2 |
| `rate-limit.tla.ts` | `rate-limit.ts` · `api/auth/login/route.ts` · `api/portal/route.ts` | قناة واحدة، سقف 5، طلبان A/B | `verificationsWithinLimit` | مخالفة | ناجح — 117 حالة، 42 مميزة، عمق 14 |
| `serial.tla.ts` | `modules/certificates.ts` · `policies/serial.ts` | سنة 2026، مُصدِران، 3 إصدارات، إلغاء | `serialsUnique` · `issuedWithinBound` · `cancelKeepsHistory` | ناجح (سليم بالقفل) | ناجح — 32 حالة، 22 مميزة، عمق 8 |
| `settings.tla.ts` | `modules/settings.ts` · `policies/settings.ts` | قسم/مجمعان، مفاتيح مسموحة، قيم حدّية | `overrideThemeValid` · `effectiveThemeIsAllowed` · `exportNeverEmpty` · `exportOnlyAllowed` · `ttlInBounds` | ناجح | ناجح — 1921 حالة، 96 مميزة، عمق 6 |
| `capacity.tla.ts` | `modules/halaqat.ts` · `modules/people.ts` | حلقة بسعة 2، طالبان A/B | `withinCapacity` | مخالفة سباق (مؤكدة بالكود) | ناجح — قفل داخل المعاملة |
| `plan-unique.tla.ts` | `modules/student-plans.ts` + فهرس فريد جزئي | زوج (طالب، قالب) واحد، طلبان A/B | `atMostOneActivePlan` | مخالفة سباق (مؤكدة بالكود) | ناجح — قفل + فهرس فريد |

> «النجاح» يعني عدم وجود مخالفة ضمن الحالات والحدود المذكورة؛ النماذج لا تغطي كل سلوك التطبيق ولا تغني عن الاختبارات.

## المخالفات المكتشفة (قبل الإصلاح) ومساراتها المضادة

1. **`tokens.tla.ts` — `oneSuccessorPerToken`**
   - المسار: `readA → readB → revokeA → createChildA → revokeB → createChildB` (7 حالات).
   - السبب: `rotateToken` كان يقرأ الرمز ثم يلغي ثم ينشئ في معاملات منفصلة؛ تدويران متزامنان يمرّان بفحص `revokedAt` معاً فينتجان بديلين نشطين.
2. **`tokens.tla.ts` — `revokedTokenHasNoPortalSession`**
   - المسار: `readA → portalLoginCheck → revokeA → portalLoginCreate` (5 حالات).
   - السبب: مسار `/api/portal` كان يفحص الرمز ثم ينشئ الجلسة في استعلام لاحق؛ إلغاء الرمز بين الخطوتين يترك جلسة حية لرمز ملغى.
3. **`payroll.tla.ts` — `paidRequiresReceipt`**
   - المسار: `updateSetsPaidDirect` (حالتان).
   - السبب: `payrollUpdateSchema` كان يسمح بـ`status: 'PAID'`، و`updatePayroll` يضبط الحالة مباشرة دون `paidAt` ودون المرور بمسار `/pay`.
4. **`payroll.tla.ts` — `paidAmountsImmutable`**
   - المسار: `upsertRead → markPaid → upsertWrite(1)` (4 حالات)، ومسارات مشابهة عبر `updateReadAmount`/`updateWriteAmount`.
   - السبب: فحص الحالة ثم الكتابة بلا شرط ذري؛ الصرف بين القراءة والكتابة يُستبدل صامتاً بمبالغ جديدة على سطر معتمد.
5. **`admin-guard.tla.ts` — `atLeastOneActiveAdmin`**
   - المسار: `checkDeactivateA → checkDeactivateB → deactivateA → deactivateB` (5 حالات).
   - السبب: عدّ «آخر مدير نشط» ثم التحديث في معاملة لاحقة؛ تعطيل مديرين متزامنين يترك صفر مدراء نشطين.
6. **`rate-limit.tla.ts` — `verificationsWithinLimit`**
   - المسار: يمرّ طلب `B` من الفحص عند عدّاد صفر ثم يبقى معلّقاً بينما تفشل محاولات `A` خمس مرات، ثم يُتحقق من كلمة مرور `B` فتصل التحققات إلى 6 والسقف 5.
   - السبب: `checkRateLimit` ثم التحقق من كلمة المرور ثم `recordAttempt` خطوات منفصلة؛ الطلبات المتزامنة التي مرّت قبل تسجيل الإخفاقات تتجاوز السقف.

### إصلاح إضافي من مراجعة الكود
- `deactivateAssignment` في `users.ts`: كان يرفض إلغاء تعيين مدير عند وجود مدير آخر واحد (`<= 1` بدل `=== 0`)، فيمنع إلغاء تعيين مدير بشكل خاطئ؛ أُصلح الشرط وأُضيف القفل الاستشاري نفسه.

## الإصلاحات المنفذة

| الملف | التغيير |
|---|---|
| `src/server/policies/*.ts` | دوال نقية مشتركة يستوردها الخادم والنماذج: `clampTokenTtlDays`, `payrollAmountsEditable`, `payrollUpdateAllowsStatus`, `nextCertificateSerial`, `mergeKeyList`, `pickExportKeys`, `clampIntSetting` |
| `src/server/modules/tokens.ts` | `rotateToken` و`revokeToken` في معاملة تفاعلية واحدة مع `updateMany` شرطي (`revokedAt: null`) — الخاسر في السباق يُرفض؛ البديل الجديد يحمل `rotatedFromId` عند الإنشاء |
| `src/app/api/portal/route.ts` | إنشاء الجلسة داخل معاملة تحجز الرمز ذرّياً (`updateMany` حيث `revokedAt: null` والصلاحية سارية)؛ إن خسر السباق يُرفض 401 |
| `src/server/modules/payroll.ts` | كتابات `upsertPayroll`/`updatePayroll` عبر `updateMany` شرطي بالحالة؛ رفض رفع الحالة إلى `PAID` من مسار التحديث العام |
| `src/server/modules/schemas.ts` | `payrollUpdateSchema.status` صار `PENDING` فقط (الإرجاع)؛ الاعتماد حصراً عبر `/pay` |
| `src/server/modules/users.ts` | `withAdminGuard`: معاملة واحدة بقفل `pg_advisory_xact_lock` حول عدّ المدراء وتحديث الحالة/الأرشفة/إلغاء التعيين وإبطال الجلسات؛ تصحيح شرط `deactivateAssignment` إلى `=== 0` |
| `src/server/rate-limit.ts` | `claimRateLimit`: حجز خانة ذرّي لكل القنوات في معاملة واحدة بأقفال مرتبة قبل التحقق، مع انتظار قصير لحجوزات «pending» للسماح بتسجيلات الدخول الشرعية المتزامنة؛ `finalizeFailedAttempts` بدل التسجيل المتأخر |
| `src/app/api/auth/login/route.ts` · `src/app/api/portal/route.ts` | استخدام `claimRateLimit` قبل التحقق وتثبيت سبب الفشل لاحقاً |
| `src/server/modules/certificates.ts` · `settings.ts` | استخدام الدوال النقية المشتركة في الترقيم والقوائم والحدود |

## اختبارات الانحدار المضافة

في `tests/verification-regressions.test.ts` (تعمل ضد الخادم الحي ضمن `bun test`):
- تدوير الرمز المتزامن: ينجح طلب واحد فقط ويبقى بديل نشط واحد.
- حاجز بوابة ولي الأمر تحت 6 طلبات متزامنة: 5 استجابات 401 وواحدة 429.
- رفض `PATCH /api/payroll/{id}` بـ`status=PAID`، وبقاء الاعتماد عبر `/pay` مع `paidAt`، ورفض تعديل المبالغ بعد الاعتماد.
- إلغاء تعيين مدير ثانٍ مسموح، وإلغاء تعيين آخر مدير نشط مرفوض 400.

## التحقق النهائي

- `bun run verify:tla`: **8/8 نماذج ناجحة** (الإحصاءات أعلاه).
- `eslint .`: بلا أخطاء.
- `tsc --noEmit`: بلا أخطاء.
- `next build`: ناجح.
- `bun test`: **99/99 اختباراً ناجحاً** (90 سابقة + 9 انحدارات جديدة) على قاعدة بيانات نظيفة بعد `prisma migrate deploy` + `bootstrap-admin` + `seed-demo`، وخادم الإنتاج المبني.
- CI على GitHub: نجح التشغيل [50431211061](https://github.com/Mohammedorax/durri/actions/runs/50431211061) (1د34ث) — كل الخطوات خضراء بما فيها `bunx tla "verification/*.tla.ts" -noTE` و`bun test` (99 اختباراً).

التقرير المرئي: [`docs/verification/report.html`](verification/report.html).
