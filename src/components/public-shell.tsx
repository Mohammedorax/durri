import type { ReactNode } from 'react';
import { PublicLangSync } from '@/components/public-lang-sync';

export type PublicLang = 'ar' | 'en';

const SHELL: Record<PublicLang, {
  brand: string;
  home: string;
  help: string;
  signIn: string;
  navLabel: string;
  switchLabel: string;
  footNote: string;
  legalNav: string;
  privacy: string;
  terms: string;
  status: string;
  bigword: string;
}> = {
  ar: {
    brand: 'دُرِّي',
    home: 'الرئيسية',
    help: 'المساعدة',
    signIn: 'دخول المنصة',
    navLabel: 'روابط الصفحات العامة',
    switchLabel: 'English',
    footNote: '© 2026 دُرِّي — منصة إدارة مراكز تحفيظ القرآن الكريم',
    legalNav: 'روابط قانونية',
    privacy: 'سياسة الخصوصية',
    terms: 'شروط الاستخدام',
    status: 'حالة الخدمة',
    bigword: 'اقرأ',
  },
  en: {
    brand: 'Durri',
    home: 'Home',
    help: 'Help',
    signIn: 'Sign in',
    navLabel: 'Public pages navigation',
    switchLabel: 'العربية',
    footNote: '© 2026 Durri — Quran Memorization Center Management Platform',
    legalNav: 'Legal links',
    privacy: 'Privacy Policy',
    terms: 'Terms of Use',
    status: 'Service Status',
    bigword: 'Read',
  },
};

/** هيكل الصفحات العامة (الخصوصية، الشروط، المساعدة، حالة الخدمة) بروح بلاطة صفحة الهبوط — عربي/إنجليزي */
export function PublicPage({ lang, altHref, eyebrow, title, lead, children }: {
  lang: PublicLang;
  altHref: string;
  eyebrow: string;
  title: string;
  lead: string;
  children: ReactNode;
}) {
  const s = SHELL[lang];
  const base = lang === 'en' ? '/en' : '';
  const landing = lang === 'en' ? '/landing-en.html' : '/landing.html';
  return (
    <main lang={lang} dir={lang === 'en' ? 'ltr' : 'rtl'} className="min-h-dvh bg-background px-3 pb-10 pt-5 sm:px-5 sm:pt-7 lg:px-8">
      <PublicLangSync lang={lang} />
      <header className="mx-auto mb-5 flex max-w-4xl flex-wrap items-center justify-between gap-3">
        <a href={landing} className="flex items-center gap-2 text-sm font-bold text-foreground">
          <span aria-hidden className="auth-dot size-2.5 shrink-0 rounded-full" />
          {s.brand}
        </a>
        <nav aria-label={s.navLabel} className="flex flex-wrap items-center gap-1 text-xs font-semibold">
          <a href={landing} className="rounded-full px-3 py-2 text-muted-foreground hover:bg-muted hover:text-foreground">{s.home}</a>
          <a href={`${base}/help`} className="rounded-full px-3 py-2 text-muted-foreground hover:bg-muted hover:text-foreground">{s.help}</a>
          <a href={altHref} hrefLang={lang === 'ar' ? 'en' : 'ar'} lang={lang === 'ar' ? 'en' : 'ar'} className="rounded-full px-3 py-2 text-muted-foreground hover:bg-muted hover:text-foreground">
            {s.switchLabel}
          </a>
          <a href="/" className="rounded-full bg-foreground px-3.5 py-2 text-background hover:opacity-90">{s.signIn}</a>
        </nav>
      </header>

      <article className="auth-slab dark relative isolate mx-auto w-full max-w-4xl overflow-hidden border border-white/10">
        <div aria-hidden className="auth-glow pointer-events-none absolute inset-0" />
        <div aria-hidden className="auth-stars pointer-events-none absolute inset-0" />
        <span aria-hidden className="auth-bigword pointer-events-none absolute">{s.bigword}</span>
        <div className="relative z-10 px-6 py-9 sm:px-10 sm:py-12 lg:px-14 lg:py-14">
          <p className="auth-eyebrow flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-bold">
            <span aria-hidden className="text-[11px]">✦</span>
            {eyebrow}
          </p>
          <h1 className="auth-display mt-4 font-display font-bold [text-wrap:balance]">{title}</h1>
          <p className="auth-lead mt-4 max-w-[65ch]">{lead}</p>
          <div className="mt-8 space-y-4 text-sm leading-8 text-white/75 [&_a]:text-[color:var(--auth-accent)] [&_a]:underline [&_a]:underline-offset-4 [&_h2]:mt-8 [&_h2]:font-display [&_h2]:text-lg [&_h2]:font-bold [&_h2]:text-white [&_h3]:mt-4 [&_h3]:font-semibold [&_h3]:text-white/95 [&_li]:mb-1.5 [&_ol]:list-decimal [&_ol]:space-y-1.5 [&_ol]:ps-5 [&_p]:leading-8 [&_strong]:font-semibold [&_strong]:text-white/95 [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:ps-5">
            {children}
          </div>
        </div>
      </article>

      <footer className="mx-auto mt-6 flex max-w-4xl flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
        <span>{s.footNote}</span>
        <nav aria-label={s.legalNav} className="flex flex-wrap gap-x-4 gap-y-1">
          <a href={`${base}/privacy`} className="hover:text-foreground">{s.privacy}</a>
          <a href={`${base}/terms`} className="hover:text-foreground">{s.terms}</a>
          <a href={`${base}/status`} className="hover:text-foreground">{s.status}</a>
          <a href={`${base}/help`} className="hover:text-foreground">{s.help}</a>
        </nav>
      </footer>
    </main>
  );
}

/** آخر تحديث مشترك لكل الصفحات القانونية */
export function LastUpdated({ lang }: { lang: PublicLang }) {
  return (
    <p className="text-xs text-white/55">
      {lang === 'en' ? 'Last updated: 19 December 2026 · Version 2.0' : 'آخر تحديث: 19 ديسمبر 2026 · الإصدار 2.0'}
    </p>
  );
}
