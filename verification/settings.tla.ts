// نموذج TLA-ts: طبقات الإعدادات والتحقق — الدمج/الفك والحدود (settings.ts + policies/settings.ts).
// يفحص: أولوية العام ← استثناء المجمع مع حذف الاستثناء المطابق للأعلى، رفض القيم غير المعتمدة،
// قوائم التصدير (لا تخرج بلا أعمدة وضمن المسموح)، وحدود الأعداد الصحيحة.
import { clampIntSetting, pickExportKeys } from '../src/server/policies/settings.ts';

const ALLOWED_KEYS: string[] = ['a', 'b'];
const DEFAULT_KEYS: string[] = ['a'];

let globalTheme: 'emerald' | 'gold' = 'emerald';
let overrideTheme: 'none' | 'emerald' | 'gold' = 'none';
let picked: string[] = ['a'];
let ttlDays: number = 90;

// حفظ استثناء مجمع: القيمة المطابقة للأعلى تُحذف (ترث العام)، وغير المعتمدة تُرفض بلا أثر
export const saveOverrideTheme = (value: 'emerald' | 'gold' | 'neon') => {
  if (value !== 'emerald' && value !== 'gold') return;
  overrideTheme = value === globalTheme ? 'none' : value;
};
// حفظ الإعداد العام: لا يمسّ استثناء المجمع المخزَّن (الأولوية للاستثناء)
export const saveGlobalTheme = (value: 'emerald' | 'gold') => {
  globalTheme = value;
};
export const resetOverrideTheme = () => {
  overrideTheme = 'none';
};

// حفظ اختيارات التصدير عبر دالة السياسة نفسها المستخدمة في exportColumnsFor
export const saveExport = (raw: '' | 'a' | 'b' | 'a,b' | 'b,a,a' | 'x' | 'a,x' | 'a,b,x') => {
  picked = pickExportKeys(raw, ALLOWED_KEYS, DEFAULT_KEYS);
};

// حفظ قيمة عددية (مثل tokenTtlDays) عبر دالة التقييد المستخدمة في portalLimits
export const saveTtl = (raw: -5 | 0 | 1 | 30 | 365 | 400 | 999) => {
  ttlDays = clampIntSetting(raw, 90, 1, 365);
};

// ── الثوابت ──
// الاستثناء المخزَّن إما غائب أو قيمة معتمدة (لا يُخزَّن 'neon')
export const overrideThemeValid = () =>
  overrideTheme === 'none' || overrideTheme === 'emerald' || overrideTheme === 'gold';
// القيمة الفعالة = الاستثناء إن وُجد وإلا العام
export const effectiveThemeIsAllowed = () =>
  overrideTheme !== 'none' ? (overrideTheme === 'emerald' || overrideTheme === 'gold') : (globalTheme === 'emerald' || globalTheme === 'gold');
// قائمة التصدير لا تخرج فارغة أبداً
export const exportNeverEmpty = () => picked.length >= 1;
// كل مفاتيح التصدير المختارة ضمن المسموح فقط
export const exportOnlyAllowed = () =>
  picked.length === 1 ? picked[0] === 'a' || picked[0] === 'b' : (picked[0] === 'a' || picked[0] === 'b') && (picked[1] === 'a' || picked[1] === 'b');
// حدّ الصلاحية يبقى داخل [1, 365]
export const ttlInBounds = () => ttlDays >= 1 && ttlDays <= 365;
