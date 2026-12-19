# النشر على Vercel (مع قاعدة Neon PostgreSQL)

هذا الدليل يأخذك من مستودع GitHub إلى تطبيق يعمل على Vercel في ~10 دقائق.
المنصة مبنية على Next.js 16 + Prisma + PostgreSQL، وملف `vercel.json` في جذر المشروع
يضبط أمر البناء ليشمل تطبيق ترحيلات قاعدة البيانات تلقائياً قبل بناء التطبيق.

## المتغيرات المطلوبة

| المتغير | القيمة | ملاحظات |
|---|---|---|
| `DATABASE_URL` | سلسلة اتصال PostgreSQL | استخدم اتصال **Pooled** من Neon (مخصص للـ serverless) |
| `APP_SECRET` | `openssl rand -hex 32` | إجباري — التطبيق لا يُقلع بدون قيمة قوية (64 محرفاً hex) |
| `ALLOWED_ORIGINS` | اختياري | اسم النطاق نفسه هو الافتراضي؛ اضبطه فقط خلف بروكسي يعيد كتابة Host (انظر `.env.example`) |

## الخطوات

1. **أنشئ قاعدة Neon مجانية** على [neon.tech](https://neon.tech):
   - أنشئ مشروعاً (any region قريب من مستخدميك)، ثم انسخ **Connection string (pooled)** من لوحة المشروع.
   - أثناء تجربتك المجانية سعة التخزين والحسابات كافية جداً لمنصة إدارة مركز كامل.

2. **استورد المشروع في Vercel**:
   - Vercel → **Add New… → Project → Import** مستودع `durri`.
   - سيكتفير Vercel إطار Next.js تلقائياً ويقرأ `vercel.json` (أمر البناء: `prisma migrate deploy && next build`).
   - في **Environment Variables** أضف المتغيرين: `DATABASE_URL` (سلسلة Neon) و`APP_SECRET` (قيمة عشوائية قوية).

3. **اضغط Deploy**:
   - أثناء البناء تُطبَّق ترحيلات `prisma/migrations` على قاعدة Neon تلقائياً — لا حاجة لأي خطوة يدوية للسكيمة.

4. **أنشئ أول مدير نظام** (مرة واحدة بعد أول نشر):
   ```bash
   # من جهازك المحلي مع مستودع المشروع — موجهة إلى قاعدة الإنتاج:
   DATABASE_URL="<neon-pooled-url>" APP_SECRET="<نفس قيمة Vercel>" \
   ADMIN_PASSWORD="<كلمة مرور قوية>" bun scripts/bootstrap-admin.ts --username admin
   ```

5. **تحقق من الصحة**: افتح `https://<project>.vercel.app/api/health` → يجب أن ترجع `200`.

## ملاحظات تشغيلية

- **المنطقة الزمنية**: كل التواريخ تُخزن UTC وتُعرض بالتوقيت المحلي للمستخدم — لا حاجة لضبط شيء.
- **الكوكيز**: في الإنتاج على HTTPS تصبح `secure` تلقائياً؛ حماية CSRF (SameSite=Lax + `x-requested-with`) تعمل بدون أي إعداد.
- **البرودة (Cold start)**: خطة Neon المجانية توقف الحساب عند الخمول — أول طلب بعد فترة قد يتأخر ~0.5 ثانية. طبيعي ومقبول للاستخدام الإداري.
- **خطة Vercel Hobby**: مجانية للمشاريع غير التجارية. للمراكز الخيرية/التعليمية هذه عادة كافية؛ وإلا فخطة Pro.
- **النسخ الاحتياطي**: `bun scripts/backup-db.ts` محلياً يعمل مع أي `DATABASE_URL`.

## البديل: أي مضيف Node (self-host)

بناء Next.js هنا يخرج بمخرج standalone:

```bash
npm install               # أو bun install
prisma migrate deploy     # ضد قاعدة PostgreSQL الخاصة بك
next build
NODE_ENV=production node .next/standalone/server.js   # أو bun
```

شغّله خلف وكيل TLS (مثل Caddy — انظر `Caddyfile`) ليمتص HTTPS وترويسات الأمان من `next.config.ts` تعمل كما هي.

## ملاحظة أمنية (TRUST_PROXY)
- على Vercel يكون TRUST_PROXY مفعّلاً تلقائياً لأن بروكسي Vercel يعيد كتابة ترويسات IP.
- عند النشر خلف Caddy أو بروكسي آخر اضبط TRUST_PROXY=true وتأكد أن البروكسي يستبدل X-Forwarded-For وX-Real-IP ولا يمرر قيم العميل.
- عند تشغيل الخادم مباشرة (بلا بروكسي) اترك الافتراضي (alse) لمنع انتحال IP وتجاوز حدود المحاولات.


## المعاينة التجريبية (اختياري)
- أضف المتغير NEXT_PUBLIC_DEMO_MODE=1 في Vercel وأعد النشر لإظهار بطاقات الدخول التجريبي (demo_manager / demo_supervisor / demo_teacher / demo_student — كلمة المرور Demo#12345).
- لزرع بيانات [DEMO] على قاعدة الإنتاج السحابية (Neon): ercel env pull ثم ALLOW_DEMO_SEED=1 bun scripts/seed-demo.ts. لا يوجد حساب ADMIN تجريبي مكشوف.

