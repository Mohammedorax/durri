import type { Metadata } from 'next';
import { PublicPage } from '@/components/public-shell';
import { StatusContent } from '@/components/public-content';
import { databaseOk } from '@/server/health';

export const metadata: Metadata = {
  title: 'حالة الخدمة — دُرِّي',
  description: 'حالة تشغيل منصة دُرِّي واتصال قاعدة البيانات.',
  alternates: { canonical: '/status', languages: { ar: '/status', en: '/en/status' } },
};
export const dynamic = 'force-dynamic';

export default async function StatusPage() {
  const dbOk = await databaseOk();
  const checkedAt = new Intl.DateTimeFormat('ar-SA', { dateStyle: 'full', timeStyle: 'medium', timeZone: 'Asia/Riyadh' }).format(new Date());
  return (
    <PublicPage
      lang="ar"
      altHref="/en/status"
      eyebrow="حالة الخدمة"
      title={dbOk ? 'جميع الأنظمة الأساسية تعمل' : 'خدمة قاعدة البيانات تحتاج إلى مراجعة'}
      lead="ملخص مباشر لحالة الخدمة عند فتح هذه الصفحة. إن واجهت مشكلة حاول تحديث الصفحة بعد قليل."
    >
      <StatusContent lang="ar" dbOk={dbOk} checkedAt={checkedAt} />
    </PublicPage>
  );
}
