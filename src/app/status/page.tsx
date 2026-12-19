import type { Metadata } from 'next';
import { db } from '@/lib/db';
import { PublicPage } from '@/components/public-shell';

export const metadata: Metadata = {
  title: 'حالة الخدمة — دُرِّي',
  description: 'حالة تشغيل منصة دُرِّي واتصال قاعدة البيانات.',
};
export const dynamic = 'force-dynamic';

async function databaseOk(): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      db.$queryRaw`SELECT 1`,
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), 3500); }),
    ]);
    return true;
  } catch {
    return false;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export default async function StatusPage() {
  const dbOk = await databaseOk();
  const checkedAt = new Intl.DateTimeFormat('ar-SA', { dateStyle: 'full', timeStyle: 'medium', timeZone: 'Asia/Riyadh' }).format(new Date());
  const rows = [
    { name: 'واجهة المنصة والبوابة', ok: true, note: 'الاستضافة والخدمة الأساسية تعملان.' },
    { name: 'قاعدة البيانات', ok: dbOk, note: dbOk ? 'الاتصال بقاعدة البيانات يعمل.' : 'تعذّر الاتصال بقاعدة البيانات حالياً؛ بعض الشاشات قد لا تحمّل بياناتها.' },
  ];
  return (
    <PublicPage
      eyebrow="حالة الخدمة"
      title={dbOk ? 'جميع الأنظمة الأساسية تعمل' : 'خدمة قاعدة البيانات تحتاج إلى مراجعة'}
      lead="ملخص مباشر لحالة الخدمة عند فتح هذه الصفحة. إن واجهت مشكلة حاول تحديث الصفحة بعد قليل."
    >
      <div className="grid gap-3 sm:grid-cols-2" role="list" aria-label="مكوّنات الخدمة">
        {rows.map((r) => (
          <div key={r.name} role="listitem" className="rounded-2xl border border-white/10 bg-white/[0.05] p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-white">{r.name}</span>
              <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${r.ok ? 'bg-brand/15 text-brand' : 'bg-destructive/15 text-destructive'}`}>
                <span aria-hidden className={`size-2 rounded-full ${r.ok ? 'bg-brand' : 'bg-destructive'}`} />
                {r.ok ? 'تعمل' : 'متأثرة'}
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-white/65">{r.note}</p>
          </div>
        ))}
      </div>
      <p className="text-xs text-white/50">آخر فحص: {checkedAt} (بتوقيت الرياض). لتفاصيل أكثر عن الأمان والخصوصية راجع <a href="/privacy">سياسة الخصوصية</a>.</p>
    </PublicPage>
  );
}
