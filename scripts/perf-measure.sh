#!/bin/bash
# Accurate live measurement of /api timings with a real demo session (read-only; no DB writes beyond login audit session).
BASE=http://127.0.0.1:3000
JAR=/tmp/perf_cookies.txt
rm -f "$JAR"

echo "== login =="
LOGIN_CODE=$(curl -s -o /tmp/login_body.txt -w "%{http_code}" \
  -c "$JAR" \
  -H 'Content-Type: application/json' \
  -H "Origin: $BASE" \
  -H 'x-requested-with: XMLHttpRequest' \
  -H 'Referer: '"$BASE"'/login' \
  -d '{"username":"demo_manager","password":"Tahfiz#2026"}' \
  "$BASE/api/auth/login")
echo "login HTTP: $LOGIN_CODE"
head -c 300 /tmp/login_body.txt; echo

measure() {
  local path="$1"; shift
  echo "== $path (5 runs) =="
  for i in 1 2 3 4 5; do
    curl -s -o /dev/null -b "$JAR" \
      -H "Origin: $BASE" -H 'x-requested-with: XMLHttpRequest' \
      -w "run$i: time_total=%{time_total}s http=%{http_code} size=%{size_download}B\n" \
      "$BASE$path"
  done
}

measure /api/students
measure /api/sessions
measure /api/reports
