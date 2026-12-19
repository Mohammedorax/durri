#!/usr/bin/env bash
# monitor.sh — فحص إنتاج شامل بنتيجة واحدة واضحة وخروج غير صفري عند أي عطب.
# الاستخدام: bash scripts/monitor.sh  (للجدولة والتحقق اليدوي معًا)
set -u
cd "$(dirname "$0")/.."
FAIL=0
say() { echo "$1"; }

# 1) الخدمة
code=$(curl -s -o /dev/null -w "%{http_code}" --max-time 5 http://127.0.0.1:3000/api/health || true)
[ "$code" = "200" ] && say "✓ الخدمة: health 200" || { say "✗ الخدمة: health=$code"; FAIL=1; }

# 2) قاعدة البيانات: اتصال فعلي + مخطط موجود (يكشف عنقود فارغ مثل P2021)
bun -e "import pg from 'pg'; const c=new pg.Client(process.env.DATABASE_URL!); c.connect().then(async()=>{const t=await c.query(\"select count(*)::int n from information_schema.tables where table_schema='public'\"); console.log('✓ قاعدة البيانات: متصلة — جداول public='+t.rows[0].n); if(t.rows[0].n<20){console.log('✗ المخطط ناقص!'); process.exit(1)} await c.end()}).catch(e=>{console.log('✗ قاعدة البيانات: '+e.message.slice(0,80)); process.exit(1)})" || FAIL=1

# 3) القرص
pct=$(df /home/z | awk 'NR==2{gsub("%",""); print $5}')
[ "$pct" -lt 85 ] && say "✓ القرص: مستخدم ${pct}%" || { say "✗ القرص: ${pct}% — فوق حد 85%"; FAIL=1; }

# 4) حجم السجلات (حد 50MB قبل الدوران)
for lg in server.log dev.log; do
  if [ -f "$lg" ]; then
    mb=$(( $(stat -c%s "$lg") / 1048576 ))
    [ "$mb" -lt 50 ] && say "✓ ${lg}: ${mb}MB" || { say "✗ ${lg}: ${mb}MB — شغّل rotate-logs"; FAIL=1; }
  fi
done

# 5) أخطاء حديثة في السجل (آخر 200 سطر، بلا ضوضاء الأصول المعروفة)
errs=$(tail -200 server.log 2>/dev/null | grep -iE "error|exception|unhandled" | grep -v "أصل\|origin=" | head -5)
[ -z "$errs" ] && say "✓ السجل: بلا أخطاء حديثة" || { say "⚠ السجل فيه أخطاء حديثة:"; echo "$errs"; }

[ "$FAIL" = "0" ] && { echo "── الحالة: أخضر ✓"; exit 0; } || { echo "── الحالة: أحمر ✗"; exit 1; }
