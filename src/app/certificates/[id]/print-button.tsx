'use client';

// أزرار الطباعة: تفاعل متصفح فقط — الصفحة نفسها خادمية للطباعة الرسمية
import Link from 'next/link';

export function PrintButton() {
  return (
    <div className="fixed top-4 left-4 z-50 flex gap-2 print:hidden" dir="rtl">
      <button
        type="button"
        onClick={() => window.print()}
        className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white shadow-lg hover:bg-brand-strong"
      >
        طباعة الشهادة
      </button>
      {/* رجوع إلى قائمة الشهادات: الصفحة بلا هيكل التطبيق فلا تنقل فيها إلا هذا الرابط */}
      <Link
        href="/#/certificates"
        className="rounded-lg bg-background border px-4 py-2 text-sm font-medium shadow-lg hover:bg-muted"
      >
        رجوع إلى الشهادات
      </Link>
    </div>
  );
}
