'use client';

// شاشة الدخول بروح صفحة الهبوط: بلاطة داكنة غامرة بحواف 2.5rem، توهّج ذهبي/زمردي وزخرفة
// نجمية وكلمة خلفية، وعمود قصة العلامة (بطاقات زجاجية داكنة) + بطاقة دخول زجاجية داكنة،
// مع الحفاظ على هوية المجمع (الشعار والاسم والعام الدراسي) ووضع المعاينة وكل الوظائف.
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PasswordField } from '@/components/shared';
import { api, ApiError } from '@/lib/api-client';
import { applyBrandTheme, applyFavicon } from '@/lib/store';
import { setOrgDefaultLang, tr, uiDir } from '@/lib/i18n';
import { ThemeToggle } from '@/components/theme-toggle';
import { LanguageToggle } from '@/components/language-toggle';
import { ArrowLeft, BookOpen, CalendarCheck, GraduationCap, HeartHandshake, Loader2, NotebookPen, ShieldCheck } from 'lucide-react';

const FEATURES = [
  { icon: NotebookPen, label: 'جلسات تسميع وتصحيح', desc: 'توثيق التسميع والعلامات لحظة بلحظة' },
  { icon: CalendarCheck, label: 'حضور وتقارير فورية', desc: 'لوحة متابعة يومية تعرض ما يجري الآن' },
  { icon: HeartHandshake, label: 'متابعة أولياء الأمور', desc: 'بوابة آمنة برمز شخصي لكل أسرة' },
] as const;

/** حسابات المعاينة (أدوار تشغيلية بلا ADMIN عام): تظهر فقط عند NEXT_PUBLIC_DEMO_MODE=1 وتطابق seed-demo */
const SHOW_DEMO = process.env.NEXT_PUBLIC_DEMO_MODE === '1';
const DEMO_ACCOUNTS = [
  { username: 'demo_manager', password: 'Demo#12345', label: 'مدير مجمع المعاينة' },
  { username: 'demo_supervisor', password: 'Demo#12345', label: 'مشرف مسجد المعاينة' },
  { username: 'demo_teacher', password: 'Demo#12345', label: 'معلم حلقة المعاينة' },
  { username: 'demo_student', password: 'Demo#12345', label: 'طالب المعاينة' },
] as const;

export function LoginScreen({ onDone, onPortal }: { onDone: () => void; onPortal: () => void }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [brand, setBrand] = useState<{ logoUrl?: string; organizationName?: string; academicYear?: string }>({});

  // عند الدخول للصفحة: ابدأ من أعلىها دائماً (استعادة تمرير المتصفح قد تهبط بالمستخدم للأسفل)
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  // سمة الهوية الموحدة تطبق على شاشة الدخول قبل المصادقة، مع الشعار واسم المنظمة والأيقونة
  useEffect(() => {
    fetch('/api/identity')
      .then((r) => r.json())
      .then((d: { theme?: string; logoUrl?: string; organizationName?: string; academicYear?: string; language?: string }) => {
        applyBrandTheme(d.theme);
        applyFavicon(d.logoUrl);
        // لغة المنظمة الافتراضية لمن لم يختر لغة، والعام الدراسي يظهر مع سطر المنصة
        setOrgDefaultLang(d.language);
        setBrand({ logoUrl: d.logoUrl || undefined, organizationName: d.organizationName || undefined, academicYear: d.academicYear || undefined });
      })
      .catch(() => {});
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      await api('/api/auth/login', { method: 'POST', body: { username, password } });
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : tr('تعذر تسجيل الدخول، حاول مجدداً'));
    } finally {
      setBusy(false);
    }
  };

  const org = brand.organizationName;

  return (
    // معالم ARIA: main+h1 وحيد — قصة العلامة يمينًا وبطاقة الدخول يسارًا
    <main dir={uiDir()} className="relative min-h-dvh overflow-x-clip bg-background px-3 pb-8 pt-20 sm:px-5 sm:pb-10 sm:pt-24 lg:px-8">
      {/* شريط علوي عائم بروح شريط صفحة الهبوط: العلامة/المجمع + روابط + مبدّل المظهر */}
      <header className="pointer-events-none fixed inset-x-0 top-3 z-50 flex justify-center px-3">
        <nav aria-label={tr("التنقل")} className="auth-nav dark pointer-events-auto flex max-w-full items-center gap-1 rounded-full p-1.5 text-white/85">
          <a href="/landing.html" className="flex min-w-0 items-center gap-2 rounded-full px-2.5 py-1.5 text-sm font-bold text-white" aria-label={org ? tr("دُرِّي — {v0}", { v0: org }) : tr('دُرِّي — الرئيسية')}>
            {brand.logoUrl ? (
              <img src={brand.logoUrl} alt="" className="size-6 shrink-0 rounded-md border border-white/15 bg-white object-contain p-0.5" />
            ) : (
              <span aria-hidden className="auth-dot size-2.5 shrink-0 rounded-full" />
            )}
            <span className="max-w-[44vw] truncate sm:max-w-56">{org || tr('دُرِّي')}</span>
          </a>
          <span aria-hidden className="hidden h-5 w-px bg-white/10 sm:block" />
          <a href="/landing.html" className="hidden shrink-0 rounded-full px-3 py-2 text-xs font-medium text-white/80 transition-colors hover:bg-white/10 hover:text-white sm:inline-flex">{tr("عن المنصة")}</a>
          <button
            type="button"
            onClick={onPortal}
            className="hidden shrink-0 rounded-full px-3 py-2 text-xs font-medium text-white/80 transition-colors hover:bg-white/10 hover:text-white sm:inline-flex"
          >{tr("بوابة ولي الأمر")}</button>
          <LanguageToggle />
          <ThemeToggle />
        </nav>
      </header>

      {/* البلاطة الداكنة الغامرة */}
      <section
        aria-labelledby="login-title"
        className="auth-slab dark relative isolate mx-auto w-full max-w-6xl overflow-hidden border border-white/10"
      >
        <div aria-hidden className="auth-glow pointer-events-none absolute inset-0" />
        <div aria-hidden className="auth-stars pointer-events-none absolute inset-0" />
        <span aria-hidden className="auth-bigword pointer-events-none absolute">{tr("اقرأ")}</span>

        <div className="relative z-10 grid items-center gap-8 px-5 pb-8 pt-10 sm:px-8 sm:pb-10 sm:pt-12 md:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] md:gap-x-8 md:gap-y-0 md:px-8 md:py-10 lg:gap-x-14 lg:px-14 lg:py-10">
          {/* ═══ عمود قصة العلامة (الجزء الأول): العنوان والمقدمة ═══ */}
          <div className="min-w-0 md:col-start-1 md:row-start-1 md:self-end">
            <p className="auth-eyebrow flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-bold">
              <span aria-hidden className="text-[11px]">✦</span>
              {brand.academicYear ? tr("العام الدراسي {v0} · ", { v0: brand.academicYear }) : ''}{tr("منصة دُرِّي لإدارة مراكز تحفيظ القرآن الكريم")}</p>
            <h1 id="login-title" className="auth-display mt-4 font-display font-bold [text-wrap:balance]">
              {org ? <>{tr("أهلًا بك في")}{' '}{org}</> : <>{tr("نظّم حلقات التحفيظ كاملة،")}<br className="hidden sm:block" />{' '}{tr("من التسجيل إلى التقرير")}</>}
            </h1>
            <p className="auth-lead mt-5 max-w-[54ch]">{tr("سجّل الطلاب والحلقات والمعلمين، تابِع التسميع والحضور يومًا بيوم، وشارِك التقدّم مع المشرفين وأولياء الأمور — كل ذلك من منصة عربية واحدة تخدم المجمعات ومساجد الأحياء على حدّ سواء.")}</p>
          </div>

          {/* ═══ بطاقة الدخول الزجاجية الداكنة (تسبق المزايا على الجوال) ═══ */}
          <Card className="auth-card animate-pop mx-auto w-full max-w-md justify-self-center gap-0 rounded-3xl py-0 text-white md:col-start-2 md:row-span-2 md:row-start-1 md:mx-0 md:self-center">
            <CardHeader className="items-center gap-0 px-5 pb-0 pt-6 text-center sm:px-7 sm:pt-7">
              {brand.logoUrl ? (
                <img
                  src={brand.logoUrl}
                  alt={tr("شعار المجمع")}
                  className="size-14 rounded-2xl border border-white/15 bg-white object-contain p-1 shadow-lg motion-safe:transition-transform motion-safe:duration-300 motion-safe:hover:-rotate-2"
                />
              ) : (
                <span className="auth-mark flex size-14 items-center justify-center rounded-2xl motion-safe:transition-transform motion-safe:duration-300 motion-safe:hover:-rotate-2">
                  <BookOpen className="size-7" aria-hidden />
                </span>
              )}
              <h2 className="mt-4 font-display text-xl font-bold text-white sm:text-2xl">{tr("تسجيل دخول الموظفين")}</h2>
              <div aria-hidden className="auth-khat mx-auto mt-2 w-28" />
              <p className="mt-2 text-sm leading-relaxed text-white/70">
                {org ? tr("{v0} — لوحة الإدارة والحلقات", { v0: org }) : tr('لوحة الإدارة والحلقات والمعلمين')}
              </p>
            </CardHeader>
            <CardContent className="px-5 pb-5 pt-4 sm:px-7 sm:pb-6 sm:pt-5">
              <form onSubmit={submit} className="space-y-3.5" aria-label={tr("نموذج تسجيل الدخول")}>
                <div className="space-y-1.5">
                  <Label htmlFor="username" className="text-white/80">{tr("اسم المستخدم")}</Label>
                  <Input
                    id="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    autoComplete="username"
                    required
                    dir="ltr"
                    className="text-left"
                    placeholder="username"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="password" className="text-white/80">{tr("كلمة المرور")}</Label>
                  <PasswordField id="password" value={password} onChange={setPassword} required autoComplete="current-password" />
                </div>
                {error ? (
                  <p role="alert" className="rounded-xl border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive">{error}</p>
                ) : null}
                <Button type="submit" className="auth-submit w-full rounded-full" disabled={busy} aria-busy={busy}>
                  <span className="flex-1 text-center text-[15px] font-bold">{tr("تسجيل الدخول")}</span>
                  <span aria-hidden className="auth-submit-ico flex size-10 shrink-0 items-center justify-center rounded-full">
                    {busy ? <Loader2 className="size-4 animate-spin" /> : <ArrowLeft className="size-4" />}
                  </span>
                </Button>
              </form>

              {/* حسابات المعاينة: تُخفى افتراضياً ولا تظهر إلا بعلم NEXT_PUBLIC_DEMO_MODE=1 صراحة */}
              {SHOW_DEMO ? (
                <div aria-label={tr("حسابات المعاينة")} className="mt-3.5 border-t border-white/10 pt-3.5">
                  <p className="auth-accent mb-2 text-xs font-semibold">{tr("حسابات المعاينة — انقر حساباً لتعبئة النموذج")}</p>
                  <div className="grid gap-1.5 lg:grid-cols-2">
                    {DEMO_ACCOUNTS.map((a) => (
                      <button
                        key={a.username}
                        type="button"
                        onClick={() => { setUsername(a.username); setPassword(a.password); setError(null); }}
                        className="flex min-h-10 w-full flex-wrap items-center justify-between gap-x-2 gap-y-0.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-start text-xs transition-colors hover:border-white/20 hover:bg-white/[0.09] focus-visible:bg-white/[0.09]"
                      >
                        <span className="font-semibold text-white/90">{tr(a.label)}</span>
                        <span className="font-mono text-xs text-white/70" dir="ltr">{a.username}</span>
                      </button>
                    ))}
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-white/65">{tr("كلمة المرور لكل الحسابات:")}{' '}<span dir="ltr" className="font-mono text-white/85">{DEMO_ACCOUNTS[0].password}</span>
                  </p>
                  <p className="text-xs leading-relaxed text-white/60">{tr("مؤقتة للتجربة — غيّرها من شاشة المستخدمين قبل التشغيل الفعلي.")}</p>
                </div>
              ) : null}

              <div className="mt-3.5 border-t border-white/10 pt-3.5 text-center">
                <button
                  type="button"
                  onClick={onPortal}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full px-3 py-2.5 text-xs font-semibold text-white/70 transition-colors hover:bg-white/[0.07] hover:text-white"
                >
                  <GraduationCap className="size-4 shrink-0" aria-hidden />{tr("هل أنت ولي أمر؟ ادخل من بوابة أولياء الأمور")}</button>
              </div>
              <p className="mt-3 text-center text-xs text-white/70">
                <a href="/privacy" className="underline underline-offset-4 hover:text-white">{tr("سياسة الخصوصية")}</a>
                <span aria-hidden> · </span>
                <a href="/terms" className="underline underline-offset-4 hover:text-white">{tr("شروط الاستخدام")}</a>
              </p>
            </CardContent>
          </Card>

          {/* ═══ عمود قصة العلامة (الجزء الثاني): المزايا والثقة ورابط التعريف ═══ */}
          <div className="min-w-0 md:col-start-1 md:row-start-2 md:self-start md:pt-6">
            {/* المزايا: بطاقات زجاجية داكنة كبطاقات أرقام الهبوط */}
            <ul aria-label={tr("أبرز مزايا المنصة")} className="stagger grid gap-2.5 lg:gap-3">
              {FEATURES.map((f) => (
                <li key={f.label} className="auth-feature flex items-start gap-3 rounded-2xl p-3.5">
                  <span className="auth-ico flex size-9 shrink-0 items-center justify-center rounded-xl">
                    <f.icon className="size-4" aria-hidden />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold leading-snug text-white/95">{tr(f.label)}</span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-white/60">{tr(f.desc)}</span>
                  </span>
                </li>
              ))}
            </ul>

            <p className="mt-6 flex items-start gap-2 text-xs leading-relaxed text-white/60">
              <ShieldCheck className="auth-accent mt-0.5 size-4 shrink-0" aria-hidden />{tr("واجهة عربية أصيلة من اليمين إلى اليسار — مع إنجليزية كاملة عند الحاجة")}</p>
            <a
              href="/landing.html"
              className="auth-btn-glass mt-4 inline-flex min-h-10 items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-white/85"
            >{tr("تعرّف على المنصة")}<ArrowLeft className="size-3.5" aria-hidden />
            </a>
          </div>
        </div>
      </section>
    </main>
  );
}
