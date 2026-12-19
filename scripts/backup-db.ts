#!/usr/bin/env node
/**
 * نسخة احتياطية كاملة لقاعدة البيانات بصيغة JSON (لقطة كل الجداول) — استعادة عبر db:restore.
 * التشغيل: bun run db:backup — يحتفظ بآخر 10 نسخ تحت backups/ ويطبع المسار والحجم.
 * تقرأ الجداول من مخطط Prisma نفسه (dmmf) فلا تتقادم عند إضافة نماذج.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Prisma, PrismaClient } from '@prisma/client';

const PROJECT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(PROJECT, 'backups');
const KEEP = 10;

const db = new PrismaClient();
const models = Prisma.dmmf.datamodel.models.map((m) => m.name);

try {
  fs.mkdirSync(OUT, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
  const file = path.join(OUT, `db-${stamp}.json`);
  const data = {};
  for (const m of models) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    data[m] = await (db as any)[m[0].toLowerCase() + m.slice(1)].findMany();
  }
  const payload = JSON.stringify({ meta: { at: new Date().toISOString(), models, count: models.reduce((s, m) => s + data[m].length, 0) }, data }, null, 1);
  fs.writeFileSync(file, payload);
  fs.chmodSync(file, 0o600); // النسخة تحتوي بيانات أشخاص — صلاحيات المالك فقط منذ لحظة الإنشاء
  // نسخة خارج الصندوق إن ضُبط المسار: النسخ داخل مجلد المشروع تُمحى مع إعادة تدوير البيئة
  const extra = process.env.BACKUP_EXTRA_DIR;
  if (extra) { fs.mkdirSync(extra, { recursive: true }); fs.writeFileSync(path.join(extra, path.basename(file)), payload, { mode: 0o600 }); }
  // الاحتفاظ بآخر KEEP نسخ فقط — الأقدم يُحذف تلقائياً
  const snaps = fs.readdirSync(OUT).filter((f) => f.startsWith('db-') && f.endsWith('.json')).sort();
  for (const old of snaps.slice(0, Math.max(0, snaps.length - KEEP))) fs.unlinkSync(path.join(OUT, old));
  const size = fs.statSync(file).size;
  console.log(`✓ نسخة احتياطية: ${path.relative(PROJECT, file)} (${(size / 1024).toFixed(1)} KB) — المحفوظات: ${Math.min(snaps.length, KEEP)}/${KEEP}`);
} finally {
  await db.$disconnect();
}
