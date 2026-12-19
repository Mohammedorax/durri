#!/usr/bin/env node
/**
 * DesignLint (Deslint) — مدقق تنسيقي ساكن لنظام تصميم المنصة
 * يفحص ملفات src ضد رموز التصميم المعتمدة ويُخرج مخالفات file:line.
 * القواعد: ألوان خام، مقاسات خطوط/تباعد خارج السلم، z-index عشوائي، ظلال خارج الثيم،
 * نصف قطر عشوائي، صور بلا بديل، عناصر ناطقة بلا دلالة.
 * الاستخدام: node scripts/designlint.mjs [--strict]
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = process.cwd();
const SRC = join(ROOT, 'src');
const files = [];
(function walk(d) {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.tsx?$/.test(f)) files.push(p);
  }
})(SRC);

// سلم الأنظمة المعتمد: مقاسات الخط النصية المسموحة ووحدات التباعد (مضاعفات 4)
const PX_FONT_ALLOWED = new Set([11, 12, 13, 15, 17]); // درجات الهبوط/النص الصغير الموثقة
const RULES = [
  { id: 'raw-hex', sev: 'error', re: /(?:className|class)=["'`][^"'`]*#[0-9a-fA-F]{3,8}/g, msg: 'لون خام داخل className — استخدم رموز الثيم (brand/muted/destructive...)' },
  { id: 'arbitrary-color', sev: 'error', re: /(?:text|bg|border|ring|fill|stroke)-\[#/g, msg: 'قيمة لون اعتباطية [#..] — استبدلها برمز @theme' },
  { id: 'px-font-off-scale', sev: 'warn', re: /text-\[(\d+)px\]/g, filter: (m) => !PX_FONT_ALLOWED.has(Number(m[1])), msg: `مقاس خط px خارج السلم الموثق (${[...PX_FONT_ALLOWED].join('/')}) — استخدم text-xs..3xl أو clamp()` },
  { id: 'spacing-off-grid', sev: 'warn', re: /\b(?:p|m|px|py|gap|space-x|space-y)-\[(\d+(?:\.\d+)?)px\]/g, filter: (m) => Number(m[1]) % 4 !== 0, msg: 'تباعد px ليس من مضاعفات 4 — بِع على شبكة 4px أو استخدم درجات tailwind' },
  { id: 'z-arbitrary', sev: 'warn', re: /z-\[\d+\]/g, msg: 'z-index اعتباطي — استخدم سلم z (0/10/20/50)' },
  { id: 'shadow-hex', sev: 'warn', re: /shadow-\[([^\]]+)\]/g, filter: (m) => !String(m[1]).includes('var(--'), msg: 'ظل مخصص خارج طبقات الثيم — الظلال المرجعية بمتغيرات الثيم مقبولة' },
  { id: 'radius-arbitrary', sev: 'warn', re: /rounded-\[\d/g, msg: 'نصف قطر اعتباطي — استخدم rounded-sm..2xl المشتقة من --radius' },
  { id: 'inline-color-style', sev: 'warn', re: /style=\{\{[^}]*(?:color|background|borderColor)\s*:\s*['"#]/g, msg: 'لون عبر style مباشر — يتهرب من الثيم الفاتح/الداكن' },
];

const out = [];
for (const file of files) {
  const src = readFileSync(file, 'utf8');
  const lines = src.split('\n');
  // طبقة المكوّنات الأولية (shadcn) ظلالها oklch من الثيم وأنصاف أقطارها موثقة — استثناء مقصود
  const isPrimitive = file.includes(`${'/'}components/ui/`);
  lines.forEach((line, i) => {
    for (const r of RULES) {
      if (isPrimitive && ['shadow-hex', 'radius-arbitrary', 'z-arbitrary', 'spacing-off-grid'].includes(r.id)) continue;
      r.re.lastIndex = 0;
      let m;
      while ((m = r.re.exec(line))) {
        if (r.filter && !r.filter(m)) continue;
        out.push({ rule: r.id, sev: r.sev, msg: r.msg, at: `${relative(ROOT, file)}:${i + 1}`, sample: line.trim().slice(0, 90) });
      }
    }
  });
  // قواعد عبر الأسطر: وسم img كاملًا (alt قد يكون في سطر آخر) وعناصر ناطقة بلا دلالة
  const rel = relative(ROOT, file);
  for (const m of src.matchAll(/<img\b[\s\S]*?>/g)) {
    if (!/\balt=/.test(m[0])) {
      const ln = src.slice(0, m.index).split('\n').length;
      out.push({ rule: 'img-no-alt', sev: 'error', msg: 'صورة بلا alt (WCAG 1.1.1)', at: `${rel}:${ln}`, sample: m[0].slice(0, 90) });
    }
  }
  for (const m of src.matchAll(/<(?:div|span)\b[^>]*\bonClick\b(?![^>]*\brole=)/g)) {
    const ln = src.slice(0, m.index).split('\n').length;
    out.push({ rule: 'div-onclick', sev: 'error', msg: 'عنصر غير دلالي ناطق — استخدم button/a أو أضف role+tabIndex', at: `${rel}:${ln}`, sample: m[0].slice(0, 90) });
  }
}

const byRule = {};
for (const v of out) (byRule[v.rule] ??= []).push(v);
console.log('╔══ DesignLint — مدقق نظام التصميم ══╗');
let errors = 0, warns = 0;
for (const [id, items] of Object.entries(byRule)) {
  const sev = items[0].sev;
  sev === 'error' ? (errors += items.length) : (warns += items.length);
  console.log(`\n[${sev === 'error' ? '✗' : '⚠'}] ${id} — ${items.length} موضع — ${items[0].msg}`);
  for (const it of items.slice(0, 5)) console.log(`    ${it.at}  ▸ ${it.sample}`);
  if (items.length > 5) console.log(`    … و${items.length - 5} أخرى`);
}
if (out.length === 0) console.log('\n✓ لا مخالفات — الكود ملتزم بنظام التصميم');
console.log(`\nالإجمالي: ${errors} خطأ، ${warns} تحذير، ${files.length} ملفًا فُحص`);
if (process.argv.includes('--strict') && errors > 0) process.exit(1);
