// صفحة طباعة خطة طالب واحدة — خادمية بلا هيكل التطبيق، بنمط صفحة طباعة الشهادة
import type { Metadata } from 'next';
import { getPlan } from '@/server/modules/student-plans';
import { effectiveSettings, resolvedPrintIdentity, type ResolvedPrintIdentity } from '@/server/modules/settings';
import { LoginNotice, NotFoundNotice, paperCss, printContext } from '../../print-ui';
import { PrintButton } from '../../print-button';
import { PlanSheet, type PlanPrintCfg, type PlanSheetData } from '../plan-sheet';

export const metadata: Metadata = { robots: { index: false, follow: false } };

const DEFAULT_CFG: PlanPrintCfg = { title: 'خطة الحفظ والمراجعة', signatureLabel: 'معلم الحلقة', trackingGrid: true, trackingRows: 10 };

export default async function PlanPrintPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await printContext();
  if (!ctx) return <LoginNotice backHref="/#/student-plans" />;
  // الجلب داخل try — والعرض بعده خارجه: أخطاء العرض ليست من صيد try (قاعدة error-boundaries)
  let plan: PlanSheetData | null = null;
  let idn: ResolvedPrintIdentity | null = null;
  let cfg: PlanPrintCfg = DEFAULT_CFG;
  try {
    plan = (await getPlan(ctx, id)) as PlanSheetData;
    const [identity, cfgRaw] = await Promise.all([
      resolvedPrintIdentity(ctx.complexId, 'planPrint'),
      effectiveSettings('planPrint', ctx.complexId).catch(() => ({}) as Record<string, unknown>),
    ]);
    idn = identity;
    cfg = {
      title: String(cfgRaw.title || DEFAULT_CFG.title),
      signatureLabel: String(cfgRaw.signatureLabel || DEFAULT_CFG.signatureLabel),
      trackingGrid: cfgRaw.trackingGrid !== false,
      trackingRows: Math.min(30, Math.max(4, Number(cfgRaw.trackingRows) || DEFAULT_CFG.trackingRows)),
    };
  } catch {
    plan = null;
  }
  if (!plan || !idn) return <NotFoundNotice backHref="/#/student-plans" text="الخطة غير موجودة أو خارج نطاقك." />;
  return (
    <main>
      <PrintButton backHref="/#/student-plans" backLabel="رجوع إلى خطط الطلاب" />
      <style>{paperCss(idn.font, idn.accent)}</style>
      <PlanSheet plan={plan} idn={idn} cfg={cfg} />
    </main>
  );
}
