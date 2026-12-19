#!/usr/bin/env node
/**
 * استعادة نسخة احتياطية JSON فوق قاعدة البيانات الحالية — عملية تدميرية للبيانات الحالية.
 * التشغيل: bun run db:restore backups/db-YYYY-MM-DD-HH-MM-SS.json
 * تفرغ الجداول بTRUNCATE CASCADE ثم تعيد الإدخال بترتيب توبيولوجي للعلاقات، وتضبط عدّادات المفاتيح.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Prisma, PrismaClient } from '@prisma/client';

const PROJECT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const file = process.argv[2];
if (!file) {
  console.error('الاستخدام: bun run db:restore <backups/db-....json>  — تحذير: يستبدل البيانات الحالية كلياً');
  process.exit(1);
}
const abs = path.resolve(PROJECT, file);
if (!fs.existsSync(abs)) throw new Error('ملف النسخة غير موجود: ' + abs);

const db = new PrismaClient();
const models = Prisma.dmmf.datamodel.models;
const camel = (n: string) => n[0].toLowerCase() + n.slice(1);
const table = (n: string) => '"' + (models.find((m) => m.name === n)?.dbName ?? n) + '"';

// ترتيب Kahn على حواف المفاتيح الأجنبية الحقيقية فقط (relationFromFields ليست فارغة):
// الأب قبل الابن قطعياً — علاقات الوصول العكسية لا تعتبر حواف، وبقايا الدوائر تُدرج أخيراً
const names = models.map((m) => m.name);
const dependents = new Map<string, Set<string>>(names.map((n) => [n, new Set()]));
const indeg = new Map<string, number>(names.map((n) => [n, 0]));
for (const m of models) {
  for (const f of m.fields) {
    if (f.kind === 'object' && f.relationFromFields?.length && f.type !== m.name && names.includes(f.type)) {
      if (!dependents.get(f.type)!.has(m.name)) {
        dependents.get(f.type)!.add(m.name);
        indeg.set(m.name, (indeg.get(m.name) ?? 0) + 1);
      }
    }
  }
}
const order: string[] = [];
const ready = names.filter((n) => indeg.get(n) === 0).sort();
while (ready.length) {
  const n = ready.shift()!;
  order.push(n);
  for (const dep of dependents.get(n)!) {
    const d = (indeg.get(dep) ?? 0) - 1;
    indeg.set(dep, d);
    if (d === 0) ready.push(dep);
  }
}
for (const rest of names) if (!order.includes(rest)) order.push(rest);

try {
  const snap = JSON.parse(fs.readFileSync(abs, 'utf8'));
  if (!snap.meta || !snap.data) throw new Error('الصيغة غير معروفة — لا meta/data');
  const all = models.map((m) => table(m.name)).join(', ');
  await db.$executeRawUnsafe(`TRUNCATE TABLE ${all} RESTART IDENTITY CASCADE`);
  let inserted = 0;
  for (const name of order) {
    const rows = snap.data[name] ?? [];
    if (rows.length === 0) continue;
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (db as any)[camel(name)].createMany({ data: rows, skipDuplicates: true });
      inserted += rows.length;
    } catch (e) {
      throw new Error(`فشل إدخال ${name} (${rows.length} سطراً): ${(e as Error).message?.slice(0, 240)}`);
    }
    // ضبط عدّاد المفتاح التلقائي إلى أعلى قيمة موجودة
    const autoId = models.find((m) => m.name === name)?.fields.find((f) => f.name === 'id' && f.isId && (f.default as { name?: string } | undefined)?.name === 'autoincrement');
    if (autoId) {
      const maxId = rows.reduce((s: number, r: { id?: number }) => Math.max(s, Number(r.id) || 0), 0);
      if (maxId > 0) await db.$executeRawUnsafe(`SELECT setval(pg_get_serial_sequence(${table(name)}, 'id'), ${maxId})`);
    }
  }
  console.log(`✓ استُعيد ${inserted} سجلاً في ${models.length} جدولاً من ${file}`);
} finally {
  await db.$disconnect();
}
