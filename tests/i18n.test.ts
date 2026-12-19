// اختبارات تغطية الترجمة: كل مفاتيح tr() الثابتة في الواجهة لها ترجمة إنجليزية،
// ورسائل الخادم الشائعة والقالبّية تُترجم عند حدود الاستجابة.
import { describe, test, expect } from 'bun:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { EN_MESSAGES } from '../src/lib/en-messages';
import { translateServerMessage } from '../src/server/translate';

const AR = /[\u0600-\u06FF]/;

function walk(dir: string, exts: RegExp): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p, exts));
    else if (exts.test(name)) out.push(p);
  }
  return out;
}

describe('تغطية القاموس الإنجليزي للواجهة', () => {
  test('كل استدعاء tr("نص عربي") في الواجهة موجود في EN_MESSAGES', () => {
    const files = [
      ...walk('src/components', /\.tsx?$/).filter((f) => !f.includes('public-content') && !f.includes('public-shell')),
      ...walk('src/lib', /\.tsx?$/).filter((f) => !f.includes('en-messages')),
      'src/app/page.tsx',
    ];
    const missing: string[] = [];
    let total = 0;
    for (const file of files) {
      const src = readFileSync(file, 'utf8');
      if (!src.includes('tr(')) continue;
      const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
      const visit = (node: ts.Node) => {
        if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'tr') {
          const arg = node.arguments[0];
          if (arg && (ts.isStringLiteral(arg) || ts.isNoSubstitutionTemplateLiteral(arg)) && AR.test(arg.text)) {
            total++;
            if (!(arg.text in EN_MESSAGES)) missing.push(arg.text);
          }
        }
        ts.forEachChild(node, visit);
      };
      visit(sf);
    }
    expect(total).toBeGreaterThan(800);
    expect(missing).toEqual([]);
  });

  test('القاموس بلا قيم فارغة وبنصوص إنجليزية غير عربية', () => {
    const entries = Object.entries(EN_MESSAGES);
    expect(entries.length).toBeGreaterThan(900);
    const bad = entries.filter(([k, v]) => !v.trim() || (AR.test(v) && !k.startsWith('Switch language')));
    expect(bad).toEqual([]);
  });

  test('المتغيرات {vN} في المفتاح تظهر في الترجمة بالقدر نفسه', () => {
    const mismatched: string[] = [];
    for (const [k, v] of Object.entries(EN_MESSAGES)) {
      const kv = (k.match(/\{v\d+\}/g) ?? []).sort().join(',');
      const vv = (v.match(/\{v\d+\}/g) ?? []).sort().join(',');
      if (kv !== vv) mismatched.push(k);
    }
    expect(mismatched).toEqual([]);
  });
});

describe('ترجمة رسائل الخادم', () => {
  test('رسالة ثابتة تُترجم حرفياً', () => {
    expect(translateServerMessage('المسجد غير موجود', 'en')).toBe('Mosque not found');
    expect(translateServerMessage('اسم المستخدم أو كلمة المرور غير صحيحة', 'en')).toBe('Incorrect username or password');
  });

  test('قالب بمتغيرات يُترجم ويستبدل القيم', () => {
    expect(translateServerMessage('لا يمكن إيقاف المستوى؛ 4 طالب مرتبطون به', 'en')).toBe('Cannot deactivate the level; 4 students are linked to it');
    expect(translateServerMessage('طلب غير صالح', 'ar')).toBe('طلب غير صالح');
  });

  test('النص الإنجليزي أو غير المعروف يمر كما هو', () => {
    expect(translateServerMessage('Already English', 'en')).toBe('Already English');
    expect(translateServerMessage('رسالة غير مسجلة تماماً', 'en')).toBe('رسالة غير مسجلة تماماً');
  });

  test('زمن الإعدادات/الصلاحيات مترجم في قاموس الخادم', () => {
    expect(translateServerMessage('عرض الطلاب', 'en')).toBe('View students');
  });
});
