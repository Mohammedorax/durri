// صفحة طباعة خطة طالب واحدة — خادمية بلا هيكل التطبيق، بنمط صفحة طباعة الشهادة
import type { Metadata } from 'next';
import { getPlan } from '@/server/modules/student-plans';
import { effectiveSettings, resolvedPrintIdentity, type ResolvedPrintIdentity } from '@/server/modules/settings';
import { printLang, pt, type PrintLang } from '@/server/print-lang';
import { LoginNotice, NotFoundNotice, paperCss, printContext } from '../../print-ui';
import { PrintButton } from '../../print-button';
import { PlanSheet, type PlanPrintCfg, type PlanSheetData } from '../plan-sheet';

export const metadata: Metadata = { robots: { index: false, follow: false } };

const DEFAULT_TITLE = 'خطة الحفظ والمراجعة';
const DEFAULT_SIGNATURE = 'معلم الحلقة';

export default async function PlanPrintPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ lang?: string }> }) {
  const { id } = await params;
  const lang: PrintLang = printLang((await searchParams).lang);
  const t = (ar: string, vars?: Record<string, string | number>) => pt(lang, ar, vars);
  const ctx = await printContext();
  if (!ctx) return <LoginNotice backHref="/#/student-plans" lang={lang} />;
  // الجلب داخل try — والعرض بعده خارجه: أخطاء العرض ليست من صيد try (قاعدة error-boundaries)
  let plan: PlanSheetData | null = null;
  let idn: ResolvedPrintIdentity | null = null;
  let cfg: PlanPrintCfg = { title: t(DEFAULT_TITLE), signatureLabel: t(DEFAULT_SIGNATURE), trackingGrid: true, trackingRows: 10 };
  try {
    plan = (await getPlan(ctx, id)) as PlanSheetData;
    const [identity, cfgRaw] = await Promise.all([
      resolvedPrintIdentity(ctx.complexId, 'planPrint'),
      effectiveSettings('planPrint', ctx.complexId).catch(() => ({}) as Record<string, unknown>),
    ]);
    idn = identity;
    cfg = {
      title: cfgRaw.title ? String(cfgRaw.title) : t(DEFAULT_TITLE),
      signatureLabel: cfgRaw.signatureLabel ? String(cfgRaw.signatureLabel) : t(DEFAULT_SIGNATURE),
      trackingGrid: cfgRaw.trackingGrid !== false,
      trackingRows: Math.min(30, Math.max(4, Number(cfgRaw.trackingRows) || 10)),
    };
  } catch {
    plan = null;
  }
  if (!plan || !idn) return <NotFoundNotice backHref="/#/student-plans" text={t('الخطة غير موجودة أو خارج نطاقك.')} lang={lang} />;
  return (
    <main lang={lang} dir={lang === 'en' ? 'ltr' : 'rtl'}>
      <PrintButton backHref="/#/student-plans" backLabel={t('رجوع إلى خطط الطلاب')} lang={lang} />
      <style>{paperCss(idn.font, idn.accent, lang)}</style>
      <PlanSheet plan={plan} idn={idn} cfg={cfg} lang={lang} />
    </main>
  );
}
