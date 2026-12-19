// حالة اللغة الحية: وحدة نقية (بلا React) تشترك فيها i18n مع دوال العرض في format.ts
// القيمة تُضبط أثناء رندر LangProvider؛ الخادم يبقى على «ar» دائماً (لا حالة عالمية بين الطلبات)
export type Lang = 'ar' | 'en';

let activeLang: Lang = 'ar';

export function setActiveLang(lang: Lang): void {
  activeLang = lang;
}

export function getLang(): Lang {
  return activeLang;
}
