import type { Metadata } from 'next';
import { PublicPage } from '@/components/public-shell';
import { StatusContent } from '@/components/public-content';
import { databaseOk } from '@/server/health';

export const metadata: Metadata = {
  title: 'Service Status — Durri',
  description: 'Operating status of the Durri platform and its database connection.',
  alternates: { canonical: '/en/status', languages: { ar: '/status', en: '/en/status' } },
};
export const dynamic = 'force-dynamic';

export default async function StatusPageEn() {
  const dbOk = await databaseOk();
  const checkedAt = new Intl.DateTimeFormat('en-GB', { dateStyle: 'full', timeStyle: 'medium', timeZone: 'Asia/Riyadh' }).format(new Date());
  return (
    <PublicPage
      lang="en"
      altHref="/status"
      eyebrow="Service Status"
      title={dbOk ? 'All core systems are operational' : 'Database service needs attention'}
      lead="A live summary of service status when this page is opened. If you encounter an issue, try refreshing the page shortly."
    >
      <StatusContent lang="en" dbOk={dbOk} checkedAt={checkedAt} />
    </PublicPage>
  );
}
