// إبطال ذاكرة الاستعلامات المشترك: كل من يغيّر كياناً يُبطل كل المفاتيح المشتقة منه
import type { QueryClient } from '@tanstack/react-query';

/** المفتاح الأول يطابق الجذر نفسه أو ما يبدأ به مع شرطة (students تطابق students وstudents-options) */
function matches(first: unknown, roots: readonly string[]): boolean {
  const key = String(first ?? '');
  return roots.some((r) => key === r || key.startsWith(`${r}-`));
}

export function invalidate(qc: QueryClient, roots: readonly string[]) {
  qc.invalidateQueries({ predicate: (q) => matches(q.queryKey[0], roots) });
}

export const invalidateStudents = (qc: QueryClient) =>
  invalidate(qc, ['students', 'student', 'palette-students', 'halaqah-students']);

export const invalidateTeachers = (qc: QueryClient) =>
  invalidate(qc, ['teachers', 'compose-teachers', 'halaqat', 'dropdowns']);

/** بنية المؤسسة: مجمع/مسجد/حلقة/مستوى — كل القوائم المشتقة تعاد */
export const invalidateOrg = (qc: QueryClient) =>
  invalidate(qc, ['dropdowns', 'complexes', 'mosques', 'halaqat', 'levels', 'mosque-', 'complex-', 'settings', 'field-configs']);
