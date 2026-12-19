// صفحة توزيع خطط الحلقة: ورقة بيان التوزيع + خطة كاملة لكل طالب في أوراق منفصلة
// تُطبع دفعة واحدة وتُوزَّع الورق على الطلاب — الخطة الواحدة لا تتكرر لأكثر من طالب
import type { Metadata } from 'next';
import { listPlans, getPlan } from '@/server/modules/student-plans';
import { effectiveSettings, resolvedPrintIdentity } from '@/server/modules/settings';
import type { AuthContext } from '@/server/rbac';
import { dateAr } from '@/lib/format';
import { printLang, pt, type PrintLang } from '@/server/print-lang';
import { InfoGrid, LoginNotice, NotFoundNotice, PrintFooter, PrintHeader, printContext, paperCss } from '../print-ui';
import { PrintButton } from '../print-button';
import { PlanSheet, type PlanSheetData, type PlanPrintCfg } from '../plan/plan-sheet';

export const metadata: Metadata = { robots: { index: false, follow: false } };

const DEFAULT_TITLE = 'خطة الحفظ والمراجعة';
const DEFAULT_SIGNATURE = 'معلم الحلقة';

type Sheets = (PlanSheetData & { templateId: string | null })[];
type PlansBatchResult =
  | { status: 'ok'; sheets: Sheets; idn: Awaited<ReturnType<typeof resolvedPrintIdentity>>; cfg: PlanPrintCfg; halaqahName: string }
  | { status: 'empty' }
  | { status: 'error' };

// الجلب وحده داخل try/catch وبلا JSX: أخطاء الرسم يلتقطها error boundary لا هذا الالتقاط
async function loadPlansBatch(ctx: AuthContext, halaqahId: string, templateId: string | undefined, lang: PrintLang): Promise<PlansBatchResult> {
  try {
    const listed = await listPlans(ctx, { halaqahId, status: 'ACTIVE', page: 1, pageSize: 500, skip: 0, take: 500 });
    const targets = templateId ? listed.items.filter((p) => p.templateId === templateId) : listed.items;
    if (!targets.length) return { status: 'empty' };

    const [details, idn, cfgRaw] = await Promise.all([
      Promise.all(targets.map((p) => getPlan(ctx, p.id))),
      resolvedPrintIdentity(ctx.complexId, 'planPrint'),
      effectiveSettings('planPrint', ctx.complexId).catch(() => ({}) as Record<string, unknown>),
    ]);
    const sheets = details
      .map((d) => d as PlanSheetData & { templateId: string | null })
      .sort((a, b) => a.student.name.localeCompare(b.student.name, 'ar'));
    const cfg: PlanPrintCfg = {
      title: cfgRaw.title ? String(cfgRaw.title) : pt(lang, DEFAULT_TITLE),
      signatureLabel: cfgRaw.signatureLabel ? String(cfgRaw.signatureLabel) : pt(lang, DEFAULT_SIGNATURE),
      trackingGrid: cfgRaw.trackingGrid !== false,
      trackingRows: Math.min(30, Math.max(4, Number(cfgRaw.trackingRows) || 10)),
    };
    const halaqahName = sheets[0]?.student.halaqah?.name ?? pt(lang, 'الحلقة');
    return { status: 'ok', sheets, idn, cfg, halaqahName };
  } catch {
    return { status: 'error' };
  }
}

export default async function PlansBatchPrintPage({ searchParams }: { searchParams: Promise<{ halaqahId?: string; templateId?: string; lang?: string }> }) {
  const params = await searchParams;
  const { halaqahId, templateId } = params;
  const lang: PrintLang = printLang(params.lang);
  const t = (ar: string, vars?: Record<string, string | number>) => pt(lang, ar, vars);
  const ctx = await printContext();
  if (!ctx) return <LoginNotice backHref="/#/student-plans" lang={lang} />;
  if (!halaqahId) return <NotFoundNotice backHref="/#/student-plans" text={t('حدد الحلقة المراد توزيع خططها (?halaqahId=).')} lang={lang} />;
  const result = await loadPlansBatch(ctx, halaqahId, templateId, lang);
  if (result.status === 'error') {
    return <NotFoundNotice backHref="/#/student-plans" text={t('تعذر جلب خطط الحلقة — قد تكون خارج نطاقك.')} lang={lang} />;
  }
  if (result.status === 'empty') {
    return <NotFoundNotice backHref="/#/student-plans" text={t('لا خطط نشطة في هذه الحلقة داخل نطاقك — أصدر الخطط أولاً.')} lang={lang} />;
  }
  const { sheets, idn, cfg, halaqahName } = result;

  return (
    <main lang={lang} dir={lang === 'en' ? 'ltr' : 'rtl'}>
      <PrintButton backHref="/#/student-plans" backLabel={t('رجوع إلى خطط الطلاب')} lang={lang} />
      <style>{paperCss(idn.font, idn.accent, lang)}</style>
      <article className="sheet" aria-label={t('بيان توزيع الخطط')}>
        <PrintHeader
          org={idn.headerText || idn.orgName}
          title={t('بيان توزيع خطط الحلقة')}
          subtitle={halaqahName}
          logoUrl={idn.showLogo ? idn.logoUrl : undefined}
        />
        <InfoGrid
          items={[
            { label: t('الحلقة'), value: halaqahName },
            { label: t('عدد الخطط الموزعة'), value: t('{v0} خطة', { v0: sheets.length }) },
            { label: t('حالة الخطط'), value: t('نشطة — نسخ لكل طالب') },
            { label: t('تاريخ التوزيع'), value: dateAr(new Date()) },
          ]}
        />
        <h2 className="tsec">{t('كشف التوزيع')}</h2>
        <table className="ptb">
          <thead>
            <tr><th>#</th><th>{t('الطالب')}</th><th>{t('رقم الطالب')}</th><th>{t('الخطة')}</th><th>{t('بنودها')}</th><th>{t('الفترة')}</th></tr>
          </thead>
          <tbody>
            {sheets.map((p, i) => (
              <tr key={p.id}>
                <td className="tabular-nums">{i + 1}</td>
                <td>{p.student.name}</td>
                <td dir="ltr">{p.student.studentCode}</td>
                <td>{p.templateName}</td>
                <td className="tabular-nums">{p.rows.length}</td>
                <td>{dateAr(p.startDate)}{p.endDate ? ` ← ${dateAr(p.endDate)}` : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <PrintFooter
          left={idn.footerText || t('صدر هذا البيان من منصة دُرِّي لإدارة مراكز تحفيظ القرآن الكريم')}
          right={t('تاريخ الطباعة: {v0}', { v0: dateAr(new Date()) })}
        />
      </article>
      {sheets.map((p, i) => (
        <PlanSheet key={p.id} plan={p} idn={idn} cfg={cfg} sheetNo={i + 1} sheetsCount={sheets.length} lang={lang} />
      ))}
    </main>
  );
}
