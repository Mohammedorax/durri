#!/usr/bin/env bash
# deploy.sh — النشر الدائم للبناء المستقل (المسارات الصحيحة مضمونة)
# يصلح عطب المسارات المتكرر: نسخ static/public إلى المسارات الصحيحة داخل standalone
# ثم إعادة التشغيل والتحقق الصحي. الاستخدام: bash scripts/deploy.sh [build]
set -euo pipefail
cd "$(dirname "$0")/.."

# ضمان بيئة كاملة أولًا: APP_SECRET قوي وDATABASE_URL صحيح بلا طباعة أسرار —
# غيابهما يُسقط «جمع بيانات الصفحات» في البناء (config.ts يفشل سريعًا بلا قيمة افتراضية)
node scripts/ensure-env.mjs

if [ "${1:-}" = "build" ] || [ ! -d .next/standalone ]; then
  echo "⟳ بناء…"
  # توليد عميل Prisma أولًا: بعد أي تثبيت نظيف أو إعادة تدوير بيئة يغيب node_modules/.prisma
  # والبناء ينهار على أول استيراد — postinstall يغطي التثبيت، وهنا نضمنه لنفس الخدمة
  bunx prisma generate >/dev/null
  bunx next build
fi

# السبب الجذري لانهيار الخدمة بعد إعادة تدوير الصندوق: قاعدة البيانات ليست مشغّلة —
# نضمنها أولًا (العنقود تحت .pgdata على 127.0.0.1:5433) فلا يعتمد النشر على حالة سابقة
if ! bun scripts/pg.mjs status 2>/dev/null | grep -q "running"; then
  echo "⟳ تشغيل PostgreSQL…"
  bun scripts/pg.mjs start
  bun scripts/pg.mjs status 2>/dev/null | grep -q "running" || { echo "✗ فشل تشغيل قاعدة البيانات"; exit 1; }
fi

# ضمان المخطط لا العملية فقط: عنقود جديد بعد التدوير = جداول معدومة (P2021) —
# الهجرات idempotent وتُطبق ما ينقص فقط، فلا تلمس مخططًا مكتملًا
echo "⟳ ضمان المخطط…"
bunx prisma migrate deploy >/dev/null

# بذر الحد الأدنى بعد التدوير: قاعدة جديدة = لا مدير ودون بيانات معاينة —
# كلاهما idempotent (ensure-admin ينشئ المدير إن غاب فقط، وseed-demo يقف عند علامة platform.demoData)
echo "⟳ ضمان البذر…"
bun scripts/ensure-admin.ts >/dev/null || echo "⚠ تعذّر ضمان مدير النظام — النشر يتابع"
bun scripts/seed-demo.ts >/dev/null 2>&1 || true

# نسخة احتياطية قبل أي إعادة تشغيل — سلامة البيانات أولًا (آخر 10 نسخ تحت backups/)
echo "⟳ نسخة احتياطية…"
bun scripts/backup-db.ts || echo "⚠ تعذّر النسخ الاحتياطي — النشر يتابع (البيانات في PostgreSQL خارج شجرة البناء)"

# المسارات: standalone يفتقد static/public لأنه لا ينسخهما افتراضيًا — تُنسخ إلى مواضعها الصحيحة
rm -rf .next/standalone/.next/static .next/standalone/public
cp -r .next/static .next/standalone/.next/static
cp -r public .next/standalone/public

bash scripts/rotate-logs.sh || true
pkill -f "standalone/server.js" 2>/dev/null || true
sleep 1
NODE_ENV=production nohup bun .next/standalone/server.js > server.log 2>&1 &

for i in $(seq 1 20); do
  sleep 1
  code=$(curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:3000/api/health || true)
  [ "$code" = "200" ] && { echo "✓ النشر سليم — health 200"; exit 0; }
done
echo "✗ الخدمة لم تستجب بعد النشر — راجع server.log"; exit 1
