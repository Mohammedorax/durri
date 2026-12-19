#!/usr/bin/env node
/* إصلاح .env تلقائيًا: سكربت توفير البيئة يعيد كتابته في كل تدوير بقيم افتراضية
   (SQLite بلا APP_SECRET) — هذا السكربت يضمن القيم الصحيحة بلا طباعة أي أسرار. */
import { readFileSync, writeFileSync, existsSync, appendFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import path from 'node:path';

const FILE = path.resolve(process.cwd(), '.env');
const PG_URL = 'postgresql://quran@127.0.0.1:5433/quran_platform';

let content = existsSync(FILE) ? readFileSync(FILE, 'utf8') : '';
const lines = content.split('\n').filter(Boolean);
const get = (k) => lines.find((l) => l.startsWith(`${k}=`));
let changed = false;

// DATABASE_URL: يجب أن يشير إلى PostgreSQL المحلي — أي قيمة file: أو غياب = خطأ
const urlLine = get('DATABASE_URL');
if (!urlLine || /DATABASE_URL=file:/.test(urlLine) || urlLine.includes('DATABASE_URL=""')) {
  const idx = lines.findIndex((l) => l.startsWith('DATABASE_URL='));
  if (idx >= 0) lines[idx] = `DATABASE_URL=${PG_URL}`;
  else lines.push(`DATABASE_URL=${PG_URL}`);
  changed = true;
  console.log('[ensure-env] أصلح DATABASE_URL إلى PostgreSQL المحلي');
}

// APP_SECRET: مطلوب دائمًا (رموز أولياء الأمور تُجزأ به) — توليد قوي إن غاب
if (!get('APP_SECRET') || /APP_SECRET=(""|change-me)/.test(get('APP_SECRET'))) {
  lines.push(`APP_SECRET=${randomBytes(32).toString('hex')}`);
  changed = true;
  console.log('[ensure-env] ولّدت APP_SECRET قويًا (32 بايت hex)');
}

if (changed) writeFileSync(FILE, lines.join('\n') + '\n', { mode: 0o600 });
console.log('[ensure-env] جاهز — المفاتيح:', lines.map((l) => l.split('=')[0]).join('، '));
