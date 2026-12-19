'use client';

// زر تبديل اللغة للأسطح خارج ترويسة التطبيق (الدخول، بوابة ولي الأمر، الصفحات العامة)
import { Languages } from 'lucide-react';
import { useLang } from '@/lib/i18n';

const STYLES = {
  onDark: 'text-white/85 hover:bg-white/10 hover:text-white focus-visible:ring-white/60',
  ghost: 'text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring',
} as const;

export function LanguageToggle({ variant = 'onDark', className = '' }: { variant?: keyof typeof STYLES; className?: string }) {
  const { lang, setLang } = useLang();
  const label = lang === 'ar' ? 'التبديل إلى الإنجليزية' : 'Switch language to Arabic';
  return (
    <button
      type="button"
      onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}
      aria-label={label}
      title={label}
      className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full px-3 py-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 ${STYLES[variant]} ${className}`}
    >
      <Languages className="size-4 shrink-0" aria-hidden />
      <span>{lang === 'ar' ? 'English' : 'العربية'}</span>
    </button>
  );
}
