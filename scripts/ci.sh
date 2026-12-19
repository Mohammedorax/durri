#!/usr/bin/env bash
# ci.sh — بوابة الجودة الكاملة محليًا: نفس ما يفعله CI قبل أي نشر.
# الاستخدام: bash scripts/ci.sh  (ينجح فقط إذا كان كل البوابات خضراء)
set -euo pipefail
cd "$(dirname "$0")/.."

node scripts/ensure-env.mjs
echo "── 1/4 lint"; bunx eslint . && echo "✓ eslint"
echo "── 2/4 الأنواع"; bunx tsc --noEmit && echo "✓ tsc"
echo "── 3/4 الاختبارات"; timeout 300 bun test 2>&1 | tail -3
echo "── 4/4 البناء"; bunx prisma generate >/dev/null; APP_SECRET="${APP_SECRET:-$(openssl rand -hex 32)}" timeout 400 bunx next build >/dev/null && echo "✓ build"
echo "── البوابات الأربع خضراء ✓"
