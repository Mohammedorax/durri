// ترجمة صفحات الطباعة الخادمية حسب ?lang=en (افتراضياً العربية)
import { translateServerMessage } from './translate';

export type PrintLang = 'ar' | 'en';

export function printLang(v: string | string[] | undefined): PrintLang {
  return v === 'en' ? 'en' : 'ar';
}

/** نص صفحة طباعة مع متغيرات {v0} */
export function pt(lang: PrintLang, ar: string, vars?: Record<string, string | number>): string {
  let s = lang === 'en' ? translateServerMessage(ar, 'en') : ar;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  return s;
}

/** تسمية من خريطة تسميات عربية (مثل GRADE_LABELS) مع ترجمتها عند الإنجليزية */
export function pickLabel(lang: PrintLang, map: Record<string, string>, key: string | null | undefined): string {
  if (!key) return '—';
  const v = map[key] ?? key;
  return lang === 'en' ? translateServerMessage(v, 'en') : v;
}
