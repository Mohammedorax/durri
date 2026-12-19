#!/usr/bin/env node
/**
 * design-expert — فاحص اتساق نظام التصميم والهوية (الجزء البرمجي من مهارة الخبير البصري)
 * يقرأ الرموز المعرّفة من globals.css ويتحقق: كل لون tailwind مستخدم له رمز معرّف،
 * هرمية العناوين بكل شاشة (h1 واحد وبلا قفزات)، التوازي الفاتح/الداكن للأبيض/الأسود الخام،
 * واستخدام أصناف السطوح المعتمدة (glass/khat) بدل الالتفافات.
 * الاستخدام: node scripts/design-expert.mjs
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = process.cwd();
const css = readFileSync(join(ROOT, 'src/app/globals.css'), 'utf8');
const tokens = new Set([...css.matchAll(/--color-([a-z0-9-]+):/g)].map((m) => m[1]));

const screens = [];
(function walk(d) {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.tsx$/.test(f)) screens.push(p);
  }
})(join(ROOT, 'src/components/screens'));

const findings = [];
const push = (sev, kind, at, note) => findings.push({ sev, kind, at, note });

for (const file of screens) {
  const src = readFileSync(file, 'utf8');
  const rel = relative(ROOT, file);
  const names = [...src.matchAll(/\b(?:text|bg|border|ring|from|to|via|fill|stroke)-([a-z][a-z0-9-]*)/g)]
    .map((m) => m[1])
    .filter((n) => {
      // المقاسات النصية وأدوات اتجاه التدرج وأنماط الحدود ليست ألوانًا
      if (/^(?:xs|sm|base|lg|xl|[2-9]xl)$/.test(n)) return false;
      if (/^(?:t|b|l|r|tl|tr|bl|br)$/.test(n) || n.startsWith('gradient')) return false;
      if (/^(?:dashed|solid|dotted|double|collapse|separate|clip|wrap|balance|pretty|ellipsis|transform|uppercase|lowercase|capitalize|italic|hidden|visible|left|right|center|start|end|top|bottom|none|auto|align|overflow|whitespace|nowrap|truncate)$/.test(n)) return false;
      if (/^(?:white|black|transparent|current|inherit)$/.test(n)) return false;
      return true;
    });
  const unknown = [...new Set(names.filter((n) => !tokens.has(n)))];
  for (const u of unknown) push('error', 'unknown-token', `${rel}`, `الصنف اللوني «${u}» ليس رمزًا معرّفًا في globals.css`);

  // هرمية العناوين: h1 واحد لكل شاشة، وبلا قفز h2→h4
  const heads = [...src.matchAll(/<h([1-4])\b/g)].map((m) => Number(m[1]));
  const h1 = heads.filter((h) => h === 1).length;
  if (h1 > 1) push('error', 'h1-multiple', rel, `${h1} عناوين h1 — الشاشة تحتاج عنوانًا رئيسيًا واحدًا`);
  for (let i = 1; i < heads.length; i++) {
    if (heads[i] - heads[i - 1] > 1) { push('warn', 'hierarchy-skip', rel, `قفزة هرمية h${heads[i - 1]}→h${heads[i]}`); break; }
  }

  // توازن الفاتح/الداكن: أبيض/أسود خام بلا قرين dark: — يُستثنى فوق الحشوات المشبعة
  // (النص الأبيض على brand/danger/warn مقصود في الوضعين) ولوحات الشعار البيضاء
  for (const [idx, line] of src.split('\n').entries()) {
    const onFill = /bg-(?:brand|destructive|danger-strong|warn-strong|primary|secondary)\b|text-(?:brand|danger|warn)-contrast|object-contain/.test(line);
    if (!onFill && /\b(?:bg|text|border)-(?:white|black)\b/.test(line) && !/dark:/.test(line)) {
      push('warn', 'no-dark-pair', `${rel}:${idx + 1}`, 'أبيض/أسود خام بلا قرين dark: — سيكسر الوضع المعاكس');
    }
  }

  // الالتفاف على سطوح الهوية: بطاقات بألوان يدوية بدل glass/card
  if (/bg-white\/\d+/.test(src) && !/logoUrl/.test(src)) push('warn', 'surface-bypass', rel, 'bg-white/N كسطح مخصص — استخدم card/glass المعتمدة');
}

console.log('╔══ design-expert — اتساق الهوية والرموز ══╗');
console.log(`الرموز المعرّفة: ${tokens.size} لونًا — الشاشات: ${screens.length}`);
let e = 0, w = 0;
const byKind = {};
for (const f of findings) (byKind[f.kind] ??= []).push(f);
for (const [kind, items] of Object.entries(byKind)) {
  const sev = items[0].sev; sev === 'error' ? e += items.length : w += items.length;
  console.log(`\n[${sev === 'error' ? '✗' : '⚠'}] ${kind} ×${items.length}`);
  for (const it of items.slice(0, 6)) console.log(`    ${it.at} — ${it.note}`);
}
if (findings.length === 0) console.log('\n✓ الهوية متسقة: كل الألوان رموزًا، الهرمية سليمة، التوازن الفاتح/الداكن مكتمل');
console.log(`\nالإجمالي: ${e} خطأ، ${w} تحذير`);
