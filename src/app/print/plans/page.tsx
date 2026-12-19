// صفحة توزيع خطط الحلقة: ورقة بيان التوزيع + خطة كاملة لكل طالب في أوراق منفصلة
// تُطبع دفعة واحدة وتُوزَّع الورق على الطلاب — الخطة الواحدة لا تتكرر لأكثر من طالب
import type { Metadata } from 'next';
import { listPlans, getPlan } from '@/server/modules/student-plans';
import { effectiveSettings, resolvedPrintIdentity } from '@/server/modules/settings';
import type { AuthContext } from '@/server/rbac';
import { dateAr } from '@/lib/format';
import { InfoGrid, LoginNotice, NotFoundNotice, PrintFooter, PrintHeader, printContext, paperCss } from '../print-ui';
import { PrintButton } from '../print-button';
import { PlanSheet, type PlanSheetData, type PlanPrintCfg } from '../plan/plan-sheet';

export const metadata: Metadata = { robots: { index: false, follow: false } };

const DEFAULT_CFG: PlanPrintCfg = { title: 'خطة الحفظ والمراجعة', signatureLabel: 'معلم الحلقة', trackingGrid: true, trackingRows: 10 };

type Sheets = (PlanSheetData & { templateId: string | null })[];
type PlansBatchResult =
  | { status: 'ok'; sheets: Sheets; idn: Awaited<ReturnType<typeof resolvedPrintIdentity>>; cfg: PlanPrintCfg; halaqahName: string }
  | { status: 'empty' }
  | { status: 'error' };

// الجلب وحده داخل try/catch وبلا JSX: أخطاء الرسم يلتقطها error boundary لا هذا الالتقاط
async function loadPlansBatch(ctx: AuthContext, halaqahId: string, templateId?: string): Promise<PlansBatchResult> {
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
      title: String(cfgRaw.title || DEFAULT_CFG.title),
      signatureLabel: String(cfgRaw.signatureLabel || DEFAULT_CFG.signatureLabel),
      trackingGrid: cfgRaw.trackingGrid !== false,
      trackingRows: Math.min(30, Math.max(4, Number(cfgRaw.trackingRows) || DEFAULT_CFG.trackingRows)),
    };
    const halaqahName = sheets[0]?.student.halaqah?.name ?? 'الحلقة';
    return { status: 'ok', sheets, idn, cfg, halaqahName };
  } catch {
    return { status: 'error' };
  }
}

export default async function PlansBatchPrintPage({ searchParams }: { searchParams: Promise<{ halaqahId?: string; templateId?: string }> }) {
  const { halaqahId, templateId } = await searchParams;
  const ctx = await printContext();
  if (!ctx) return <LoginNotice backHref="/#/student-plans" />;
  if (!halaqahId) return <NotFoundNotice backHref="/#/student-plans" text="حدد الحلقة المراد توزيع خططها (‎?halaqahId=‎)." />;
  const result = await loadPlansBatch(ctx, halaqahId, templateId);
  if (result.status === 'error') {
    return <NotFoundNotice backHref="/#/student-plans" text="تعذر جلب خطط الحلقة — قد تكون خارج نطاقك." />;
  }
  if (result.status === 'empty') {
    return <NotFoundNotice backHref="/#/student-plans" text="لا خطط نشطة في هذه الحلقة داخل نطاقك — أصدر الخطط أولاً." />;
  }
  const { sheets, idn, cfg, halaqahName } = result;

  return (
    <main>
      <PrintButton backHref="/#/student-plans" backLabel="رجوع إلى خطط الطلاب" />
      <style>{paperCss(idn.font, idn.accent)}</style>
      <article className="sheet" aria-label="بيان توزيع الخطط">
        <PrintHeader
          org={idn.headerText || idn.orgName}
          title="بيان توزيع خطط الحلقة"
          subtitle={halaqahName}
          logoUrl={idn.showLogo ? idn.logoUrl : undefined}
        />
        <InfoGrid
          items={[
            { label: 'الحلقة', value: halaqahName },
            { label: 'عدد الخطط الموزعة', value: `${sheets.length} خطة` },
            { label: 'حالة الخطط', value: 'نشطة — نسخ لكل طالب' },
            { label: 'تاريخ التوزيع', value: dateAr(new Date()) },
          ]}
        />
        <h2 className="tsec">كشف التوزيع</h2>
        <table className="ptb">
          <thead>
            <tr><th>#</th><th>الطالب</th><th>رقم الطالب</th><th>الخطة</th><th>بنودها</th><th>الفترة</th></tr>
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
          left={idn.footerText || 'صدر هذا البيان من منصة دُرِّي لإدارة مراكز تحفيظ القرآن الكريم'}
          right={`تاريخ الطباعة: ${dateAr(new Date())}`}
        />
      </article>
      {sheets.map((p, i) => (
        <PlanSheet key={p.id} plan={p} idn={idn} cfg={cfg} sheetNo={i + 1} sheetsCount={sheets.length} />
      ))}
    </main>
  );
}
