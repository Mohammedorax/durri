#!/usr/bin/env bash
# rotate-logs.sh — دوران آمن للسجلات: يمنع امتلاء القرص بحلقة أخطاء.
# يحتفظ بآخر 5 دورات لكل سجل. الاستخدام: bash scripts/rotate-logs.sh
cd "$(dirname "$0")/.."
for lg in server.log dev.log; do
  [ -f "$lg" ] || continue
  size=$(stat -c%s "$lg")
  [ "$size" -lt 10485760 ] && continue # تحت 10MB: لا دوران
  for i in 4 3 2 1; do [ -f "$lg.$i" ] && mv -f "$lg.$i" "$lg.$((i+1))"; done
  mv -f "$lg" "$lg.1"; : > "$lg"
  echo "⟳ دوران $lg (${size} بايت → $lg.1)"
done
# الاحتفاظ بآخر 5 دورات فقط
for lg in server.log dev.log; do
  for i in 5 6 7 8 9; do [ -f "$lg.$i" ] && rm -f "$lg.$i"; done
done
echo "✓ دوران السجلات مكتمل"
