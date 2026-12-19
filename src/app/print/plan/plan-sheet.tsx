// ورقة خطة الطالب القابلة للطباعة — مشتركة بين طباعة الخطة الواحدة وتوزيع خطط الحلقة
import { PLAN_FREQUENCY_LABELS, PLAN_TEMPLATE_KIND_LABELS, dateAr } from '@/lib/format';
import type { ResolvedPrintIdentity } from '@/server/modules/settings';
import { pt, pickLabel, type PrintLang } from '@/server/print-lang';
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

export function PlanSheet({ plan, idn, cfg, sheetNo, sheetsCount, lang = 'ar' }: {
  plan: PlanSheetData;
  idn: ResolvedPrintIdentity;
  cfg: PlanPrintCfg;
  sheetNo?: number;
  sheetsCount?: number;
  lang?: PrintLang;
}) {
  const t = (ar: string, vars?: Record<string, string | number>) => pt(lang, ar, vars);
  return (
    <article className="sheet" aria-label={t('خطة {v0}', { v0: plan.student.name })}>
      <PrintHeader
        org={idn.headerText || idn.orgName}
        title={cfg.title}
        subtitle={plan.templateName}
        logoUrl={idn.showLogo ? idn.logoUrl : undefined}
      />
      <InfoGrid
        items={[
          { label: t('الطالب'), value: plan.student.name },
          { label: t('رقم الطالب'), value: <span dir="ltr">{plan.student.studentCode}</span> },
          { label: t('الحلقة'), value: plan.student.halaqah?.name ?? '—' },
          { label: t('فترة الخطة'), value: `${dateAr(plan.startDate)}${plan.endDate ? ` ← ${dateAr(plan.endDate)}` : ''}` },
          ...(plan.notes ? [{ label: t('توجيهات الخطة'), value: plan.notes }] : []),
        ]}
      />
      <h2 className="tsec">{t('بنود الخطة')}</h2>
      <table className="ptb">
        <thead>
          <tr>
            <th>#</th><th>{t('البند')}</th><th>{t('النوع')}</th><th>{t('المقدار المستهدف')}</th><th>{t('التكرار')}</th><th>{t('إلزامي')}</th>
          </tr>
        </thead>
        <tbody>
          {plan.rows.map((r, i) => (
            <tr key={r.id}>
              <td className="tabular-nums">{i + 1}</td>
              <td>{r.title}</td>
              <td>{pickLabel(lang, PLAN_TEMPLATE_KIND_LABELS, r.kind)}</td>
              <td>{r.target ?? '—'}</td>
              <td>{pickLabel(lang, PLAN_FREQUENCY_LABELS, r.frequency)}</td>
              <td>{r.required ? t('نعم') : t('لا')}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {cfg.trackingGrid ? (
        <>
          <h2 className="tsec">{t('جدول المتابعة الدوري')}</h2>
          <p className="thint">{t('يُعبَّأ في كل جلسة متابعة — الأعمدة المطلوبة معلّمة بنجمة *')}</p>
          <table className="ptb">
            <thead>
              <tr>
                <th>{t('التاريخ')}</th>
                {plan.columns.map((c) => <th key={c.id}>{c.label}{c.required ? ' *' : ''}</th>)}
                <th>{t('ملاحظة')}</th>
                <th>{t('توقيع {v0}', { v0: cfg.signatureLabel })}</th>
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

      <SignRow labels={[cfg.signatureLabel, t('ولي الأمر')]} />
      <PrintFooter
        left={idn.footerText || t('صدرت هذه الخطة من منصة دُرِّي لإدارة مراكز تحفيظ القرآن الكريم')}
        right={`${t('تاريخ الطباعة: {v0}', { v0: dateAr(new Date()) })}${sheetNo && sheetsCount ? t(' · ورقة {v0}/{v1}', { v0: sheetNo, v1: sheetsCount }) : ''}`}
      />
    </article>
  );
}
