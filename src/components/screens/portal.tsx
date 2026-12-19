'use client';

// بوابة ولي الأمر: دخول بالرمز + عرض المعلومات المصرح بها فقط
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { api, ApiError } from '@/lib/api-client';
import { applyBrandTheme, applyFavicon } from '@/lib/store';
import { ATTENDANCE_LABELS, GRADE_LABELS, SESSION_TYPE_LABELS, dateAr, surahName } from '@/lib/format';
import { StatCard, StatusBadge } from '@/components/shared';
import { ThemeToggle } from '@/components/theme-toggle';
import { BookOpen, LogOut, Loader2 } from 'lucide-react';

interface Overview {
  student: { name: string; studentCode: string; mosqueName: string; halaqahName: string | null; teacherName: string | null; levelName: string | null };
  recentSessions: { date: string; type: string; surahNumber: number | null; fromAyah: number | null; toAyah: number | null; ayahCount: number | null; grade: string | null; teacherName: string | null }[];
  attendance: { date: string; status: string; halaqahName: string }[];
  attendanceTotals: { status: string; count: number }[];
  plans: { id: string; kind: string; surahNumber: number; fromAyah: number | null; toAyah: number | null; targetDate: string | null; status: string }[];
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
      setError(err instanceof ApiError ? err.message : 'تعذر الدخول بالرمز');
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
      // أرضية المخطوطة نفسها المستخدمة في دخول الموظفين — هوية واحدة في الواجهتين، مع main+h1 لمعالم ARIA
      <main className="min-h-screen flex items-center justify-center bg-gradient-to-b from-brand-softer to-background pattern-soft p-4">
        <Card className="w-full max-w-md shadow-xl shadow-brand/5 animate-pop">
          <CardHeader className="text-center">
            {brand.logoUrl ? (
              <img src={brand.logoUrl} alt="شعار المجمع" className="mx-auto mb-3 size-14 rounded-2xl border bg-white object-contain p-1 shadow-sm rotate-3 hover:rotate-0 transition-transform duration-300" />
            ) : (
              <div className="mx-auto mb-3 flex size-14 items-center justify-center rounded-2xl bg-gradient-to-bl from-brand to-brand-strong shadow-md shadow-brand/20 rotate-3 hover:rotate-0 transition-transform duration-300">
                <BookOpen className="size-7 text-brand-contrast" aria-hidden />
              </div>
            )}
            <h1 className="font-display text-2xl font-bold">بوابة أولياء الأمور</h1>
            <div className="khat mx-auto mt-1 w-28" aria-hidden />
            <CardDescription className="mt-2">
              {brand.organizationName ? `${brand.organizationName} — ` : ''}{brand.academicYear ? `العام ${brand.academicYear} — ` : ''}
              {brand.welcomeText || 'ادخل برمز الدخول الذي سلمته لك الإدارة'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={login} className="space-y-4" aria-label="دخول بوابة ولي الأمر">
              <div className="space-y-1.5">
                <Label htmlFor="token">رمز الدخول</Label>
                <Input id="token" value={token} onChange={(e) => setToken(e.target.value)} required
                  dir="ltr" className="text-center font-mono tracking-widest uppercase" placeholder="XXXX-XXXXXX-XXXXXX-XXXXXX-XXXX" />
              </div>
              {error ? (
                <p role="alert" className="text-sm text-destructive bg-destructive/10 border border-destructive/30 rounded-md px-3 py-2">{error}</p>
              ) : null}
              <Button type="submit" className="w-full bg-brand hover:bg-brand-strong" disabled={busy}>
                {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
                دخول
              </Button>
            </form>
            <p className="mt-4 text-xs text-muted-foreground text-center">
              الرمز شخصي ومرتبط بابنك وحده، ولا يُعرض مرة أخرى بعد إصداره — احتفظ به.
            </p>
          </CardContent>
        </Card>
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
              <img src={brand.logoUrl} alt="شعار المجمع" className="size-9 shrink-0 rounded-xl border bg-white object-contain p-0.5" />
            ) : (
              <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-bl from-brand to-brand-strong shadow-sm">
                <BookOpen className="size-5 text-brand-contrast" aria-hidden />
              </div>
            )}
            <div className="min-w-0">
              <p className="font-bold truncate">{brand.organizationName || 'بوابة ولي الأمر'}</p>
              <p className="text-sm text-muted-foreground truncate">{data.student.name}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggle />
            <Button variant="outline" size="sm" onClick={logout}>
              <LogOut className="size-4" aria-hidden /> خروج
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-4xl px-4 py-6 space-y-6">
        <section aria-label="بيانات الطالب" className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <StatCard label="الحلقة" value={data.student.halaqahName ?? '—'} />
          <StatCard label="المعلم" value={data.student.teacherName ?? '—'} />
          <StatCard label="المستوى" value={data.student.levelName ?? '—'} />
          <StatCard label="نسبة الحضور" value={totalAtt ? `${Math.round((present / totalAtt) * 100)}%` : '—'} />
        </section>

        <section aria-label="الجلسات الأخيرة" className="glass rounded-lg border">
          <h2 className="font-semibold px-4 py-3 border-b">جلسات التسميع الأخيرة</h2>
          {data.recentSessions.length === 0 ? (
            <p className="px-4 py-6 text-sm text-muted-foreground">لا توجد جلسات مسجلة في آخر 60 يوماً.</p>
          ) : (
            <ul className="divide-y">
              {data.recentSessions.map((s, i) => (
                <li key={i} className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium">{SESSION_TYPE_LABELS[s.type]} — سورة {surahName(s.surahNumber)}
                      {s.fromAyah && s.toAyah ? ` (الآيات ${s.fromAyah}–${s.toAyah})` : ''}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{dateAr(s.date)} · {s.teacherName ?? ''}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {s.ayahCount ? <Badge variant="outline">{s.ayahCount} آية</Badge> : null}
                    {s.grade ? <StatusBadge variant={s.grade === 'EXCELLENT' ? 'success' : s.grade === 'NEEDS_WORK' ? 'warn' : 'muted'}>{GRADE_LABELS[s.grade]}</StatusBadge> : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-label="الحضور" className="glass rounded-lg border">
          <h2 className="font-semibold px-4 py-3 border-b">سجل الحضور (آخر 60 يوماً)</h2>
          {data.attendance.length === 0 ? (
            <p className="px-4 py-6 text-sm text-muted-foreground">لا توجد سجلات حضور بعد.</p>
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
      </main>
    </div>
  );
}
