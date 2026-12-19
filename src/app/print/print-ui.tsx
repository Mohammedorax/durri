// مكوّنات الطباعة الرسمية المشتركة: جلسة الطباعة، الترويسة الموحدة (شعار/اسم/خط/لون)، الورقة A4
// كل صفحات الطباعة (الخطط/الشهادات/كشوف النتائج) ترث الهوية نفسها: identity العام مع تجاوز القسم
import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
import { getSessionContext, type AuthContext } from '@/server/rbac';
import { STAFF_COOKIE } from '@/server/config';

/** جلسة الموظفين عبر الكوكي — صفحات الطباعة ترفض المجيء بلا جلسة صالحة */
export async function printContext(): Promise<AuthContext | null> {
  const store = await cookies();
  const fakeReq = {
    cookies: {
      get: (n: string) => (n === STAFF_COOKIE ? { value: store.get(STAFF_COOKIE)?.value } : undefined),
    },
  } as never;
  return getSessionContext(fakeReq);
}

export function LoginNotice({ backHref, lang = 'ar' }: { backHref: string; lang?: 'ar' | 'en' }) {
  const en = lang === 'en';
  return (
    <main lang={lang} dir={en ? 'ltr' : 'rtl'} className="p-10 text-center font-sans space-y-4">
      <p>{en ? 'This page is available to signed-in users only — sign in to the platform, then return to it.' : 'هذه الصفحة متاحة للمسجلين فقط — سجّل الدخول إلى المنصة ثم عد إليها.'}</p>
      <a href={backHref} className="text-brand underline underline-offset-4">{en ? 'Back to the platform' : 'العودة إلى المنصة'}</a>
    </main>
  );
}

export function NotFoundNotice({ backHref, text, lang = 'ar' }: { backHref: string; text: string; lang?: 'ar' | 'en' }) {
  const en = lang === 'en';
  return (
    <main lang={lang} dir={en ? 'ltr' : 'rtl'} className="p-10 text-center font-sans space-y-4">
      <p>{text}</p>
      <a href={backHref} className="text-brand underline underline-offset-4">{en ? 'Back to the platform' : 'العودة إلى المنصة'}</a>
    </main>
  );
}

/** ورقة A4 موحدة: الخط واللون من هوية الطباعة المحلولة، والفصل التلقائي بين الأوراق عند الطباعة */
export function paperCss(font: string, accent: string, lang: 'ar' | 'en' = 'ar'): string {
  return `
:root{--pf:${font};--pa:${accent || '#0e5a44'}}
*{box-sizing:border-box}
html{direction:${lang === 'en' ? 'ltr' : 'rtl'}}
body{margin:0;background:#f1f0ee;font-family:var(--pf);color:#1c1917}
.sheet{width:210mm;min-height:296mm;margin:14px auto;padding:12mm 11mm;background:#fff;box-shadow:0 12px 34px -20px rgba(0,0,0,.4);page-break-after:always}
.sheet:last-of-type{page-break-after:auto}
.phd{display:flex;align-items:center;gap:14px;border-bottom:2.5px solid var(--pa);padding-bottom:10px}
.phd img{width:70px;height:70px;object-fit:contain}
.phd .org{font-size:17px;font-weight:700;margin:0}
.phd .sub{font-size:12.5px;color:#6f6759;margin:2px 0 0}
.phd .ttl{font-size:20px;font-weight:700;color:var(--pa);margin:6px 0 0}
.pinfo{display:grid;grid-template-columns:repeat(2,1fr);border:1px solid #d6d5d2;border-radius:8px;margin:14px 0;overflow:hidden}
.pinfo>div{padding:7px 12px;border-bottom:1px solid #e7e6e3;font-size:13px}
.pinfo>div:nth-child(odd){border-inline-end:1px solid #e7e6e3}
.pinfo span{color:#6f6759;font-size:11.5px;display:block}
.pinfo b{font-size:14px}
table.ptb{width:100%;border-collapse:collapse;font-size:13px}
.ptb th{background:#f0efe9;background:color-mix(in srgb,var(--pa) 10%,#fff);border:1px solid #d6d5d2;padding:7px 9px;font-size:12.5px}
.ptb td{border:1px solid #d6d5d2;padding:6px 9px}
.ptb tbody tr:nth-child(even){background:#fafaf8}
.tsec{margin:16px 0 8px;font-size:14px;font-weight:700;color:var(--pa)}
.thint{margin:-4px 0 8px;font-size:11.5px;color:#6f6759}
.sigrow{display:flex;justify-content:space-between;gap:20px;margin-top:34px}
.sigrow>div{flex:1;text-align:center}
.sigrow span{display:block;font-size:12px;color:#6f6759;margin-bottom:26px}
.sigrow i{display:block;border-top:1.5px solid #9a938a;font-style:normal;padding-top:4px;font-size:12px;color:#6f6759}
.pft{display:flex;justify-content:space-between;gap:12px;border-top:1px solid #d6d5d2;margin-top:18px;padding-top:8px;font-size:11px;color:#6f6759}
@media print{
  body{background:#fff}
  .sheet{margin:0 auto;box-shadow:none;width:100%;min-height:auto}
  @page{size:A4 portrait;margin:0}
  body{-webkit-print-color-adjust:exact;print-color-adjust:exact}
}
`;
}

/** ترويسة الهوية الرسمية: الشعار + اسم المنظمة + سطر ثانٍ + عنوان المستند */
export function PrintHeader({ org, title, subtitle, logoUrl }: { org: string; title: string; subtitle?: string; logoUrl?: string }) {
  return (
    <header className="phd">
      {logoUrl ? <img src={logoUrl} alt="" /> : null}
      <div>
        <p className="org">{org}</p>
        {subtitle ? <p className="sub">{subtitle}</p> : null}
        <h1 className="ttl">{title}</h1>
      </div>
    </header>
  );
}

export function PrintFooter({ left, right }: { left: string; right?: string }) {
  return (
    <footer className="pft">
      <span>{left}</span>
      {right ? <span>{right}</span> : null}
    </footer>
  );
}

/** صفوف التوقيعات الرسمية أسفل المستند */
export function SignRow({ labels }: { labels: string[] }) {
  return (
    <div className="sigrow">
      {labels.map((l) => (
        <div key={l}>
          <span>{l}</span>
          <i>&nbsp;</i>
        </div>
      ))}
    </div>
  );
}

/** شبكة معلومات ثنائية الأعمدة (الطالب/الحلقة/الفترة...) */
export function InfoGrid({ items }: { items: { label: string; value: ReactNode }[] }) {
  return (
    <div className="pinfo">
      {items.map((it) => (
        <div key={it.label}>
          <span>{it.label}</span>
          <b>{it.value ?? '—'}</b>
        </div>
      ))}
    </div>
  );
}
