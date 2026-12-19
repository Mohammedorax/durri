'use client';

// أزرار الطباعة المشتركة لكل صفحات الطباعة الرسمية — تفاعل متصفح فقط
import Link from 'next/link';

export function PrintButton({ backHref, backLabel }: { backHref: string; backLabel: string }) {
  return (
    <div className="fixed top-4 left-4 z-50 flex gap-2 print:hidden" dir="rtl">
      <button
        type="button"
        onClick={() => window.print()}
        className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white shadow-lg hover:bg-brand-strong"
      >
        طباعة
      </button>
      {/* الصفحات الخادمية بلا هيكل التطبيق — هذا الرابط هو التنقل الوحيد منها */}
      <Link
        href={backHref}
        className="rounded-lg bg-background border px-4 py-2 text-sm font-medium shadow-lg hover:bg-muted"
      >
        {backLabel}
      </Link>
    </div>
  );
}
