#!/bin/sh
# إيقاف خوادم Next نهائياً — العملية تعيد تسمية عنوانها إلى next-server فلا تصيبها
# pkill -f "server.js"، وقد سبب ذلك حادثة خادم قديم يجيب على منفذ الاختبار بنتائج كاذبة.
# الاستخدام: scripts/stop-server.sh  ثم تأكد بـ ss -ltn أن المنافذ 3000/3202 حرّة.
pkill -f next-server 2>/dev/null
sleep 1
if pgrep -f next-server >/dev/null 2>&1; then
  echo "ما يزال حياً بعد pkill:"
  pgrep -af next-server
  exit 1
fi
echo "توقفت كل عمليات next-server"
