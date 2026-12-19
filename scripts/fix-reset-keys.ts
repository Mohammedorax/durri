// إصلاح خلل مزامنة نماذج الحوارات: مقارنة مفتاح التهيئة بالمعرف كاملاً بدل طوله
import { readFileSync, writeFileSync } from 'node:fs';

const dir = '/home/z/my-project/src/components/screens';
const files = ['activities.tsx', 'guardians.tsx', 'halaqat.tsx', 'levels.tsx', 'settings.tsx', 'students.tsx', 'teachers.tsx', 'users.tsx', 'org.tsx'];

const replacements: [RegExp, string][] = [
  // الأنماط القياسية (value?.id / student?.id / teacher?.id / user.id)
  [/if \(open && key !== \(value\?\.id \?\? 'new'\)\.length\)/g, "if (open && key !== (value?.id ?? 'new'))"],
  [/setKey\(\(value\?\.id \?\? 'new'\)\.length\);/g, "setKey(value?.id ?? 'new');"],
  [/if \(open && key !== \(student\?\.id \?\? 'new'\)\.length\)/g, "if (open && key !== (student?.id ?? 'new'))"],
  [/setKey\(\(student\?\.id \?\? 'new'\)\.length\);/g, "setKey(student?.id ?? 'new');"],
  [/if \(open && key !== \(teacher\?\.id \?\? 'new'\)\.length\)/g, "if (open && key !== (teacher?.id ?? 'new'))"],
  [/setKey\(\(teacher\?\.id \?\? 'new'\)\.length\);/g, "setKey(teacher?.id ?? 'new');"],
  [/if \(user && key !== user\.id\.length\)/g, 'if (user && key !== user.id)'],
  [/setKey\(user\.id\.length\);/g, 'setKey(user.id);'],
  [/if \(student && key !== student\.id\.length\)/g, 'if (student && key !== student.id)'],
  [/setKey\(student\.id\.length\);/g, 'setKey(student.id);'],
  // org.tsx: كائن المجمع/المسجد — مفتاح التهيئة بالمعرف بدل عدد المفاتيح
  [/if \(open && key !== Object\.keys\(value \?\? \{\}\)\.length\)/g, "if (open && key !== (value?.id ?? 'new'))"],
  [/setKey\(Object\.keys\(value \?\? \{\}\)\.length\);/g, "setKey(value?.id ?? 'new');"],
];

let total = 0;
for (const f of files) {
  const path = `${dir}/${f}`;
  let src = readFileSync(path, 'utf8');
  const before = src;
  for (const [re, to] of replacements) src = src.replace(re, to);
  if (src !== before) {
    const n = replacements.reduce((c, [re]) => c + (before.match(re)?.length ?? 0), 0);
    writeFileSync(path, src);
    console.log(`${f}: ${n} تعديلاً`);
    total += n;
  }
}
console.log('المجموع:', total);
