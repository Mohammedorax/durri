// سياسات رموز بوابة ولي الأمر — دوال نقية بلا اعتماديات، تُستورد في الخادم ونماذج التحقق
export const MAX_TOKEN_DAYS = 365;

/** مدة صلاحية الرمز: اختيار المستخدم وإلا الافتراضي من الإعدادات، بحد أدنى يوم وأقصى 365 يوماً */
export function clampTokenTtlDays(requested: number | null | undefined, defaultDays: number): number {
  const days = requested ?? defaultDays;
  return Math.min(Math.max(days, 1), MAX_TOKEN_DAYS);
}
