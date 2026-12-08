import React from 'react';
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { Accordion } from '@/components/ui/Accordion';
import { fetchCmsServer } from '@/lib/serverApi';

export const metadata: Metadata = {
  title: 'Frequently Asked Questions',
  description: 'Answers about TRAK sizing, Pakistani PKR delivery rates, simulated demo payments, and return policy.',
  alternates: { canonical: '/faq' },
};

export const revalidate = 60;

export default async function FaqPage() {
  const [cms, reqHeaders] = await Promise.all([fetchCmsServer(), headers()]);
  const nonce = reqHeaders.get('x-nonce') || undefined;

  const faqJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: cms.faqs.map((f) => ({
      '@type': 'Question',
      name: f.question,
      acceptedAnswer: { '@type': 'Answer', text: f.answer },
    })),
  };

  const accordionItems = cms.faqs.map((item, idx) => ({
    id: `faq-${idx}`,
    kicker: item.category,
    question: item.question,
    answer: item.answer,
  }));

  return (
    <div className="max-w-3xl mx-auto px-4 md:px-8 py-14 space-y-10">
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(faqJsonLd).replace(/</g, '\\u003c'),
        }}
      />
      <div className="border-b border-black/10 pb-6">
        <p className="text-xs font-medium text-[#575A63]">Support Ledger</p>
        <h1 className="font-display text-3xl md:text-4xl font-bold mt-1">
          Frequently Asked Questions
        </h1>
      </div>

      <Accordion items={accordionItems} defaultOpenIds={['faq-0']} allowMultiple />
    </div>
  );
}
