// ورقة خطة الطالب القابلة للطباعة — مشتركة بين طباعة الخطة الواحدة وتوزيع خطط الحلقة
import { PLAN_FREQUENCY_LABELS, PLAN_TEMPLATE_KIND_LABELS, dateAr } from '@/lib/format';
import type { ResolvedPrintIdentity } from '@/server/modules/settings';
import { InfoGrid, PrintFooter, PrintHeader, SignRow } from '../print-ui';

export interface PlanSheetData {
  id: string;
  templateName: string;
  startDate: Date | string;
  endDate: Date | string | null;
  notes: string | null;
  student: { name: string; studentCode: string; halaqah: { name: string } | null };
  rows: { id: string; orderIndex: number; title: string; kind: string; target: string | null; frequency: string; required: boolean }[];
  columns: { id: string; label: string; required: boolean }[];
}

export interface PlanPrintCfg {
  title: string;
  signatureLabel: string;
  trackingGrid: boolean;
  trackingRows: number;
}

export function PlanSheet({ plan, idn, cfg, sheetNo, sheetsCount }: {
  plan: PlanSheetData;
  idn: ResolvedPrintIdentity;
  cfg: PlanPrintCfg;
  sheetNo?: number;
  sheetsCount?: number;
}) {
  return (
    <article className="sheet" aria-label={`خطة ${plan.student.name}`}>
      <PrintHeader
        org={idn.headerText || idn.orgName}
        title={cfg.title}
        subtitle={plan.templateName}
        logoUrl={idn.showLogo ? idn.logoUrl : undefined}
      />
      <InfoGrid
        items={[
          { label: 'الطالب', value: plan.student.name },
          { label: 'رقم الطالب', value: <span dir="ltr">{plan.student.studentCode}</span> },
          { label: 'الحلقة', value: plan.student.halaqah?.name ?? '—' },
          { label: 'فترة الخطة', value: `${dateAr(plan.startDate)}${plan.endDate ? ` ← ${dateAr(plan.endDate)}` : ''}` },
          ...(plan.notes ? [{ label: 'توجيهات الخطة', value: plan.notes }] : []),
        ]}
      />
      <h2 className="tsec">بنود الخطة</h2>
      <table className="ptb">
        <thead>
          <tr>
            <th>#</th><th>البند</th><th>النوع</th><th>المقدار المستهدف</th><th>التكرار</th><th>إلزامي</th>
          </tr>
        </thead>
        <tbody>
          {plan.rows.map((r, i) => (
            <tr key={r.id}>
              <td className="tabular-nums">{i + 1}</td>
              <td>{r.title}</td>
              <td>{PLAN_TEMPLATE_KIND_LABELS[r.kind] ?? r.kind}</td>
              <td>{r.target ?? '—'}</td>
              <td>{PLAN_FREQUENCY_LABELS[r.frequency] ?? r.frequency}</td>
              <td>{r.required ? 'نعم' : 'لا'}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {cfg.trackingGrid ? (
        <>
          <h2 className="tsec">جدول المتابعة الدوري</h2>
          <p className="thint">يُعبَّأ في كل جلسة متابعة — الأعمدة المطلوبة معلّمة بنجمة *</p>
          <table className="ptb">
            <thead>
              <tr>
                <th>التاريخ</th>
                {plan.columns.map((c) => <th key={c.id}>{c.label}{c.required ? ' *' : ''}</th>)}
                <th>ملاحظة</th>
                <th>توقيع {cfg.signatureLabel}</th>
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: cfg.trackingRows }).map((_, i) => (
                <tr key={i}>
                  <td>&nbsp;</td>
                  {plan.columns.map((c) => <td key={c.id}>&nbsp;</td>)}
                  <td>&nbsp;</td>
                  <td>&nbsp;</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : null}

      <SignRow labels={[cfg.signatureLabel, 'ولي الأمر']} />
      <PrintFooter
        left={idn.footerText || 'صدرت هذه الخطة من منصة دُرِّي لإدارة مراكز تحفيظ القرآن الكريم'}
        right={`تاريخ الطباعة: ${dateAr(new Date())}${sheetNo && sheetsCount ? ` · ورقة ${sheetNo}/${sheetsCount}` : ''}`}
      />
    </article>
  );
}
