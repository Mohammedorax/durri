'use client';
import { tr, uiDir } from '@/lib/i18n';

// بوابة ولي الأمر: دخول بالرمز + عرض المعلومات المصرح بها فقط
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { api, ApiError } from '@/lib/api-client';
import { applyBrandTheme, applyFavicon } from '@/lib/store';
import { ATTENDANCE_LABELS, GRADE_LABELS, SESSION_TYPE_LABELS, PLAN_STATUS_LABELS, EXAM_KIND_LABELS, CERTIFICATE_KIND_LABELS, dateAr, surahName } from '@/lib/format';
import { StatCard, StatusBadge } from '@/components/shared';
import { ThemeToggle } from '@/components/theme-toggle';
import { LanguageToggle } from '@/components/language-toggle';
import { ArrowLeft, BookOpen, LogOut, Loader2, ShieldCheck } from 'lucide-react';

interface Overview {
  student: { name: string; studentCode: string; mosqueName: string; halaqahName: string | null; teacherName: string | null; levelName: string | null };
  recentSessions: { date: string; type: string; surahNumber: number | null; fromAyah: number | null; toAyah: number | null; ayahCount: number | null; grade: string | null; teacherName: string | null }[];
  attendance: { date: string; status: string; halaqahName: string }[];
  attendanceTotals: { status: string; count: number }[];
  plans: { id: string; kind: string; surahNumber: number; fromAyah: number | null; toAyah: number | null; targetDate: string | null; status: string }[];
  notices: { id: string; title: string; body: string; createdAt: string }[];
  exams: { id: string; kind: string; date: string; fromSurah: number | null; toSurah: number | null; juzCount: number | null; score: number | null; notes: string | null }[];
  certificates: { id: string; serial: string; kind: string; title: string | null; juzCount: number | null; grade: string | null; issuedAt: string }[];
}

export function PortalApp() {
  const [stage, setStage] = useState<'login' | 'inside'>('login');
  const [token, setToken] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [data, setData] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(false);

  const login = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api('/api/portal', { method: 'POST', body: { token } });
      await load();
      setStage('inside');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : tr('تعذر الدخول بالرمز'));
    } finally {
      setBusy(false);
    }
  };

  const load = async () => {
    setLoading(true);
    try {
      setData(await api<Overview>('/api/portal?action=overview'));
    } catch {
      setStage('login');
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    await api('/api/portal?action=logout', { method: 'POST' }).catch(() => {});
    setStage('login');
    setData(null);
    setToken('');
  };

  // التنقل بين شاشات البوابة يبدأ من أعلى الصفحة دائماً
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  }, [stage]);

  // محاولة استعادة الجلسة عند أول تحميل — في تأثير لا في مُهيّئ الحالة (الأثر الجانبي في المُهيّئ يتكرر ويُشوّه SSR)
  const restored = useRef(false);
  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    api<Overview>('/api/portal?action=overview')
      .then((d) => { setData(d); setStage('inside'); })
      .catch(() => {});
  }, []);

  // سمة الهوية الموحدة والشعار ينطبقان على البوابة أيضاً — قبل الدخول حتى
  const [brand, setBrand] = useState<{ logoUrl?: string; organizationName?: string; academicYear?: string; welcomeText?: string }>({});
  useEffect(() => {
    fetch('/api/identity')
      .then((r) => r.json())
      .then((d: { theme?: string; logoUrl?: string; organizationName?: string; academicYear?: string; welcomeText?: string }) => {
        applyBrandTheme(d.theme);
        applyFavicon(d.logoUrl);
        setBrand({
          logoUrl: d.logoUrl || undefined, organizationName: d.organizationName || undefined,
          academicYear: d.academicYear || undefined, welcomeText: d.welcomeText || undefined,
        });
      })
      .catch(() => {});
  }, []);

  if (stage === 'login') {
    return (
      // بوابة أولياء الأمور بروح صفحة الهبوط: البلاطة الداكنة نفسها وبطاقة زجاجية داكنة،
      // مضبوطة لتتّسع في الشاشة بلا تمرير: البطاقة وحدها على الجوال/اللوح والعمودان على lg
      <main dir={uiDir()} className="relative flex min-h-dvh flex-col justify-center overflow-x-clip bg-background px-3 py-2.5 sm:px-5 sm:py-4 lg:px-8">
        <section
          aria-labelledby="portal-title"
          className="auth-slab dark relative isolate mx-auto flex w-full max-w-5xl items-center overflow-hidden border border-white/10 lg:min-h-[calc(100dvh-2rem)]"
        >
          <div aria-hidden className="auth-glow pointer-events-none absolute inset-0" />
          <div aria-hidden className="auth-stars pointer-events-none absolute inset-0" />
          <span aria-hidden className="auth-bigword pointer-events-none absolute">{tr("اقرأ")}</span>
          <div className="absolute end-3 top-3 z-20 sm:end-5 sm:top-5"><LanguageToggle /></div>

          <div className="relative z-10 grid w-full grid-cols-1 items-center gap-0 px-2.5 pb-2.5 pt-14 sm:px-4 sm:pb-4 sm:pt-16 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-12 lg:px-12 lg:py-8">
            {/* عمود التعريف بالبوابة — سطح المكتب فقط */}
            <div className="hidden min-w-0 lg:block">
              <p className="auth-eyebrow flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-bold">
                <span aria-hidden className="text-[11px]">✦</span>
                {brand.academicYear ? tr("العام الدراسي {v0} · ", { v0: brand.academicYear }) : ''}{tr("بوابة أولياء الأمور")}</p>
              <h2 id="portal-story-title" className="auth-display mt-3 font-display font-bold [text-wrap:balance]">{tr("تابِع تقدّم ابنك في الحلقة، من هاتفك")}</h2>
              <p className="auth-lead mt-3 max-w-[52ch]">{tr("أدخل رمز الدخول الخاص الذي سلّمته لك الإدارة لعرض الحضور وجلسات التسميع والخطط الدراسية — بخصوصية تامة، ولا يظهر الرمز مرة أخرى بعد إصداره.")}</p>
              <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-white/60">
                <ShieldCheck className="auth-accent mt-0.5 size-4 shrink-0" aria-hidden />{tr("الرمز شخصي ومرتبط بالطالب وحده — احتفظ به ولا تشاركه.")}</p>
              <a href="#/" className="auth-btn-glass mt-3 inline-flex min-h-10 items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-white/85">{tr("دخول الموظفين")}<ArrowLeft className="size-3.5" aria-hidden />
              </a>
            </div>

            {/* بطاقة إدخال الرمز: h1 الصفحة يبقى ظاهراً في كل المقاسات */}
            <Card className="auth-card animate-pop mx-auto w-full max-w-md justify-self-center gap-0 rounded-3xl py-0 text-white lg:mx-0">
              <CardHeader className="items-center gap-0 px-4 pb-0 pt-4 text-center sm:px-7 sm:pt-5">
                {brand.logoUrl ? (
                  <img
                    src={brand.logoUrl}
                    alt={tr("شعار المجمع")}
                    className="size-11 rounded-xl border border-white/15 bg-white object-contain p-1 shadow-lg motion-safe:transition-transform motion-safe:duration-300 motion-safe:hover:-rotate-2 sm:size-12"
                  />
                ) : (
                  <span className="auth-mark flex size-11 items-center justify-center rounded-xl motion-safe:transition-transform motion-safe:duration-300 motion-safe:hover:-rotate-2 sm:size-12">
                    <BookOpen className="size-5 sm:size-6" aria-hidden />
                  </span>
                )}
                <h1 id="portal-title" className="mt-2 font-display text-lg font-bold text-white sm:text-xl">{tr("بوابة أولياء الأمور")}</h1>
                <div aria-hidden className="auth-khat mx-auto mt-1.5 w-24" />
                <p className="mt-1 text-xs leading-relaxed text-white/70 sm:text-sm">
                  {brand.organizationName ? `${brand.organizationName} — ` : ''}{brand.academicYear ? tr("العام {v0} — ", { v0: brand.academicYear }) : ''}
                  {brand.welcomeText || tr('ادخل برمز الدخول الذي سلمته لك الإدارة')}
                </p>
              </CardHeader>
              <CardContent className="px-4 pb-3 pt-3 sm:px-7 sm:pb-4 sm:pt-4">
                <form onSubmit={login} className="space-y-2.5" aria-label={tr("دخول بوابة ولي الأمر")}>
                  <div className="space-y-1">
                    <Label htmlFor="token" className="text-white/80">{tr("رمز الدخول")}</Label>
                    <Input id="token" value={token} onChange={(e) => setToken(e.target.value)} required
                      dir="ltr" className="text-center font-mono tracking-wider text-[13px] placeholder:text-xs sm:text-sm" placeholder="XXXX-XXXXXX-XXXXXX-XXXXXX-XXXX" />
                  </div>
                  {error ? (
                    <p role="alert" className="rounded-xl border border-destructive/40 bg-destructive/10 px-3.5 py-2 text-xs text-destructive sm:text-sm">{error}</p>
                  ) : null}
                  <Button type="submit" className="auth-submit w-full rounded-full" disabled={busy} aria-busy={busy}>
                    <span className="flex-1 text-center text-[15px] font-bold">{tr("دخول")}</span>
                    <span aria-hidden className="auth-submit-ico flex size-9 shrink-0 items-center justify-center rounded-full">
                      {busy ? <Loader2 className="size-4 animate-spin" /> : <ArrowLeft className="size-4" />}
                    </span>
                  </Button>
                </form>
                <a href="#/" className="auth-btn-glass mt-3 flex min-h-10 items-center justify-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-white/85 lg:hidden">{tr("دخول الموظفين")}<ArrowLeft className="size-3.5" aria-hidden />
                </a>
                <p className="mt-3 border-t border-white/10 pt-3 text-center text-xs leading-relaxed text-white/65">{tr("الرمز شخصي ومرتبط بابنك وحده، ولا يُعرض مرة أخرى بعد إصداره — احتفظ به.")}</p>
                <p className="mt-2 text-center text-xs text-white/70">
                  <a href="/privacy" className="underline underline-offset-4 hover:text-white">{tr("سياسة الخصوصية")}</a>
                  <span aria-hidden> · </span>
                  <a href="/terms" className="underline underline-offset-4 hover:text-white">{tr("شروط الاستخدام")}</a>
                </p>
              </CardContent>
            </Card>
          </div>
        </section>
      </main>
    );
  }

  if (loading || !data) {
    return <div className="min-h-screen flex items-center justify-center"><Loader2 className="size-8 animate-spin text-muted-foreground" aria-hidden /></div>;
  }

  const totalAtt = data.attendanceTotals.reduce((s, a) => s + a.count, 0);
  const present = data.attendanceTotals.filter((a) => a.status === 'PRESENT').reduce((s, a) => s + a.count, 0);

  return (
    <div className="min-h-screen bg-background">
      <header className="glass-chrome relative border-b">
        <div className="mx-auto max-w-4xl px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {brand.logoUrl ? (
              <img src={brand.logoUrl} alt={tr("شعار المجمع")} className="size-9 shrink-0 rounded-xl border bg-white object-contain p-0.5" />
            ) : (
              <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-bl from-brand to-brand-strong shadow-sm">
                <BookOpen className="size-5 text-brand-contrast" aria-hidden />
              </div>
            )}
            <div className="min-w-0">
              <h1 className="font-bold truncate">{brand.organizationName || tr('بوابة ولي الأمر')}</h1>
              <p className="text-sm text-muted-foreground truncate">{data.student.name}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <LanguageToggle variant="ghost" />
            <ThemeToggle />
            <Button variant="outline" size="sm" onClick={logout}>
              <LogOut className="size-4" aria-hidden />{' '}{tr("خروج")}</Button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-4xl px-4 py-6 space-y-6">
        <section aria-label={tr("بيانات الطالب")} className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <StatCard label={tr("الحلقة")} value={data.student.halaqahName ?? '—'} />
          <StatCard label={tr("المعلم")} value={data.student.teacherName ?? '—'} />
          <StatCard label={tr("المستوى")} value={data.student.levelName ?? '—'} />
          <StatCard label={tr("نسبة الحضور")} value={totalAtt ? `${Math.round((present / totalAtt) * 100)}%` : '—'} />
        </section>

        <section aria-label={tr("إشعارات أولياء الأمور")} className="glass rounded-lg border">
          <h2 className="font-semibold px-4 py-3 border-b">{tr("إشعارات وتنبيهات")}</h2>
          {data.notices.length === 0 ? (
            <p className="px-4 py-6 text-sm text-muted-foreground">{tr("لا توجد إشعارات حالياً.")}</p>
          ) : (
            <ul className="divide-y">
              {data.notices.map((n) => (
                <li key={n.id} className="px-4 py-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold">{n.title}</p>
                    <span className="text-xs text-muted-foreground">{dateAr(n.createdAt)}</span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground whitespace-pre-wrap">{n.body}</p>
                </li>
              ))}
            </ul>
          )}
        </section>

        {data.plans.length > 0 ? (
          <section aria-label={tr("خطط الطالب")} className="glass rounded-lg border">
            <h2 className="font-semibold px-4 py-3 border-b">{tr("الخطط الدراسية القادمة")}</h2>
            <ul className="divide-y">
              {data.plans.map((p) => (
                <li key={p.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium">{p.kind === 'MEMORIZE' ? tr('حفظ') : tr('مراجعة')}{' '}{tr("— سورة")}{' '}{surahName(p.surahNumber)}
                      {p.fromAyah && p.toAyah ? tr(" (الآيات {v0}–{v1})", { v0: p.fromAyah, v1: p.toAyah }) : ''}</p>
                    {p.targetDate ? <p className="text-xs text-muted-foreground mt-0.5">{tr("موعد مستهدف:")}{' '}{dateAr(p.targetDate)}</p> : null}
                  </div>
                  <StatusBadge variant={p.status === 'IN_PROGRESS' ? 'warn' : 'muted'}>{PLAN_STATUS_LABELS[p.status] ?? p.status}</StatusBadge>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {data.exams.length > 0 ? (
          <section aria-label={tr("اختبارات الطالب")} className="glass rounded-lg border">
            <h2 className="font-semibold px-4 py-3 border-b">{tr("الاختبارات")}</h2>
            <ul className="divide-y">
              {data.exams.map((e) => (
                <li key={e.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium">{EXAM_KIND_LABELS[e.kind] ?? e.kind}
                      {e.fromSurah ? tr(" — من {v0}{v1}", { v0: surahName(e.fromSurah), v1: e.toSurah && e.toSurah !== e.fromSurah ? tr(" إلى {v0}", { v0: surahName(e.toSurah) }) : '' }) : ''}
                      {e.juzCount ? tr(" ({v0} جزء)", { v0: e.juzCount }) : ''}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{dateAr(e.date)}{e.notes ? ` · ${e.notes}` : ''}</p>
                  </div>
                  <span className="text-sm font-bold tabular-nums">{e.score != null ? `${e.score}/100` : '—'}</span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section aria-label={tr("الجلسات الأخيرة")} className="glass rounded-lg border">
          <h2 className="font-semibold px-4 py-3 border-b">{tr("جلسات التسميع الأخيرة")}</h2>
          {data.recentSessions.length === 0 ? (
            <p className="px-4 py-6 text-sm text-muted-foreground">{tr("لا توجد جلسات مسجلة في آخر 60 يوماً.")}</p>
          ) : (
            <ul className="divide-y">
              {data.recentSessions.map((s, i) => (
                <li key={i} className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium">{SESSION_TYPE_LABELS[s.type]}{' '}{tr("— سورة")}{' '}{surahName(s.surahNumber)}
                      {s.fromAyah && s.toAyah ? tr(" (الآيات {v0}–{v1})", { v0: s.fromAyah, v1: s.toAyah }) : ''}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{dateAr(s.date)} · {s.teacherName ?? ''}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {s.ayahCount ? <Badge variant="outline">{s.ayahCount}{' '}{tr("آية")}</Badge> : null}
                    {s.grade ? <StatusBadge variant={s.grade === 'EXCELLENT' ? 'success' : s.grade === 'NEEDS_WORK' ? 'warn' : 'muted'}>{GRADE_LABELS[s.grade]}</StatusBadge> : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-label={tr("الحضور")} className="glass rounded-lg border">
          <h2 className="font-semibold px-4 py-3 border-b">{tr("سجل الحضور (آخر 60 يوماً)")}</h2>
          {data.attendance.length === 0 ? (
            <p className="px-4 py-6 text-sm text-muted-foreground">{tr("لا توجد سجلات حضور بعد.")}</p>
          ) : (
            <ul className="divide-y">
              {data.attendance.map((a, i) => (
                <li key={i} className="px-4 py-2.5 flex items-center justify-between text-sm">
                  <span>{dateAr(a.date)} · {a.halaqahName}</span>
                  <StatusBadge variant={a.status === 'PRESENT' ? 'success' : a.status === 'ABSENT' ? 'danger' : a.status === 'LATE' ? 'warn' : 'muted'}>
                    {ATTENDANCE_LABELS[a.status]}
                  </StatusBadge>
                </li>
              ))}
            </ul>
          )}
        </section>

        {data.certificates.length > 0 ? (
          <section aria-label={tr("شهادات الطالب")} className="glass rounded-lg border">
            <h2 className="font-semibold px-4 py-3 border-b">{tr("الشهادات")}</h2>
            <ul className="divide-y">
              {data.certificates.map((c) => (
                <li key={c.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium">{c.title || CERTIFICATE_KIND_LABELS[c.kind] || c.kind}{c.juzCount ? tr(" — {v0} جزء", { v0: c.juzCount }) : ''}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{tr("رقم الشهادة:")}{' '}<span dir="ltr">{c.serial}</span> · {dateAr(c.issuedAt)}</p>
                  </div>
                  {c.grade ? <StatusBadge variant={c.grade === 'EXCELLENT' ? 'success' : c.grade === 'NEEDS_WORK' ? 'warn' : 'muted'}>{GRADE_LABELS[c.grade] ?? c.grade}</StatusBadge> : null}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </main>
    </div>
  );
}
