#!/usr/bin/env node
/**
 * تدريب استعادة كارثة (DR Drill) — يُثبت أن النسخ الاحتياطية تُستعاد فعلًا، لا مجرد وجودها.
 * الاستخدام: bun scripts/drill-restore.ts [backups/db-....json]
 * يبني قاعدة مؤقتة quran_platform_drill منفصلة كليًا: هجرات نظيفة ثم استعادة النسخة
 * ثم مطابقة أعداد كل جدول مع اللقطة — ثم يسقطها. صفر لمس لقاعدة الإنتاج.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { Prisma } from '@prisma/client';

const PROJECT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DRILL_DB = 'quran_platform_drill';
const BASE = 'postgresql://quran@127.0.0.1:5433';

const t0 = Date.now();
// 1) النسخة: صريحة بالوسيط أو الأحدث تلقائيًا
let file = process.argv[2];
if (!file) {
  const snaps = fs.readdirSync(path.join(PROJECT, 'backups')).filter((f) => f.startsWith('db-') && f.endsWith('.json')).sort();
  if (!snaps.length) { console.error('✗ لا نسخ احتياطية تحت backups/ — شغّل bun run db:backup أولًا'); process.exit(1); }
  file = path.join('backups', snaps.at(-1)!);
}
const abs = path.resolve(PROJECT, file);
const snap = JSON.parse(fs.readFileSync(abs, 'utf8'));
if (!snap.meta?.count || !snap.data) { console.error('✗ صيغة لقطة غير معروفة: ' + file); process.exit(1); }
console.log(`⟳ التدريب على: ${path.relative(PROJECT, abs)} (${snap.meta.count} سجلاً)`);

const admin = new pg.Client({ connectionString: `${BASE}/postgres` });
await admin.connect();
try {
  await admin.query(`DROP DATABASE IF EXISTS "${DRILL_DB}"`);
  await admin.query(`CREATE DATABASE "${DRILL_DB}"`);
} finally { await admin.end(); }

// 2) هجرات نظيفة على القاعدة المؤقتة (تحقق إضافي: المهاجرات تُنتج المخطط كاملًا)
const mig = spawnSync('bunx', ['prisma', 'migrate', 'deploy'], {
  cwd: PROJECT, env: { ...process.env, DATABASE_URL: `${BASE}/${DRILL_DB}?schema=public` }, encoding: 'utf8',
});
if (mig.status !== 0) { console.error('✗ فشل تطبيق الهجرات على قاعدة التدريب\n' + (mig.stderr || mig.stdout).slice(-600)); process.exit(1); }
console.log('✓ هجرات نظيفة طُبّقت على قاعدة التدريب');

// 3) استعادة النسخة فوق قاعدة التدريب فقط
const res = spawnSync('bun', ['scripts/restore-db.ts', path.relative(PROJECT, abs)], {
  cwd: PROJECT, env: { ...process.env, DATABASE_URL: `${BASE}/${DRILL_DB}?schema=public` }, encoding: 'utf8',
});
if (res.status !== 0) { console.error('✗ فشلت الاستعادة على قاعدة التدريب\n' + (res.stderr || res.stdout).slice(-600)); process.exit(1); }

// 4) المطابقة: عدد كل جدول في القاعدة المستعادة = عدد النسخة
const drill = new pg.Client({ connectionString: `${BASE}/${DRILL_DB}` });
await drill.connect();
const models = Prisma.dmmf.datamodel.models;
const mismatches: string[] = [];
let checked = 0;
try {
  for (const m of models) {
    const tbl = '"' + (m.dbName ?? m.name) + '"';
    const r = await drill.query(`SELECT count(*)::int AS n FROM ${tbl}`);
    const want = (snap.data[m.name] ?? []).length;
    checked++;
    if (r.rows[0].n !== want) mismatches.push(`${m.name}: قاعدة=${r.rows[0].n} نسخة=${want}`);
  }
} finally {
  await drill.end();
  // عميل إداري جديد: عميل pg بعد end() لا يُعاد استخدامه — إنشاء واحد نظيف للإسقاط
  const cleaner = new pg.Client({ connectionString: `${BASE}/postgres` });
  await cleaner.connect();
  try { await cleaner.query(`DROP DATABASE IF EXISTS "${DRILL_DB}"`); } finally { await cleaner.end(); }
}

if (mismatches.length) {
  console.error(`✗ التدريب فشل — ${mismatches.length} جدولًا غير مطابق:\n  ${mismatches.join('\n  ')}`);
  process.exit(1);
}
console.log(`✓ تدريب الاستعادة ناجح: ${checked} جدولًا مطابقًا 100% في ${((Date.now() - t0) / 1000).toFixed(1)} ث — الإنتاج لم يُلمس`);
