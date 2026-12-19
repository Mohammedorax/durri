import type { Metadata } from 'next';
import { PublicPage } from '@/components/public-shell';
import { TermsContent } from '@/components/public-content';

export const metadata: Metadata = {
  title: 'Terms of Use — Durri',
  description: 'Terms governing the use of the Durri platform for Quran memorization centers: accounts, acceptable use, responsibilities, ownership and liability.',
  alternates: { canonical: '/en/terms', languages: { ar: '/terms', en: '/en/terms' } },
};

export default function TermsPageEn() {
  return (
    <PublicPage
      lang="en"
      altHref="/terms"
      eyebrow="Terms of Use"
      title="Fair terms that protect rights and set clear rules"
      lead="These Terms set out the rules for using the Durri platform, the responsibilities of users and educational entities, ownership rights, liability limits and termination."
    >
      <TermsContent lang="en" />
    </PublicPage>
  );
}
