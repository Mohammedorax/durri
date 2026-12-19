'use client';

// شاشة الدخول بروح صفحة الهبوط: بلاطة داكنة غامرة، توهّج وزخرفة نجمية وكلمة خلفية،
// وقصة علامة (سطح المكتب) + بطاقة دخول زجاجية داكنة. التخطيط مضبوط ليتّسع كاملاً في الشاشة
// بلا تمرير رأسي: بطاقة مضغوطة تُعرض وحدها على الجوال واللوح، والعمودان جنباً إلى جنب على lg.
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
    // معالم ARIA: main وحيد + h1 واحد لبطاقة الدخول (يبقى ظاهراً في كل المقاسات)
    <main dir={uiDir()} className="relative flex min-h-dvh flex-col justify-center overflow-x-clip bg-background px-3 pb-2 pt-[68px] sm:px-5 sm:pb-3 lg:h-dvh lg:px-8 lg:pt-[70px]">
      {/* شريط علوي عائم بروح شريط صفحة الهبوط: العلامة/المجمع + روابط + مبدّل اللغة والمظهر */}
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

        <div className="relative z-10 grid w-full grid-cols-1 items-center gap-0 p-2 sm:p-4 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-x-12 lg:gap-y-0 lg:px-12 lg:py-5">
          {/* ═══ عمود قصة العلامة (الجزء الأول): العنوان والمقدمة — سطح المكتب فقط ═══ */}
          <div className="hidden min-w-0 lg:col-start-1 lg:row-start-1 lg:block lg:self-end lg:pb-4">
            <p className="auth-eyebrow flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-bold">
              <span aria-hidden className="text-[11px]">✦</span>
              {brand.academicYear ? tr("العام الدراسي {v0} · ", { v0: brand.academicYear }) : ''}{tr("منصة دُرِّي لإدارة مراكز تحفيظ القرآن الكريم")}</p>
            <h2 id="login-story-title" className="auth-display mt-3 font-display font-bold [text-wrap:balance]">
              {org ? <>{tr("أهلًا بك في")}{' '}{org}</> : <>{tr("نظّم حلقات التحفيظ كاملة،")}<br className="hidden sm:block" />{' '}{tr("من التسجيل إلى التقرير")}</>}
            </h2>
            <p className="auth-lead mt-3 max-w-[54ch]">{tr("سجّل الطلاب والحلقات والمعلمين، تابِع التسميع والحضور يومًا بيوم، وشارِك التقدّم مع المشرفين وأولياء الأمور — كل ذلك من منصة عربية واحدة تخدم المجمعات ومساجد الأحياء على حدّ سواء.")}</p>
          </div>

          {/* ═══ بطاقة الدخول الزجاجية الداكنة: تظهر وحدها على الجوال واللوح ═══ */}
          <Card className="auth-card animate-pop mx-auto w-full max-w-md justify-self-center gap-0 rounded-3xl py-0 text-white lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mx-0 lg:self-center">
            <CardHeader className="items-center gap-0 px-4 pb-0 pt-3 text-center sm:px-7 sm:pt-5">
              {brand.logoUrl ? (
                <img
                  src={brand.logoUrl}
                  alt={tr("شعار المجمع")}
                  className="size-10 rounded-xl border border-white/15 bg-white object-contain p-1 shadow-lg motion-safe:transition-transform motion-safe:duration-300 motion-safe:hover:-rotate-2 sm:size-11"
                />
              ) : (
                <span className="auth-mark flex size-10 items-center justify-center rounded-xl motion-safe:transition-transform motion-safe:duration-300 motion-safe:hover:rotate-2 sm:size-11">
                  <BookOpen className="size-5 sm:size-6" aria-hidden />
                </span>
              )}
              <h1 id="login-title" className="mt-1.5 font-display text-lg font-bold text-white sm:mt-2 sm:text-xl">{tr("تسجيل دخول الموظفين")}</h1>
              <div aria-hidden className="auth-khat mx-auto mt-1.5 hidden w-24 sm:block" />
              <p className="mt-1 hidden text-xs leading-snug text-white/70 sm:block sm:text-sm">
                {org ? tr("{v0} — لوحة الإدارة والحلقات", { v0: org }) : tr('لوحة الإدارة والحلقات والمعلمين')}
              </p>
            </CardHeader>
            <CardContent className="px-4 pb-2.5 pt-2.5 sm:px-7 sm:pb-4 sm:pt-3.5">
              <form onSubmit={submit} className="space-y-2 sm:space-y-2.5" aria-label={tr("نموذج تسجيل الدخول")}>
                <div className="space-y-1">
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
                <div className="space-y-1">
                  <Label htmlFor="password" className="text-white/80">{tr("كلمة المرور")}</Label>
                  <PasswordField id="password" value={password} onChange={setPassword} required autoComplete="current-password" />
                </div>
                {error ? (
                  <p role="alert" className="rounded-xl border border-destructive/40 bg-destructive/10 px-3.5 py-2 text-xs text-destructive sm:text-sm">{error}</p>
                ) : null}
                <Button type="submit" className="auth-submit w-full rounded-full" disabled={busy} aria-busy={busy}>
                  <span className="flex-1 text-center text-[15px] font-bold">{tr("تسجيل الدخول")}</span>
                  <span aria-hidden className="auth-submit-ico flex size-9 shrink-0 items-center justify-center rounded-full">
                    {busy ? <Loader2 className="size-4 animate-spin" /> : <ArrowLeft className="size-4" />}
                  </span>
                </Button>
              </form>

              {/* حسابات المعاينة: تُخفى افتراضياً ولا تظهر إلا بعلم NEXT_PUBLIC_DEMO_MODE=1 صراحة — شبكة 2×2 مضغوطة */}
              {SHOW_DEMO ? (
                <div
                  aria-label={tr("حسابات المعاينة")}
                  title={tr("مؤقتة للتجربة — غيّرها من شاشة المستخدمين قبل التشغيل الفعلي.")}
                  className="mt-2 border-t border-white/10 pt-2 sm:mt-2.5 sm:pt-2.5"
                >
                  <div className="mb-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[10px] leading-tight sm:mb-1.5 sm:text-[11px]">
                    <span className="auth-accent font-semibold">{tr("حسابات المعاينة — انقر حساباً لتعبئة النموذج")}</span>
                    <span className="text-white/65">{tr("كلمة المرور لكل الحسابات:")}{' '}<span dir="ltr" className="font-mono text-white/90">{DEMO_ACCOUNTS[0].password}</span></span>
                  </div>
                  <div className="grid grid-cols-2 gap-1 sm:gap-1.5">
                    {DEMO_ACCOUNTS.map((a) => (
                      <button
                        key={a.username}
                        type="button"
                        onClick={() => { setUsername(a.username); setPassword(a.password); setError(null); }}
                        className="flex min-h-10 w-full flex-col items-start justify-center gap-0 rounded-xl border border-white/10 bg-white/[0.04] px-2.5 py-1 text-start transition-colors hover:border-white/20 hover:bg-white/[0.09] focus-visible:bg-white/[0.09]"
                      >
                        <span className="text-[11px] font-semibold leading-tight text-white/90 sm:text-xs">{tr(a.label)}</span>
                        <span className="font-mono text-[10px] leading-tight text-white/65" dir="ltr">{a.username}</span>
                      </button>
                    ))}
                  </div>
                  <p className="sr-only">{tr("مؤقتة للتجربة — غيّرها من شاشة المستخدمين قبل التشغيل الفعلي.")}</p>
                </div>
              ) : null}

              <div className="mt-2 border-t border-white/10 pt-2 text-center sm:mt-2.5 sm:pt-2.5">
                <button
                  type="button"
                  onClick={onPortal}
                  className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-full px-3 py-2 text-xs font-semibold text-white/70 transition-colors hover:bg-white/[0.07] hover:text-white"
                >
                  <GraduationCap className="size-4 shrink-0" aria-hidden />{tr("هل أنت ولي أمر؟ ادخل من بوابة أولياء الأمور")}</button>
              </div>
              <p className="mt-1.5 text-center text-xs text-white/70 sm:mt-2">
                <a href="/privacy" className="underline underline-offset-4 hover:text-white">{tr("سياسة الخصوصية")}</a>
                <span aria-hidden> · </span>
                <a href="/terms" className="underline underline-offset-4 hover:text-white">{tr("شروط الاستخدام")}</a>
              </p>
            </CardContent>
          </Card>

          {/* ═══ عمود قصة العلامة (الجزء الثاني): المزايا والثقة ورابط التعريف — سطح المكتب فقط ═══ */}
          <div className="hidden min-w-0 lg:col-start-1 lg:row-start-2 lg:block lg:self-start lg:pt-4">
            {/* المزايا: بطاقات زجاجية داكنة كبطاقات أرقام الهبوط */}
            <ul aria-label={tr("أبرز مزايا المنصة")} className="stagger grid gap-2">
              {FEATURES.map((f) => (
                <li key={f.label} className="auth-feature flex items-start gap-3 rounded-2xl px-3.5 py-2.5">
                  <span className="auth-ico flex size-8 shrink-0 items-center justify-center rounded-lg">
                    <f.icon className="size-4" aria-hidden />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold leading-snug text-white/95">{tr(f.label)}</span>
                    <span className="mt-0.5 block text-xs leading-snug text-white/60">{tr(f.desc)}</span>
                  </span>
                </li>
              ))}
            </ul>

            <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-white/60">
              <ShieldCheck className="auth-accent mt-0.5 size-4 shrink-0" aria-hidden />{tr("واجهة عربية أصيلة من اليمين إلى اليسار — مع إنجليزية كاملة عند الحاجة")}</p>
            <a
              href="/landing.html"
              className="auth-btn-glass mt-3 inline-flex min-h-10 items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-white/85"
            >{tr("تعرّف على المنصة")}<ArrowLeft className="size-3.5" aria-hidden />
            </a>
          </div>
        </div>
      </section>
    </main>
  );
}
