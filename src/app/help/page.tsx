import type { Metadata } from 'next';
import { PublicPage } from '@/components/public-shell';
import { HelpContent } from '@/components/public-content';

export const metadata: Metadata = {
  title: 'المساعدة ودليل البدء — دُرِّي',
  description: 'خطوات البدء السريع، استيراد CSV، الأدوار والنطاقات، بوابة أولياء الأمور، اللغة والاتجاه، والأسئلة الشائعة في منصة دُرِّي.',
  alternates: { canonical: '/help', languages: { ar: '/help', en: '/en/help' } },
};

export default function HelpPage() {
  return (
    <PublicPage
      lang="ar"
      altHref="/en/help"
      eyebrow="المساعدة ودليل البدء"
      title="من التهيئة إلى التقرير في خطوات واضحة"
      lead="دليل مختصر لتهيئة المنصة، واستيراد البيانات، وأدوار المستخدمين ونطاقاتهم، وبوابة أولياء الأمور، وإجابات الأسئلة المتكررة."
    >
      <HelpContent lang="ar" />
    </PublicPage>
  );
}
