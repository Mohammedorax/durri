import type { Metadata } from 'next';
import { PublicPage } from '@/components/public-shell';
import { PrivacyContent } from '@/components/public-content';

export const metadata: Metadata = {
  title: 'Privacy Policy — Durri',
  description: 'How the Durri platform processes, protects, retains and shares data for Quran memorization centers, and the rights of data subjects.',
  alternates: { canonical: '/en/privacy', languages: { ar: '/privacy', en: '/en/privacy' } },
};

export default function PrivacyPageEn() {
  return (
    <PublicPage
      lang="en"
      altHref="/privacy"
      eyebrow="Privacy Policy"
      title="Your data is a trust — and our Privacy Policy is clear"
      lead="This Policy explains what data the Durri platform processes when managing Quran memorization centers, how we use, protect and retain it, and the rights of data subjects."
    >
      <PrivacyContent lang="en" />
    </PublicPage>
  );
}
