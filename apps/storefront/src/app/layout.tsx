import React from 'react';
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { JetBrains_Mono, Outfit, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import { AnalyticsScript } from '@/components/AnalyticsScript';
import { GlobalOverlays } from '@/components/GlobalOverlays';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import { StoreProvider } from '@/components/StoreProvider';
import { fetchCmsServer } from '@/lib/serverApi';

const outfit = Outfit({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-outfit',
  display: 'swap',
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-jakarta',
  display: 'swap',
});

const jetbrains = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-jetbrains',
  display: 'swap',
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
const disableMotion = process.env.NEXT_PUBLIC_DISABLE_MOTION === 'true';

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: 'TRAK — Editorial Footwear Exhibition & Storefront Pakistan',
    template: '%s | TRAK Footwear',
  },
  description:
    'Discover TRAK: story-driven architectural sneakers, runners, and atelier leather footwear with PKR pricing and tracked delivery across Pakistan (portfolio demo).',
  openGraph: {
    type: 'website',
    siteName: 'TRAK Footwear',
    title: 'TRAK — Editorial Footwear Exhibition',
    description:
      'Story-driven footwear exhibition engineered for Pakistani pavement. Portfolio demonstration store.',
    images: [{ url: '/images/editorial/hero-kinetic-asphalt.jpg', width: 1280, height: 720 }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'TRAK — Editorial Footwear Exhibition',
    description: 'Story-driven footwear exhibition and full-stack commerce showcase.',
  },
  alternates: {
    canonical: '/',
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [cms, reqHeaders] = await Promise.all([fetchCmsServer(), headers()]);
  const nonce = reqHeaders.get('x-nonce') || undefined;

  const orgJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'TRAK Footwear',
    url: siteUrl,
    logo: `${siteUrl}/images/editorial/hero-kinetic-asphalt.jpg`,
    description: 'Editorial footwear exhibition portfolio storefront.',
  };

  const siteJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'TRAK Footwear',
    url: siteUrl,
    potentialAction: {
      '@type': 'SearchAction',
      target: `${siteUrl}/search?q={search_term_string}`,
      'query-input': 'required name=search_term_string',
    },
  };

  return (
    <html
      lang="en"
      data-disable-motion={disableMotion ? 'true' : undefined}
      className={`${outfit.variable} ${jakarta.variable} ${jetbrains.variable}`}
    >
      <body className="min-h-screen flex flex-col">
        <a href="#main-content" className="skip-to-content">
          Skip to main content
        </a>
        <script
          type="application/ld+json"
          nonce={nonce}
          dangerouslySetInnerHTML={{
            __html: JSON.stringify([orgJsonLd, siteJsonLd]).replace(/</g, '\\u003c'),
          }}
        />
        <AnalyticsScript nonce={nonce} />
        <StoreProvider>
          <SiteHeader
            announcementText={cms.announcementText}
            announcementLink={cms.announcementLink}
          />
          <GlobalOverlays />
          <main id="main-content" tabIndex={-1} className="flex-1 outline-none">
            {children}
          </main>
          <SiteFooter />
        </StoreProvider>
      </body>
    </html>
  );
}
