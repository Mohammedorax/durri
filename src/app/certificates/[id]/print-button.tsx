'use client';

// زر طباعة الشهادة: يطبع الصفحة الحالية ويعود لقائمة الشهادات — يتبع لغة المستند (RTL/LTR)
import Link from 'next/link';

export function PrintButton({ backHref = '/#/certificates', backLabel = 'العودة إلى قائمة الشهادات', lang = 'ar' }: {
  backHref?: string;
  backLabel?: string;
  lang?: 'ar' | 'en';
}) {
  const en = lang === 'en';
  return (
    <div className="fixed top-4 start-4 z-50 flex gap-2 print:hidden" dir={en ? 'ltr' : 'rtl'}>
      <button
        type="button"
        onClick={() => window.print()}
        className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white shadow-lg hover:bg-brand-strong"
      >
        {en ? 'Print certificate' : 'طباعة الشهادة'}
      </button>
      {/* زر العودة للقائمة — يُخفى عند الطباعة لأنه ليس جزءاً من المستند */}
      <Link
        href={backHref}
        className="rounded-lg bg-background border px-4 py-2 text-sm font-medium shadow-lg hover:bg-muted"
      >
        {backLabel}
      </Link>
    </div>
  );
}
