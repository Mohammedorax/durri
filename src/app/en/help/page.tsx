import type { Metadata } from 'next';
import { PublicPage } from '@/components/public-shell';
import { HelpContent } from '@/components/public-content';

export const metadata: Metadata = {
  title: 'Help & Getting Started — Durri',
  description: 'Quick start steps, CSV import, roles and scopes, guardian portal, language and direction, and frequently asked questions for the Durri platform.',
  alternates: { canonical: '/en/help', languages: { ar: '/help', en: '/en/help' } },
};

export default function HelpPageEn() {
  return (
    <PublicPage
      lang="en"
      altHref="/help"
      eyebrow="Help & Getting Started"
      title="From setup to reporting in clear steps"
      lead="A concise guide to setting up the platform, importing data, user roles and scopes, the guardian portal and frequently asked questions."
    >
      <HelpContent lang="en" />
    </PublicPage>
  );
}
