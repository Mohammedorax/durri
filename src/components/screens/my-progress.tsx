'use client';
import { tr } from '@/lib/i18n';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import { PageHeader, LoadingView, EmptyView, StatCard } from '@/components/shared';
import { ATTENDANCE_LABELS, GRADE_LABELS, SESSION_TYPE_LABELS, PLAN_STATUS_LABELS, dateAr, surahName } from '@/lib/format';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';

interface ProgressData {
  student: { name: string; studentCode: string; mosqueName: string; halaqahName: string | null; teacherName: string | null; levelName: string | null };
  sessions: { type: string; _count: { _all: number }; _sum: { ayahCount: number | null } }[];
  attendanceAgg: { status: string; _count: { _all: number } }[];
  plans: { status: string; _count: { _all: number } }[];
  recentSessions: { date: string; type: string; surahNumber: number | null; fromAyah: number | null; toAyah: number | null; ayahCount: number | null; grade: string | null }[];
  attendance: { date: string; status: string }[];
}

/** شاشة الطالب: عرض تقدمه الشخصي فقط */
export function MyProgressScreen() {
  const { data, isLoading, error, refetch } = useQuery<ProgressData>({
    queryKey: ['my-progress'],
    queryFn: () => api('/api/me/progress'),
  });
  if (isLoading) return <LoadingView />;
  if (error || !data) return <EmptyView message={tr("تعذر تحميل تقدمك — تأكد أن حسابك مرتبط بسجل طالب")} />;
  const totalSessions = data.sessions.reduce((s, x) => s + x._count._all, 0);
  const totalAyahs = data.sessions.reduce((s, x) => s + (x._sum.ayahCount ?? 0), 0);
  const done = data.plans.find((p) => p.status === 'DONE')?._count._all ?? 0;
  const totalPlans = data.plans.reduce((s, p) => s + p._count._all, 0);
  const attTotal = data.attendanceAgg.reduce((s, a) => s + a._count._all, 0);
  const present = data.attendanceAgg.filter((a) => a.status === 'PRESENT').reduce((s, a) => s + a._count._all, 0);

  return (
    <div>
      <PageHeader title={tr("تقدمي في التحفيظ")} subtitle={`${data.student.name} · ${data.student.mosqueName}${data.student.halaqahName ? ` · ${data.student.halaqahName}` : ''}`} />
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        <StatCard label={tr("جلساتي (60 يوماً)")} value={data.recentSessions.length} />
        <StatCard label={tr("آيات مسمّعة")} value={totalAyahs} />
        <StatCard label={tr("نسبة الحضور")} value={attTotal ? `${Math.round((present / attTotal) * 100)}%` : '—'} />
        <StatCard label={tr("إنجاز الخطة")} value={totalPlans ? `${Math.round((done / totalPlans) * 100)}%` : '—'} />
      </div>

      <section className="glass rounded-lg border mb-4" aria-label={tr("آخر الجلسات")}>
        <h2 className="font-semibold px-4 py-3 border-b">{tr("آخر جلساتي")}</h2>
        {data.recentSessions.length === 0 ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">{tr("لا توجد جلسات بعد.")}</p>
        ) : (
          <ul className="divide-y">
            {data.recentSessions.map((s, i) => (
              <li key={i} className="px-4 py-3 flex items-center justify-between text-sm">
                <span>{SESSION_TYPE_LABELS[s.type]} — {surahName(s.surahNumber)} {s.fromAyah && s.toAyah ? `(${s.fromAyah}–${s.toAyah})` : ''}</span>
                <span className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground">{dateAr(s.date)}</span>
                  <Badge variant="outline">{s.grade ? GRADE_LABELS[s.grade] : '—'}</Badge>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <p className="text-xs text-muted-foreground">{tr("الحضور:")}{' '}{attTotal ? `${Math.round((present / attTotal) * 100)}%` : '—'}{' '}{tr("· الخطة:")}{' '}{done}/{totalPlans}
      </p>
      {isLoading ? null : <Progress value={totalPlans ? (done / totalPlans) * 100 : 0} className="mt-2" aria-label={tr("نسبة إنجاز الخطة")} />}
    </div>
  );
}
