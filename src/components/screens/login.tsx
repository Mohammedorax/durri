'use client';

// شاشة الدخول بنسق صفحة الهبوط نفسها: عمود قصة العلامة (خطّاطة، عنوان عملاق متوازن،
// فقرة قيادية، مزايا بإيقاع طولي) + شريحة الدخول الزجاجية — تجاوب كامل من الجوال
// إلى الشاشات العريضة عبر clamp وشبكة تنهار عند lg.
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PasswordField } from '@/components/shared';
import { api, ApiError } from '@/lib/api-client';
import { applyBrandTheme, applyFavicon } from '@/lib/store';
import { setOrgDefaultLang } from '@/lib/i18n';
import { ThemeToggle } from '@/components/theme-toggle';
import { BookOpen, CalendarCheck, HeartHandshake, Loader2, NotebookPen, ShieldCheck } from 'lucide-react';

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
    setError(null);
    setBusy(true);
    try {
      await api('/api/auth/login', { method: 'POST', body: { username, password } });
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'تعذر تسجيل الدخول، حاول مجدداً');
    } finally {
      setBusy(false);
    }
  };

  const org = brand.organizationName;

  return (
    // أرضية المخطوطة بمعالم ARIA صحيحة: main+h1 وحيد — قصة العلامة يمينًا والشريحة يسارًا
    <main className="relative min-h-dvh overflow-hidden bg-gradient-to-b from-brand-softer to-background pattern-soft">
      {/* أجواء الهبوط: توهجان هادئان + كلمة مائية بخط العناوين — كلها خارج مسار التفاعل */}
      <div aria-hidden className="pointer-events-none absolute -top-32 start-1/4 size-[34rem] rounded-full bg-brand/10 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute bottom-0 end-0 size-[28rem] rounded-full bg-brand/5 blur-3xl" />
      <span aria-hidden className="pointer-events-none absolute -bottom-8 start-6 hidden font-display font-bold leading-none text-foreground/[0.045] select-none md:block text-[clamp(10rem,22vw,20rem)]">نُور</span>

      <div className="absolute top-4 end-4 z-10">
        <ThemeToggle />
      </div>

      <div className="relative mx-auto grid min-h-dvh w-full max-w-6xl items-center gap-10 px-4 py-10 sm:px-6 sm:py-14 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,.85fr)] lg:gap-16 lg:px-10">
        {/* ═══ عمود قصة العلامة: إيقاع نصي طولي بخط الهبوط ═══ */}
        <div className="max-w-xl">
          <p className="flex items-center gap-2 text-xs font-bold tracking-wide text-brand">
            <span aria-hidden className="text-[11px]">✦</span>
            {brand.academicYear ? `العام الدراسي ${brand.academicYear} · ` : ''}دُرِّي — منصة إدارة مراكز تحفيظ القرآن الكريم
          </p>
          <h1 className="mt-4 font-display font-bold leading-[1.28] [text-wrap:balance] text-[clamp(28px,2.2vw+18px,52px)]">
            {org ? <>أهلًا بك في {org}</> : <>حلقات التحفيظ كاملة، من التسجيل إلى التقرير</>}
          </h1>
          <p className="mt-5 max-w-[52ch] text-[15px] leading-[1.9] font-light text-muted-foreground sm:text-[17px]">
            سجّل الطلاب والحلقات والمعلمين، تابِع التسميع والحضور يومًا بيوم، وشارِك التقدّم
            مع المشرفين وأولياء الأمور — منصة عربية واحدة بخطّ المخطوطة، للمجمعات ومساجد
            الأحياء على حدّ سواء.
          </p>

          {/* المزايا بإيقاع طولي: رقاقة أيقونة + سطران نصيان، تباعد متدرج يحاكي قائمة الهبوط */}
          <ul aria-label="أبرز مزايا المنصة" className="stagger mt-8 space-y-4 sm:mt-10">
            {FEATURES.map((f) => (
              <li key={f.label} className="flex items-start gap-3.5">
                <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl border border-brand/20 bg-gradient-to-bl from-brand-soft to-brand-softer text-brand">
                  <f.icon className="size-4" aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">{f.label}</span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{f.desc}</span>
                </span>
              </li>
            ))}
          </ul>

          <p className="mt-8 flex items-center gap-2 text-xs text-muted-foreground sm:mt-10">
            <ShieldCheck className="size-4 text-brand" aria-hidden />
            واجهة عربية أصيلة من اليمين إلى اليسار — بلا أي إعدادات لغوية
          </p>
          <a href="/landing.html" className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-brand underline underline-offset-4 hover:text-brand-strong">
            تعرّف على المنصة
            <span aria-hidden>←</span>
          </a>
        </div>

        {/* ═══ شريحة الدخول: زجاج الهوية بنفس نصف قطر بطاقات الهبوط ═══ */}
        <Card className="w-full max-w-md justify-self-center animate-pop glass-sheen lg:justify-self-start">
          <CardHeader className="text-center">
            {brand.logoUrl ? (
              <img src={brand.logoUrl} alt="شعار المجمع" className="mx-auto mb-3 size-14 rounded-2xl border bg-white object-contain p-1 shadow-sm rotate-3 hover:rotate-0 transition-transform duration-300" />
            ) : (
              <div className="mx-auto mb-3 flex size-14 items-center justify-center rounded-2xl bg-gradient-to-bl from-brand to-brand-strong shadow-md shadow-brand/20 rotate-3 hover:rotate-0 transition-transform duration-300">
                <BookOpen className="size-7 text-brand-contrast" aria-hidden />
              </div>
            )}
            <CardTitle className="font-display text-xl font-bold">تسجيل دخول الموظفين</CardTitle>
            <div className="khat mx-auto mt-1 w-28" aria-hidden />
            <CardDescription className="mt-2">
              {org ? `${org} — لوحة الإدارة والحلقات` : 'لوحة الإدارة والحلقات والمعلمين'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={submit} className="space-y-4" aria-label="نموذج تسجيل الدخول">
              <div className="space-y-1.5">
                <Label htmlFor="username">اسم المستخدم</Label>
                <Input id="username" value={username} onChange={(e) => setUsername(e.target.value)}
                  autoComplete="username" required dir="ltr" className="text-left" placeholder="username" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="password">كلمة المرور</Label>
                <PasswordField id="password" value={password} onChange={setPassword} required autoComplete="current-password" />
              </div>
              {error ? (
                <p role="alert" className="text-sm text-destructive bg-destructive/10 border border-destructive/30 rounded-md px-3 py-2">{error}</p>
              ) : null}
              <Button type="submit" className="w-full rounded-full bg-brand hover:bg-brand-strong" disabled={busy}>
                {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
                تسجيل الدخول
              </Button>
            </form>
            {/* حسابات المعاينة: تُخفى افتراضياً ولا تظهر إلا بعلم NEXT_PUBLIC_DEMO_MODE=1 صراحة */}
            {SHOW_DEMO ? (
            <div aria-label="حسابات المعاينة" className="mt-4 rounded-xl border border-dashed border-brand/30 bg-brand-softer/40 p-3">
              <p className="text-xs font-semibold text-brand-strong mb-2">حسابات المعاينة — انقر حساباً لتعبئة النموذج</p>
              <div className="grid gap-1.5">
                {DEMO_ACCOUNTS.map((a) => (
                  <button key={a.username} type="button"
                    onClick={() => { setUsername(a.username); setPassword(a.password); setError(null); }}
                    className="flex h-10 w-full items-center justify-between gap-2 rounded-md bg-background px-2.5 text-xs hover:bg-muted transition-colors">
                    <span className="font-semibold">{a.label}</span>
                    <span className="font-mono text-muted-foreground" dir="ltr">{a.username} / {a.password}</span>
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-foreground/80 mt-2">كلمات مؤقتة للتجربة فقط — غيّرها من شاشة المستخدمين قبل التشغيل الفعلي.</p>
            </div>
            ) : null}
            <div className="mt-4 text-center text-sm">
              <button type="button" className="inline-block py-2.5 text-brand underline underline-offset-4" onClick={onPortal}>
                هل أنت ولي أمر؟ ادخل من بوابة أولياء الأمور
              </button>
            </div>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
