// ═══ نظام المظهر: مصدر الحقيقة الواحد (نقي — بلا React) ═══
// كل قرار متعلق بالوضع الفاتح/الداكن يمر من هنا فقط: المفتاح، القرار، التطبيق، متابعة النظام.
// هذا الملف بلا hooks ولا 'use client' عمدًا: يُستورد من layout (مكوّن سيرفر) ومن العميل معًا.
// الخطاف الواجهي useThemeMode في الملف الشقيق src/lib/use-theme.ts (الطبقة العميلية).
// لا شاشة تلمس documentElement أو localStorage مباشرة — هذا هو العقد (يفرضه tests/theme-system.test.ts).
//
// طبقات المظهر الأربع (التوثيق الكامل في docs/THEME.md):
//   0 — ما قبل الرسم: PRELOAD_THEME_SNIPPET يُحقن في <head> بلا انتظار React (لا وميض)
//   1 — مصدر الحقيقة: هذا الملف (النقي) + use-theme.ts (الخطاف)
//   2 — الواجهة: ThemeToggle المكون الموحد (فاتح/داكن/وفق النظام)
//   3 — الضمان: اختبارات ثابتة + أنماط طباعة + توثيق

export type ThemeMode = 'light' | 'dark' | 'system';
export type ResolvedMode = 'light' | 'dark';

/** مفتاح التخزين التاريخي نفسه — يحفظ تفضيلات المستخدمين الحاليين بلا كسر */
export const THEME_STORAGE_KEY = 'tahfiz-mode';

/** لون شريط متصفح الجوال لكل وضع — لو غيّرت خلفية الوضع في globals.css حدّث القيمتين هنا (والاختبار يذكر ذلك) */
export const CHROME_COLORS: Record<ResolvedMode, string> = {
  light: '#f5f4f0', // --background للنهار
  dark: '#121a16',  // تقريب hex لخلفية الليل oklch(0.155 0.012 165)
};

const DARK_QUERY = '(prefers-color-scheme: dark)';

/** تفضيل النظام الحالي (آمن على الخادم) */
export function systemPrefersDark(): boolean {
  return typeof window !== 'undefined' && window.matchMedia(DARK_QUERY).matches;
}

/** الوضع المحفوظ للمستخدم — system هو الافتراضي حين لا خيار محفوظ */
export function readStoredMode(): ThemeMode {
  if (typeof window === 'undefined') return 'system';
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light' || saved === 'system') return saved;
  } catch {
    /* التخزين قد يكون معطلاً (تصفح خاص صارم) — نرتجل إلى النظام */
  }
  return 'system';
}

/** تحويل الوضع المطلوب إلى الوضع المحسوم: system يُترجم من تفضيل النظام الحي */
export function resolveMode(mode: ThemeMode): ResolvedMode {
  if (mode !== 'system') return mode;
  return systemPrefersDark() ? 'dark' : 'light';
}

/** تطبيق الوضع المحسوم على المستند: صنف .dark + لون شريط المتصفح — مع انتقال تدريجي عند التبديل الحي */
let themeAnimTimer: ReturnType<typeof setTimeout> | undefined;
export function applyResolvedMode(resolved: ResolvedMode): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  // الانتقال التدريجي: شعرة theme-anim تُفعَّل عند تغيّر فعلي للوضع، والمؤقّت يُمدَّد عند
  // التبديل السريع المتتالي حتى لا يُقطع الانتقال في منتصفه بقفزة لونية
  const switching = root.classList.contains('dark') !== (resolved === 'dark');
  if (switching) {
    root.classList.add('theme-anim');
    clearTimeout(themeAnimTimer);
    themeAnimTimer = setTimeout(() => root.classList.remove('theme-anim'), 550);
  }
  root.classList.toggle('dark', resolved === 'dark');
  // الوسم الديناميكي بلا media هو ما تعرضه المتصفحات التي لا تفهم وسوم media المزدوجة
  const meta = document.querySelector('meta[name="theme-color"]:not([media])');
  if (meta) meta.setAttribute('content', CHROME_COLORS[resolved]);
}

/** متابعة تغيّر تفضيل النظام أثناء العمل — تعمل في وضع system فقط، وتعيد دالة إلغاء */
export function watchSystemChanges(onChange: (resolved: ResolvedMode) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const mql = window.matchMedia(DARK_QUERY);
  const listener = () => onChange(mql.matches ? 'dark' : 'light');
  mql.addEventListener('change', listener);
  return () => mql.removeEventListener('change', listener);
}

/**
 * الطبقة 0: سكربت ما قبل الرسم — نفس منطق القرار أعلاه بأصغر صورة، بلا اعتماديات.
 * يُحقن في <head> عبر layout.tsx فيمتتلئ أول رسم بالوضع الصحيح فورًا: لا وميض فاتح
 * لمستخدم الليل ولا وميض داكن لمستخدم النهار. التعديل هنا يصل تلقائيًا إلى layout.
 */
export const PRELOAD_THEME_SNIPPET =
  "(function(){try{" +
  "var m=localStorage.getItem('" + THEME_STORAGE_KEY + "');" +
  "if(m!=='light'&&m!=='dark')m=window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';" +
  "var d=document.documentElement;d.classList.toggle('dark',m==='dark');" +
  "var mt=document.querySelector('meta[name=\"theme-color\"]:not([media])');" +
  "if(mt)mt.setAttribute('content',m==='dark'?'" + CHROME_COLORS.dark + "':'" + CHROME_COLORS.light + "');" +
  "}catch(e){}})();";
