// صفحة طباعة كشف نتائج الاختبارات — هوية التقارير الموحدة (قسم report) مع فلاتر الحلقة/النوع/الفترة
import type { Metadata } from 'next';
import { listExams } from '@/server/modules/exams';
import { resolvedPrintIdentity } from '@/server/modules/settings';
import { db } from '@/lib/db';
import { halaqahScopeFilter, type AuthContext } from '@/server/rbac';
import { dateAr, surahName } from '@/lib/format';
import { InfoGrid, LoginNotice, NotFoundNotice, PrintFooter, PrintHeader, SignRow, printContext, paperCss } from '../print-ui';
import { PrintButton } from '../print-button';

export const metadata: Metadata = { robots: { index: false, follow: false } };

const EXAM_KINDS = ['MONTHLY', 'FINAL', 'PLACEMENT'] as const;
const KIND_LABELS: Record<string, string> = { MONTHLY: 'شهري', FINAL: 'نهائي', PLACEMENT: 'تحديد مستوى' };

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

interface ExamResultsFilters { halaqahId?: string; kind?: string; from?: string; to?: string }

// الجلب وحده داخل try/catch وبلا JSX: أخطاء الرسم يلتقطها error boundary لا هذا الالتقاط
async function loadExamResults(ctx: AuthContext, { halaqahId, kind, from, to }: ExamResultsFilters) {
  try {
    const [exams, idn, halaqah] = await Promise.all([
      listExams(ctx, {
        page: 1, pageSize: 1000, skip: 0, take: 1000,
        halaqahId: halaqahId || undefined,
        kind: (kind || undefined) as 'MONTHLY' | 'FINAL' | 'PLACEMENT' | undefined,
        from: from || undefined, to: to || undefined,
      }),
      resolvedPrintIdentity(ctx.complexId, 'report'),
      halaqahId
        ? db.halaqah.findFirst({ where: { id: halaqahId, ...halaqahScopeFilter(ctx) }, select: { name: true } })
        : Promise.resolve(null),
    ]);
    return { exams, idn, halaqah };
  } catch {
    return null;
  }
}

export default async function ExamResultsPrintPage({ searchParams }: { searchParams: Promise<ExamResultsFilters> }) {
  const { halaqahId, kind, from, to } = await searchParams;
  const ctx = await printContext();
  if (!ctx) return <LoginNotice backHref="/#/exams" />;
  if (kind && !EXAM_KINDS.includes(kind as (typeof EXAM_KINDS)[number])) {
    return <NotFoundNotice backHref="/#/exams" text="نوع الاختبار غير صالح." />;
  }
  if ((from && !DAY_RE.test(from)) || (to && !DAY_RE.test(to))) {
    return <NotFoundNotice backHref="/#/exams" text="التاريخ يجب أن يكون بصيغة YYYY-MM-DD." />;
  }
  const data = await loadExamResults(ctx, { halaqahId, kind, from, to });
  if (!data) {
    return <NotFoundNotice backHref="/#/exams" text="تعذر جلب النتائج — قد تكون الحلقة خارج نطاقك." />;
  }
  const { exams, idn, halaqah } = data;
  const s = exams.summary;
  const filters = [
    halaqah?.name ? `الحلقة: ${halaqah.name}` : 'كل الحلقات داخل النطاق',
    kind ? `النوع: ${KIND_LABELS[kind]}` : 'كل الأنواع',
    from || to ? `الفترة: ${from ? dateAr(from) : 'البداية'} ← ${to ? dateAr(to) : 'اليوم'}` : 'كل الفترات',
  ].join(' · ');
  return (
    <main>
      <PrintButton backHref="/#/exams" backLabel="رجوع إلى الاختبارات" />
      <style>{paperCss(idn.font, idn.accent)}</style>
      <article className="sheet" aria-label="كشف نتائج الاختبارات">
        <PrintHeader
          org={idn.headerText || idn.orgName}
          title="كشف نتائج الاختبارات"
          subtitle={idn.subHeaderText || undefined}
          logoUrl={idn.showLogo ? idn.logoUrl : undefined}
        />
        <InfoGrid
          items={[
            { label: 'عدد الاختبارات', value: `${s.count}` },
            { label: 'مرصودة الدرجة', value: `${s.graded}` },
            { label: 'متوسط الدرجات', value: s.avgScore != null ? `${s.avgScore} / 100` : '—' },
            { label: 'نسبة النجاح (60 فأكثر)', value: s.passRate != null ? `${s.passRate}٪` : '—' },
          ]}
        />
        <p className="thint">{filters}</p>
        <table className="ptb">
          <thead>
            <tr>
              <th>#</th><th>الطالب</th><th>رقم الطالب</th><th>الحلقة</th><th>النوع</th><th>التاريخ</th>
              <th>المقطع</th><th>الدرجة</th><th>النتيجة</th><th>ملاحظات</th>
            </tr>
          </thead>
          <tbody>
            {exams.items.map((r, i) => {
              const result = r.score == null
                ? <span>لم تُرصد</span>
                : r.score >= 60
                  ? <b style={{ color: 'var(--pa)' }}>ناجح</b>
                  : <b style={{ color: '#b91c1c' }}>لم يجتز</b>;
              return (
                <tr key={r.id}>
                  <td className="tabular-nums">{i + 1}</td>
                  <td>{r.studentName}</td>
                  <td dir="ltr">{r.studentCode}</td>
                  <td>{r.halaqahName ?? '—'}</td>
                  <td>{KIND_LABELS[r.kind] ?? r.kind}</td>
                  <td>{dateAr(r.date)}</td>
                  <td>{r.fromSurah || r.toSurah ? `${surahName(r.fromSurah)}${r.toSurah ? ` — ${surahName(r.toSurah)}` : ''}` : '—'}</td>
                  <td className="tabular-nums">{r.score ?? '—'}</td>
                  <td>{result}</td>
                  <td>{r.notes ?? '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <SignRow labels={['معلم الحلقة', 'مشرف المسجد']} />
        <PrintFooter
          left={idn.footerText || 'هذا الكشف صدر آلياً من منصة إدارة التحفيظ'}
          right={`تاريخ الطباعة: ${dateAr(new Date())}`}
        />
      </article>
    </main>
  );
}
