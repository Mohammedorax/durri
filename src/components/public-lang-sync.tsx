'use client';

// مزامنة لغة/اتجاه المستند في الصفحات العامة الإنجليزية (التخطيط الجذري عربي افتراضياً)
import { useEffect } from 'react';

export function PublicLangSync({ lang }: { lang: 'ar' | 'en' }) {
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'en' ? 'ltr' : 'rtl';
  }, [lang]);
  return null;
}
