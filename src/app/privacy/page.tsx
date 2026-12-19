import type { Metadata } from 'next';
import { PublicPage } from '@/components/public-shell';
import { PrivacyContent } from '@/components/public-content';

export const metadata: Metadata = {
  title: 'سياسة الخصوصية — دُرِّي',
  description: 'كيف تجمع منصة دُرِّي بيانات مراكز تحفيظ القرآن وتحفظها وتستخدمها وتحميها، وحقوق أصحاب البيانات.',
  alternates: { canonical: '/privacy', languages: { ar: '/privacy', en: '/en/privacy' } },
};

export default function PrivacyPage() {
  return (
    <PublicPage
      lang="ar"
      altHref="/en/privacy"
      eyebrow="سياسة الخصوصية"
      title="بياناتكم أمانة، وسياسة الخصوصية واضحة"
      lead="توضّح هذه السياسة أي بيانات تعالجها منصة دُرِّي عند إدارة مراكز تحفيظ القرآن الكريم، وكيف نستخدمها ونحميها ونحفظها، وحقوق أصحاب البيانات."
    >
      <PrivacyContent lang="ar" />
    </PublicPage>
  );
}
