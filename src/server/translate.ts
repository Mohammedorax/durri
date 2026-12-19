// ترجمة رسائل الخادم من العربية إلى الإنجليزية عند حدود الاستجابة — وحدة نقية بلا تبعيات Next
// تُستخدم من handle()/json() عبر lang.ts، وقابلة للاختبار مباشرة.
import { SERVER_EN, SERVER_EN_EXTRA, PRINT_EN } from './messages-en';

const DICT: Record<string, string> = { ...SERVER_EN, ...SERVER_EN_EXTRA, ...PRINT_EN };

interface Pattern {
  re: RegExp;
  en: string;
  count: number;
  weight: number;
}

let patterns: Pattern[] | null = null;

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildPatterns(): Pattern[] {
  const list: Pattern[] = [];
  for (const [key, en] of Object.entries(DICT)) {
    if (!/\{v\d+\}/.test(key)) continue;
    const parts = key.split(/(\{v\d+\})/);
    let source = '^';
    let count = 0;
    let staticLen = 0;
    for (const part of parts) {
      const m = part.match(/^\{v(\d+)\}$/);
      if (m) {
        source += '([\\s\\S]*?)';
        count = Math.max(count, Number(m[1]) + 1);
      } else if (part) {
        source += escapeRe(part);
        staticLen += part.length;
      }
    }
    source += '$';
    list.push({ re: new RegExp(source), en, count, weight: staticLen + count * 4 });
  }
  // الأنماط ذات النص الثابت الأطول تُجرَّب أولاً لتفادي التقاطعات الغامضة
  list.sort((a, b) => b.weight - a.weight);
  return list;
}

/** يترجم رسالة خادم عربية: مطابقة تامة أولاً ثم قوالب بـ{v0} — وإن لم تُطابق يعيد النص كما هو */
export function translateServerMessage(message: string, lang: 'ar' | 'en' = 'en'): string {
  if (lang !== 'en' || !message) return message;
  const exact = DICT[message];
  if (exact) return exact;
  if (!/[\u0600-\u06FF]/.test(message)) return message;
  if (!patterns) patterns = buildPatterns();
  for (const p of patterns) {
    const m = p.re.exec(message);
    if (!m) continue;
    let out = p.en;
    for (let i = 0; i < p.count; i++) out = out.split(`{v${i}}`).join(m[i + 1] ?? '');
    return out;
  }
  return message;
}
