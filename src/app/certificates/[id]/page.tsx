// صفحة طباعة الشهادة الرسمية — خادمية، بلا هيكل التطبيق، بورقة A4 عرضية
import { cookies } from 'next/headers';
import type { Metadata } from 'next';
import { getSessionContext } from '@/server/rbac';
import { STAFF_COOKIE } from '@/server/config';
import { getCertificateForPrint } from '@/server/modules/certificates';
import { resolvedPrintIdentity } from '@/server/modules/settings';
import { GRADE_LABELS, dateAr } from '@/lib/format';
import { printLang, pt, pickLabel, type PrintLang } from '@/server/print-lang';
import { PrintButton } from './print-button';

export const metadata: Metadata = { robots: { index: false, follow: false } };

const KIND_TITLES: Record<string, string> = {
  COMPLETION: 'شهادة إتمام حفظ القرآن الكريم',
  JUZ: 'شهادة إتمام أجزاء من القرآن الكريم',
  EXCELLENCE: 'شهادة تفوق وتميز',
  APPRECIATION: 'شهادة شكر وتقدير',
};

function certificateBody(lang: PrintLang, kind: string, name: string, juz: number | null): string {
  if (lang === 'en') {
    if (kind === 'COMPLETION') return `The center certifies that the student ${name} has completed the memorization of the entire Holy Quran with high quality. Congratulations on this great achievement.`;
    if (kind === 'JUZ') return `The center certifies that the student ${name} has completed the memorization of ${juz ? `${juz} ` : ''}part(s) of the Holy Quran with mastery. May Allah bless this effort.`;
    if (kind === 'EXCELLENCE') return `The center grants this certificate to the student ${name} in recognition of excellence and distinction in academic and behavioral conduct.`;
    return `The center grants this certificate to the student ${name} in appreciation of distinguished efforts and positive impact within the center.`;
  }
  if (kind === 'COMPLETION') return `تشهد إدارة المركز بأن الطالب ${name} قد أتمّ حفظ القرآن الكريم كاملًا بجودةٍ عالية، فمباركٌ له هذا الفوز العظيم، ولأهله الفرح به.`;
  if (kind === 'JUZ') return `تشهد إدارة المركز بأن الطالب ${name} قد أتمّ حفظ${juz ? ` ${juz} من` : ''} أجزاء القرآن الكريم متقنًا، نسأل الله أن يبارك فيه وبجهده.`;
  if (kind === 'EXCELLENCE') return `تمنح إدارة المركز هذه الشهادة للطالب ${name} تقديرًا لتفوقه وتميّزه في الجانب العلمي والسلوكي، ولما أظهره من اجتهادٍ والتزام.`;
  return `تمنح إدارة المركز هذه الشهادة للطالب ${name} شكرًا وتقديرًا لجهوده المتميزة، ولما له من أثرٍ طيب داخل المركز.`;
}

export default async function CertificatePrintPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ lang?: string }> }) {
  const { id } = await params;
  const lang: PrintLang = printLang((await searchParams).lang);
  const t = (ar: string, vars?: Record<string, string | number>) => pt(lang, ar, vars);
  // جلسة الموظفين عبر الكوكي — الصفحة ترفض المجيء بلا جلسة صالحة داخل النطاق
  const store = await cookies();
  const fakeReq = { cookies: { get: (n: string) => (n === STAFF_COOKIE ? { value: store.get(STAFF_COOKIE)?.value } : undefined) } } as never;
  const ctx = await getSessionContext(fakeReq);
  if (!ctx) {
    return <main lang={lang} dir={lang === 'en' ? 'ltr' : 'rtl'} className="p-10 text-center font-sans space-y-4"><p>{t('هذه الصفحة متاحة للمسجلين فقط — سجّل الدخول إلى المنصة ثم عد إلى الشهادة.')}</p><a href="/#/certificates" className="text-brand underline underline-offset-4">{t('العودة إلى المنصة')}</a></main>;
  }
  // الجلب وحده داخل try/catch (بلا JSX): أخطاء الرسم يلتقطها error boundary لا هذا الالتقاط
  let data: { cert: Awaited<ReturnType<typeof getCertificateForPrint>>; idn: Awaited<ReturnType<typeof resolvedPrintIdentity>> } | null = null;
  try {
    const cert = await getCertificateForPrint(ctx, id);
    // هوية الطباعة المحلولة لقسم الشهادات: شعار/خط/لون عام مع تجاوز خاص بالشهادات (certificatePrint)
    data = { cert, idn: await resolvedPrintIdentity(cert.complexId, 'certificatePrint') };
  } catch {
    data = null;
  }
  if (!data) {
    return <main lang={lang} dir={lang === 'en' ? 'ltr' : 'rtl'} className="p-10 text-center font-sans space-y-4"><p>{t('الشهادة غير موجودة أو خارج نطاقك.')}</p><a href="/#/certificates" className="text-brand underline underline-offset-4">{t('العودة إلى قائمة الشهادات')}</a></main>;
  }
  const { cert: c, idn } = data;
  const title = c.title ?? t(KIND_TITLES[c.kind] ?? c.kind);
  const body = certificateBody(lang, c.kind, c.student.name, c.juzCount);
  const grade = c.grade ? pickLabel(lang, GRADE_LABELS, c.grade) : null;
  const logoUrl = idn.showLogo ? idn.logoUrl : '';
  // الشهادة الملغاة تبقى قابلة للمعاينة لكن لا تُطبع نظيفة أبداً: علامة مائية على الورق نفسه
  const cancelled = Boolean(c.cancelledAt);
  return (
    <main lang={lang} dir={lang === 'en' ? 'ltr' : 'rtl'} className="cert-page">
      <PrintButton backHref="/#/certificates" backLabel={t('العودة إلى قائمة الشهادات')} lang={lang} />
      <style>{certCss(idn.font, idn.accent)}</style>
      <div className="cert-sheet">
        <div className="cert-frame">
          {cancelled ? <div className="cert-watermark" aria-hidden>{t('ملغاة')}</div> : null}
          <div className="cert-inner">
            <header>
              {logoUrl ? <img src={logoUrl} alt="" className="cert-logo" /> : null}
              <p className="org">{c.student.mosque.complex.name}</p>
              <p className="mosque">{c.student.mosque.name}</p>
              <h1 className="title">{title}</h1>
            </header>
            <p className="granted">{t('تُمنح هذه الشهادة إلى')}</p>
            <h2 className="student">{c.student.name}</h2>
            <p className="body">{body}</p>
            {grade ? <p className="grade">{t('التقدير:')} <b>{grade}</b></p> : null}
            {c.exam ? <p className="examref">{t('بالاستناد إلى الاختبار بتاريخ {v0}', { v0: dateAr(c.exam.date) })}</p> : null}
            <div className="signs">
              <div className="sign"><span>{t('معلم الحلقة')}</span><b>{c.student.halaqah?.teacher?.user.name ?? '—'}</b></div>
              <div className="sign seal" aria-hidden>✦</div>
              <div className="sign"><span>{t('مدير المجمع')}</span><b>____________</b></div>
            </div>
            <footer>
              <span>{t('الرقم التسلسلي: {v0}', { v0: c.serial })}</span>
              <span>{t('تاريخ الإصدار: {v0}', { v0: dateAr(c.issuedAt) })}</span>
            </footer>
            {idn.footerText ? <p className="cert-extra">{idn.footerText}</p> : null}
            {cancelled ? (
              <p className="cert-cancel-note">{t('هذه الشهادة أُلغيت بتاريخ {v0} ولا تُعتبر سارية', { v0: dateAr(c.cancelledAt) })}</p>
            ) : null}
          </div>
        </div>
      </div>
    </main>
  );
}

/** CSS الشهادة: الإطار الذهبي والعنوان يتبعان لون طباعة القسم إن ضُبط، والخط من هوية الطباعة المحلولة */
const certCss = (font: string, accent: string): string => {
  const gold = accent || '#b9892f';
  const titleColor = accent || '#0e5a44';
  return `
.cert-page{min-height:100vh;background:#efe8d8;display:flex;align-items:center;justify-content:center;padding:24px}
.cert-sheet{width:min(297mm,96vw)}
.cert-frame{position:relative;overflow:hidden;background:#fff;border:2px solid ${gold};border-radius:18px;padding:10px;box-shadow:0 24px 60px -30px rgba(0,0,0,.4)}
.cert-watermark{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;transform:rotate(-28deg);font-size:clamp(64px,14vw,150px);font-weight:700;letter-spacing:.25em;color:rgba(185,24,24,.16);pointer-events:none;z-index:2}
.cert-cancel-note{display:block;margin-top:12px;padding:5px 14px;border:1.5px dashed #b91c1c;border-radius:6px;font-size:13px;color:#b91c1c}
.cert-inner{border:6px double ${gold};border-radius:12px;padding:34px 44px;text-align:center;background:#fcf9f1}
.org{font-size:17px;font-weight:700;color:#1c1917}
.cert-logo{width:64px;height:64px;object-fit:contain;margin:0 auto 6px;display:block}
.mosque{font-size:13px;color:#6f6759;margin-top:2px}
.title{font-size:clamp(24px,4.2vw,40px);font-weight:700;color:${titleColor};margin:18px 0 6px}
.granted{color:#6f6759;font-size:14px}
.student{font-size:clamp(26px,4.6vw,44px);font-weight:700;color:#1c1917;margin:8px 0 14px}
.body{font-size:15.5px;line-height:2;color:#3f3a33;max-width:640px;margin:0 auto}
.grade{margin-top:12px;font-size:15px;color:#1c1917}
.examref{margin-top:6px;font-size:12.5px;color:#6f6759}
.signs{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-top:34px}
.sign span{display:block;font-size:12px;color:#6f6759}
.sign b{font-size:14px;color:#1c1917}
.sign.seal{width:54px;height:54px;border:2px solid ${gold};border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:22px;color:${gold}}
footer{display:flex;justify-content:space-between;border-top:1px solid #e0d7c2;margin-top:26px;padding-top:10px;font-size:11.5px;color:#6f6759}
.cert-extra{margin-top:8px;font-size:12px;color:#6f6759}
.cert-page,.cert-sheet,.cert-inner{font-family:${font}}
@font-face{font-family:'SA Hazm';font-style:normal;font-weight:400;font-display:swap;src:url('/fonts/SAHazm-Regular.ttf') format('truetype')}
@font-face{font-family:'SA Hazm';font-style:normal;font-weight:700;font-display:swap;src:url('/fonts/SAHazm-Bold.ttf') format('truetype')}
@media print{
  .cert-page{background:#fff;padding:0}
  .cert-sheet{width:100%}
  .cert-frame{border:none;box-shadow:none}
  @page{size:A4 landscape;margin:8mm}
  body{-webkit-print-color-adjust:exact;print-color-adjust:exact}
}
`;
};
