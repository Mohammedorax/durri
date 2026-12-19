'use client';

// لوحة المؤشرات: بطاقات إحصائية + رسوم بيانية حية (اتجاه الحضور وتوزيع الجلسات) + الأنشطة القادمة
// بثوب Liquid Glass الموحد: أسطح زجاجية شفافة تنساب مع الهوية وتعكس ضوء الواجهة
import { useQuery } from '@tanstack/react-query';
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, XAxis, YAxis } from 'recharts';
import { api } from '@/lib/api-client';
import { useLang, tr, uiDir } from '@/lib/i18n';
import { PageHeader, StatCard, LoadingView, ErrorView, StatusBadge, ColorDot } from '@/components/shared';
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart';
import { ACTIVITY_STATUS_LABELS, ACTIVITY_TYPE_LABELS, dateTimeAr } from '@/lib/format';

interface Summary {
  counts: {
    complexes: number; mosques: number; teachers: number; students: number; halaqat: number; guardians: number;
    sessions30: number; memorize30: number; review30: number;
    attendance30: number; present30: number; late30: number; absent30: number; excused30: number;
    attendanceRate: number | null;
  };
  upcomingActivities: { id: string; title: string; type: string; startsAt: string; status: string; color: string | null }[];
  attendanceTrend: { date: string; present: number; late: number; absent: number; excused: number }[];
  sessionSplit: { type: string; count: number }[];
}

// ألوان الحالات كلها من الرموز الدلالية: الفاتح والدارج يرثان تلقائياً، والطباعة سليمة
const SESSION_COLORS = ['var(--brand)', 'var(--chart-4)', 'var(--chart-1)', 'var(--chart-3)', 'var(--chart-2)'];

export function DashboardScreen() {
  const { t } = useLang();
  const { data, isLoading, error, refetch } = useQuery<Summary>({
    queryKey: ['dashboard'],
    queryFn: () => api('/api/reports?type=summary'),
  });

  if (isLoading) return <LoadingView />;
  if (error || !data) return <ErrorView message={tr("تعذر تحميل الملخص")} onRetry={() => refetch()} />;
  const c = data.counts;
  const split = data.sessionSplit;

  // تسميات الرسم تُبنى باللغة الحية: مفاتيح CSS تُولّد من المفاتيح نفسها في ChartContainer
  const ATTENDANCE_CHART = {
    present: { label: t('dash.present'), color: 'var(--brand)' },
    late: { label: t('dash.late'), color: 'var(--chart-4)' },
    absent: { label: t('dash.absent'), color: 'var(--chart-1)' },
    excused: { label: t('dash.excused'), color: 'var(--chart-3)' },
  } satisfies ChartConfig;
  const SESSION_CHART = {
    MEMORIZE: { label: t('dash.memorize') },
    REVIEW: { label: t('dash.review') },
  } satisfies ChartConfig;

  return (
    <div>
      <PageHeader title={t('dash.title')} subtitle={t('dash.subtitle')} />
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 mb-6 stagger">
        <StatCard label={t('dash.complexes')} value={c.complexes} />
        <StatCard label={t('dash.mosques')} value={c.mosques} />
        <StatCard label={t('dash.halaqat')} value={c.halaqat} />
        <StatCard label={t('dash.students')} value={c.students} />
        <StatCard label={t('dash.teachers')} value={c.teachers} />
        <StatCard label={t('dash.sessions')} value={c.sessions30} hint={`${c.memorize30} ${t('dash.memorize')} · ${c.review30} ${t('dash.review')}`} />
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-6 stagger">
        <StatCard label={t('dash.attendanceRate')} value={c.attendanceRate !== null ? `${c.attendanceRate}%` : '—'} />
        <StatCard label={t('dash.present')} value={c.present30} />
        <StatCard label={t('dash.late')} value={c.late30} />
        <StatCard label={t('dash.absent')} value={c.absent30} />
        <StatCard label={t('dash.excused')} value={c.excused30} />
      </div>

      {/* الرسوم الحية على أسطح زجاجية: منحنى الحضور المتراكم + دائرة التوزيع بإجمالي مركزي */}
      <div className="grid min-w-0 gap-3 lg:grid-cols-5 mb-6 stagger">
        <section className="glass min-w-0 rounded-lg border p-4 lg:col-span-3" aria-label={tr("اتجاه الحضور")}>
          <h2 className="font-semibold mb-3">{t('dash.trendTitle')}</h2>
          <div dir="ltr" className="min-w-0">
            <ChartContainer config={ATTENDANCE_CHART} className="h-52 w-full">
              <AreaChart data={data.attendanceTrend} role="img" aria-label={t('dash.attendanceTrend')} margin={{ top: 6, left: 0, right: 0, bottom: 0 }}>
                <CartesianGrid vertical={false} strokeDasharray="3 3" />
                <XAxis dataKey="date" tickLine={false} axisLine={false} tickMargin={8} minTickGap={30}
                  tickFormatter={(v: string) => v.slice(8)} />
                <YAxis width={28} tickLine={false} axisLine={false} allowDecimals={false} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Area dataKey="present" stackId="a" stroke="var(--color-present)" fill="var(--color-present)" fillOpacity={0.5} />
                <Area dataKey="late" stackId="a" stroke="var(--color-late)" fill="var(--color-late)" fillOpacity={0.5} />
                <Area dataKey="absent" stackId="a" stroke="var(--color-absent)" fill="var(--color-absent)" fillOpacity={0.5} />
                <Area dataKey="excused" stackId="a" stroke="var(--color-excused)" fill="var(--color-excused)" fillOpacity={0.5} />
              </AreaChart>
            </ChartContainer>
          </div>
          <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-label={tr("مفتاح الرسم")}>
            {(Object.keys(ATTENDANCE_CHART) as (keyof typeof ATTENDANCE_CHART)[]).map((k) => (
              <li key={k} className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-full" style={{ background: ATTENDANCE_CHART[k].color }} aria-hidden />
                {ATTENDANCE_CHART[k].label}
              </li>
            ))}
          </ul>
        </section>

        <section className="glass min-w-0 rounded-lg border p-4 lg:col-span-2" aria-label={tr("توزيع الجلسات")}>
          <h2 className="font-semibold mb-3">{t('dash.splitTitle')}</h2>
          {split.length === 0 ? (
            <p className="py-16 text-center text-sm text-muted-foreground">{t('dash.noSessions')}</p>
          ) : (
            <>
              {/* الرسم زخرفي لقارئات الشاشة: inert يلغي التركيز والوصول معًا (recharts يضيف
                  tabindex على طبقاته، ومخالفتا aria-hidden-focus وsvg-img-alt تُحل من الجذر)،
                  والمعنى يُقدَّم بملخص نصي خفي أدناه */}
              <div dir="ltr" className="relative min-w-0" aria-hidden="true" inert={true}>
                <ChartContainer config={SESSION_CHART} className="h-48 w-full">
                  <PieChart accessibilityLayer={false}>
                    <ChartTooltip content={<ChartTooltipContent />} />
                    {/* tabIndex={-1}: الشرائح معلَّمة بالملخص النصي الخفي أعلاه — التركيز عليها
                        داخل aria-hidden يوقع مخالفة aria-hidden-focus */}
                    <Pie data={split} dataKey="count" nameKey="type" innerRadius={52} outerRadius={80} paddingAngle={3} strokeWidth={2} tabIndex={-1}>
                      {split.map((s, i) => (
                        <Cell key={s.type} fill={SESSION_COLORS[i % SESSION_COLORS.length]}
                          aria-label={`${SESSION_CHART[s.type]?.label ?? s.type}: ${s.count}`} />
                      ))}
                    </Pie>
                  </PieChart>
                </ChartContainer>
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center" dir={uiDir()}>
                  <div className="text-center">
                    <p className="text-2xl font-bold">{c.sessions30}</p>
                    <p className="text-xs text-muted-foreground">{t('dash.sessionsCount')}</p>
                  </div>
                </div>
              </div>
              <ul className="sr-only" aria-label={t('dash.sessionSplit')}>
                {split.map((s) => (
                  <li key={s.type}>{SESSION_CHART[s.type]?.label ?? s.type}: {s.count}</li>
                ))}
              </ul>
              <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-label={tr("توزيع الجلسات")}>
                {split.map((s, i) => (
                  <li key={s.type} className="flex items-center gap-1.5">
                    <span className="size-2.5 rounded-full" style={{ background: SESSION_COLORS[i % SESSION_COLORS.length] }} aria-hidden />
                    {SESSION_CHART[s.type as keyof typeof SESSION_CHART]?.label ?? s.type} · {s.count}
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </div>

      <section className="glass min-w-0 rounded-lg border" aria-label={tr("الأنشطة القادمة")}>
        <h2 className="font-semibold px-4 py-3 border-b">{t('dash.upcoming')}</h2>
        {data.upcomingActivities.length === 0 ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">{t('dash.upcomingEmpty')}</p>
        ) : (
          <ul className="divide-y">
            {data.upcomingActivities.map((a) => (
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
