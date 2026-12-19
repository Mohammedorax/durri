'use client';

// الخطاف الواجهي لنظام المظهر — الطبقة العميلية فوق مصدر الحقيقة النقي (lib/theme.ts).
// فصل عمدًا: layout.tsx مكوّن سيرفر يستورد theme.ts النقي فقط، ولا يجوز أن يلمس hooks.
import { useEffect, useState } from 'react';
import { applyResolvedMode, readStoredMode, resolveMode, THEME_STORAGE_KEY, watchSystemChanges, type ResolvedMode, type ThemeMode } from '@/lib/theme';

export type { ThemeMode, ResolvedMode } from '@/lib/theme';

/* eslint-disable react-hooks/set-state-in-effect --
   جوهر هذا الخطاف هو مزامنة متجر خارجي (تفضيل محفوظ + سكربت ما قبل الرسم + تفضيل النظام الحي)
   إلى حالة React: استدعاءات setState هنا تقرأ من الخارج ولا تنتج حلقة رندر.
   هذه هي الصيغة المرجعية لمزامنة المصادر الخارجية قبل قاعدة react-compiler الصارمة. */

/**
 * خطاف الوضع الموحد: حالة mode + resolved، يطبق فورًا، يتابع النظام في وضع system،
 * وينظف مستمعه عند التفكيك. الشاشات كلها تستخدمه بدل منطق محلي.
 */
export function useThemeMode() {
  // التهيئة الثابتة اتساقًا مع الخادم، ثم الاستيلاء من سكربت ما قبل الرسم عند التركيب
  const [mode, setMode] = useState<ThemeMode>('system');
  const [resolved, setResolved] = useState<ResolvedMode>('light');
  // بوابة الترطيب: المؤثر الثاني لا يلمس DOM ولا التخزين قبل أن يقرأ الأول الوضع المحفوظ —
  // يمنع الوميض المعاكس (system يحسم فوق المخزّن) والكتابة العابرة في localStorage
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const stored = readStoredMode();
    const r = resolveMode(stored);
    setMode(stored);
    setResolved(r);
    applyResolvedMode(r);
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    const r = resolveMode(mode);
    setResolved(r);
    applyResolvedMode(r);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, mode);
    } catch {
      /* بلا تخزين — الاختيار يعمل للجلسة الحالية فقط */
    }
    if (mode !== 'system') return;
    return watchSystemChanges((rr) => {
      setResolved(rr);
      applyResolvedMode(rr);
    });
  }, [mode, hydrated]);

  return { mode, resolved, setMode } as const;
}
