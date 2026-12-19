'use client';

// مركز المتابعة اليومية: أول شاشة صباحية للمدير — أي حلقة لم تسجل حضور اليوم،
// جلسات التسميع اليوم، وأنشطة الأسبوع القادم — على أسطح Liquid Glass بثوب الواجهة الموحد
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Clock } from 'lucide-react';
import { api } from '@/lib/api-client';
import { useLang, tr } from '@/lib/i18n';
import { PageHeader, StatCard, LoadingView, ErrorView, StatusBadge, ColorDot } from '@/components/shared';
import { ACTIVITY_STATUS_LABELS, ACTIVITY_TYPE_LABELS, dateTimeAr } from '@/lib/format';

interface FollowupRow {
  id: string; name: string; color: string | null; mosqueName: string; teacherName: string | null;
  studentCount: number; scheduleTime: string | null; sessionsToday: number;
  present: number; late: number; absent: number; excused: number;
  recorded: boolean; rate: number | null;
}

interface Followup {
  date: string;
  summary: { halaqat: number; recorded: number; missing: number; sessionsToday: number; students: number; weekActivities: number };
  halaqat: FollowupRow[];
  weekActivities: { id: string; title: string; type: string; startsAt: string; status: string; color: string | null }[];
}

export function FollowupScreen() {
  const { t, lang } = useLang();
  const { data, isLoading, error, refetch } = useQuery<Followup>({
    queryKey: ['followup'],
    queryFn: () => api('/api/reports?type=followup'),
    // تجديد كل دقيقتين: مركز تشغيلي ينبض مع اليوم لا تقرير جامد
    refetchInterval: 120_000,
  });

  if (isLoading) return <LoadingView />;
  if (error || !data) return <ErrorView message={tr("تعذر تحميل مركز المتابعة")} onRetry={() => refetch()} />;
  const s = data.summary;
  const arDate = new Intl.DateTimeFormat(lang === 'en' ? 'en-US' : 'ar',
    { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }).format(new Date(data.date));

  return (
    <div>
      <PageHeader
        title={t('fu.title')}
        subtitle={`${t('fu.subtitle')} — ${arDate}`}
        actions={
          <a href="#/attendance"
            className="inline-flex h-10 items-center rounded-md border bg-card px-3 text-sm font-medium transition-colors hover:bg-muted">
            {t('fu.openAttendance')}
          </a>
        }
      />

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 mb-6 stagger">
        <StatCard label={t('fu.activeCircles')} value={s.halaqat} />
        <StatCard label={t('fu.recorded')} value={s.recorded} />
        <StatCard label={t('fu.missing')} value={s.missing} hint={s.missing > 0 ? t('fu.needsFollow') : t('fu.allGood')} />
        <StatCard label={t('fu.sessionsToday')} value={s.sessionsToday} />
        <StatCard label={t('fu.circleStudents')} value={s.students} />
        <StatCard label={t('fu.weekActivities')} value={s.weekActivities} />
      </div>

      {/* نبض الصباح: تنبيه يسمّي المتخلفين بالاسم، أو تأكيد أن كل شيء سليم */}
      {s.missing > 0 ? (
        <div role="alert"
          className="mb-4 rounded-lg border border-warn-line bg-warn-soft px-4 py-3 text-sm leading-[1.5] text-warn-ink flex items-start gap-2 flex-wrap">
          <Clock className="size-4 mt-0.5 shrink-0" aria-hidden />
          <p><span className="font-semibold">{s.missing} {t('fu.alertMissing')}</span> {data.halaqat.filter((r) => !r.recorded).map((r) => r.name).join(' · ')}</p>
        </div>
      ) : (
        <div className="mb-4 rounded-lg border border-brand/40 bg-brand/10 px-4 py-3 text-sm text-brand-strong flex items-center gap-2">
          <CheckCircle2 className="size-4 shrink-0" aria-hidden />
          <p className="font-semibold">{t('fu.allRecorded')}</p>
        </div>
      )}

      <section className="glass rounded-lg border mb-6 overflow-hidden" aria-label={tr("حلقات اليوم")}>
        <h2 className="font-semibold px-4 py-3 border-b">{t('fu.tableTitle')}</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[720px]">
            <thead>
              <tr className="border-b bg-muted/40 text-xs text-muted-foreground">
                <th className="px-4 py-2.5 text-start font-semibold">{t('fu.colCircle')}</th>
                <th className="px-3 py-2.5 text-start font-semibold">{t('fu.colTeacher')}</th>
                <th className="px-3 py-2.5 text-start font-semibold">{t('fu.colTime')}</th>
                <th className="px-3 py-2.5 text-start font-semibold">{t('fu.colStudents')}</th>
                <th className="px-3 py-2.5 text-start font-semibold">{t('fu.colSessions')}</th>
                <th className="px-3 py-2.5 text-start font-semibold">{t('fu.colAttendance')}</th>
                <th className="px-3 py-2.5 text-start font-semibold">{t('fu.colStatus')}</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {data.halaqat.map((r) => (
                <tr key={r.id} className={r.recorded ? '' : 'bg-destructive/5'}>
                  <td className="px-4 py-2.5">
                    <p className="font-medium inline-flex items-center gap-2"><ColorDot color={r.color} />{r.name}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{r.mosqueName}</p>
                  </td>
                  <td className="px-3 py-2.5">{r.teacherName ?? '—'}</td>
                  <td className="px-3 py-2.5">{r.scheduleTime ?? '—'}</td>
                  <td className="px-3 py-2.5">{r.studentCount}</td>
                  <td className="px-3 py-2.5">{r.sessionsToday}</td>
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    {r.recorded ? (
                      <span className="text-xs">{r.present} {t('fu.presentShort')} · {r.late} {t('fu.lateShort')} · {r.absent} {t('fu.absentShort')}{r.excused ? ` · ${r.excused} ${t('fu.excusedShort')}` : ''}</span>
                    ) : '—'}
                    {r.rate !== null ? <span className="ms-2 font-semibold">{r.rate}%</span> : null}
                  </td>
                  <td className="px-3 py-2.5">
                    {!r.recorded ? <StatusBadge variant="danger">{t('fu.notRecorded')}</StatusBadge>
                      : r.rate === 100 ? <StatusBadge variant="success">{t('fu.recordedBadge')}</StatusBadge>
                      : <StatusBadge variant="warn">{t('fu.partial')}</StatusBadge>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {data.halaqat.length === 0 ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">{t('fu.noCircles')}</p>
        ) : null}
      </section>

      <section className="glass rounded-lg border" aria-label={tr("أنشطة الأسبوع")}>
        <h2 className="font-semibold px-4 py-3 border-b">{t('fu.weekTitle')}</h2>
        {data.weekActivities.length === 0 ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">{t('fu.noWeek')}</p>
        ) : (
          <ul className="divide-y">
            {data.weekActivities.map((a) => (
              <li key={a.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                <div>
                  <p className="font-medium inline-flex items-center gap-2"><ColorDot color={a.color} />{a.title}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{ACTIVITY_TYPE_LABELS[a.type]} · {dateTimeAr(a.startsAt)}</p>
                </div>
                <StatusBadge variant={a.status === 'CANCELLED' ? 'danger' : a.status === 'COMPLETED' ? 'muted' : 'success'}>
                  {ACTIVITY_STATUS_LABELS[a.status]}
                </StatusBadge>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
