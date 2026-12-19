import type { Metadata } from 'next';
import { PublicPage } from '@/components/public-shell';
import { TermsContent } from '@/components/public-content';

export const metadata: Metadata = {
  title: 'شروط الاستخدام — دُرِّي',
  description: 'الشروط المنظّمة لاستخدام منصة دُرِّي لإدارة مراكز تحفيظ القرآن الكريم: الحسابات، الاستخدام المقبول، المسؤوليات، الملكية وحدود المسؤولية.',
  alternates: { canonical: '/terms', languages: { ar: '/terms', en: '/en/terms' } },
};

export default function TermsPage() {
  return (
    <PublicPage
      lang="ar"
      altHref="/en/terms"
      eyebrow="شروط الاستخدام"
      title="شروطٌ عادلة تحفظ الحقوق وتنظّم الاستخدام"
      lead="تحدد هذه الشروط قواعد استخدام منصة دُرِّي ومسؤوليات المستخدمين والجهات التعليمية، وحقوق الملكية وحدود المسؤولية وآليات إنهاء الخدمة."
    >
      <TermsContent lang="ar" />
    </PublicPage>
  );
}
