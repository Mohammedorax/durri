// سياسات الإعدادات النقية — تفكيك القوائم وفرض الحدود، مشتركة بين الخادم ونماذج التحقق
/** قائمة مفاتيح معتمدة: تفكّ النص المفصول بفواصل، تزيل التكرار، وترشّح لما هو مسموح فقط */
export function mergeKeyList(raw: unknown, allowedKeys: readonly string[]): string[] {
  const allowed = new Set(allowedKeys);
  const items = Array.isArray(raw) ? raw : typeof raw === 'string' && raw ? raw.split(',') : [];
  return [...new Set(items.map(String))].filter((v) => allowed.has(v));
}

/** اختيارات التصدير: المفاتيح الصالحة المخزَّنة، وإن لم يبقَ شيء فالقائمة الافتراضية (التصدير لا يخرج بلا أعمدة) */
export function pickExportKeys(raw: unknown, allowedKeys: readonly string[], fallbackKeys: readonly string[]): string[] {
  const picked = mergeKeyList(raw, allowedKeys);
  return picked.length ? picked : [...fallbackKeys];
}

/** عدد صحيح ضمن حدّين مع قيمة افتراضية عند قيمة غير رقمية (قيم قديمة أو تالفة) */
export function clampIntSetting(raw: unknown, fallback: number, min: number, max: number): number {
  const n = Number(raw);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
}
