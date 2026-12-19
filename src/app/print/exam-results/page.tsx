// صفحة طباعة كشف نتائج الاختبارات — هوية التقارير الموحدة (قسم report) مع فلاتر الحلقة/النوع/الفترة
import type { Metadata } from 'next';
import { listExams } from '@/server/modules/exams';
import { resolvedPrintIdentity } from '@/server/modules/settings';
import { db } from '@/lib/db';
import { halaqahScopeFilter, type AuthContext } from '@/server/rbac';
import { dateAr, surahNameIn } from '@/lib/format';
import { printLang, pt, pickLabel, type PrintLang } from '@/server/print-lang';
import { InfoGrid, LoginNotice, NotFoundNotice, PrintFooter, PrintHeader, SignRow, printContext, paperCss } from '../print-ui';
import { PrintButton } from '../print-button';

export const metadata: Metadata = { robots: { index: false, follow: false } };

const EXAM_KINDS = ['MONTHLY', 'FINAL', 'PLACEMENT'] as const;
const KIND_LABELS: Record<string, string> = { MONTHLY: 'شهري', FINAL: 'نهائي', PLACEMENT: 'تحديد مستوى' };

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

interface ExamResultsFilters { halaqahId?: string; kind?: string; from?: string; to?: string; lang?: string }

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
  const params = await searchParams;
  const { halaqahId, kind, from, to } = params;
  const lang: PrintLang = printLang(params.lang);
  const t = (ar: string, vars?: Record<string, string | number>) => pt(lang, ar, vars);
  const ctx = await printContext();
  if (!ctx) return <LoginNotice backHref="/#/exams" lang={lang} />;
  if (kind && !EXAM_KINDS.includes(kind as (typeof EXAM_KINDS)[number])) {
    return <NotFoundNotice backHref="/#/exams" text={t('نوع الاختبار غير صالح.')} lang={lang} />;
  }
  if ((from && !DAY_RE.test(from)) || (to && !DAY_RE.test(to))) {
    return <NotFoundNotice backHref="/#/exams" text={t('التاريخ يجب أن يكون بصيغة YYYY-MM-DD.')} lang={lang} />;
  }
  const data = await loadExamResults(ctx, { halaqahId, kind, from, to });
  if (!data) {
    return <NotFoundNotice backHref="/#/exams" text={t('تعذر جلب النتائج — قد تكون الحلقة خارج نطاقك.')} lang={lang} />;
  }
  const { exams, idn, halaqah } = data;
  const s = exams.summary;
  const filters = [
    halaqah?.name ? t('الحلقة: {v0}', { v0: halaqah.name }) : t('كل الحلقات داخل النطاق'),
    kind ? t('النوع: {v0}', { v0: pickLabel(lang, KIND_LABELS, kind) }) : t('كل الأنواع'),
    from || to
      ? t('الفترة: {v0} ← {v1}', { v0: from ? dateAr(from) : t('البداية'), v1: to ? dateAr(to) : t('اليوم') })
      : t('كل الفترات'),
  ].join(' · ');
  return (
    <main lang={lang} dir={lang === 'en' ? 'ltr' : 'rtl'}>
      <PrintButton backHref="/#/exams" backLabel={t('رجوع إلى الاختبارات')} lang={lang} />
      <style>{paperCss(idn.font, idn.accent, lang)}</style>
      <article className="sheet" aria-label={t('كشف نتائج الاختبارات')}>
        <PrintHeader
          org={idn.headerText || idn.orgName}
          title={t('كشف نتائج الاختبارات')}
          subtitle={idn.subHeaderText || undefined}
          logoUrl={idn.showLogo ? idn.logoUrl : undefined}
        />
        <InfoGrid
          items={[
            { label: t('عدد الاختبارات'), value: `${s.count}` },
            { label: t('مرصودة الدرجة'), value: `${s.graded}` },
            { label: t('متوسط الدرجات'), value: s.avgScore != null ? `${s.avgScore} / 100` : '—' },
            { label: t('نسبة النجاح (60 فأكثر)'), value: s.passRate != null ? `${s.passRate}${lang === 'en' ? '%' : '٪'}` : '—' },
          ]}
        />
        <p className="thint">{filters}</p>
        <table className="ptb">
          <thead>
            <tr>
              <th>#</th><th>{t('الطالب')}</th><th>{t('رقم الطالب')}</th><th>{t('الحلقة')}</th><th>{t('النوع')}</th><th>{t('التاريخ')}</th>
              <th>{t('المقطع')}</th><th>{t('الدرجة')}</th><th>{t('النتيجة')}</th><th>{t('ملاحظات')}</th>
            </tr>
          </thead>
          <tbody>
            {exams.items.map((r, i) => {
              const result = r.score == null
                ? <span>{t('لم تُرصد')}</span>
                : r.score >= 60
                  ? <b style={{ color: 'var(--pa)' }}>{t('ناجح')}</b>
                  : <b style={{ color: '#b91c1c' }}>{t('لم يجتز')}</b>;
              return (
                <tr key={r.id}>
                  <td className="tabular-nums">{i + 1}</td>
                  <td>{r.studentName}</td>
                  <td dir="ltr">{r.studentCode}</td>
                  <td>{r.halaqahName ?? '—'}</td>
                  <td>{pickLabel(lang, KIND_LABELS, r.kind)}</td>
                  <td>{dateAr(r.date)}</td>
                  <td>{r.fromSurah || r.toSurah ? `${surahNameIn(lang, r.fromSurah)}${r.toSurah ? ` — ${surahNameIn(lang, r.toSurah)}` : ''}` : '—'}</td>
                  <td className="tabular-nums">{r.score ?? '—'}</td>
                  <td>{result}</td>
                  <td>{r.notes ?? '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <SignRow labels={[t('معلم الحلقة'), t('مشرف المسجد')]} />
        <PrintFooter
          left={idn.footerText || t('هذا الكشف صدر آلياً من منصة إدارة التحفيظ')}
          right={t('تاريخ الطباعة: {v0}', { v0: dateAr(new Date()) })}
        />
      </article>
    </main>
  );
}
