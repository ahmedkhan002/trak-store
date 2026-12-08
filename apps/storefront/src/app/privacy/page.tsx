import React from 'react';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description: 'Privacy notice for the TRAK portfolio storefront.',
  alternates: { canonical: '/privacy' },
};

export default function PrivacyPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 md:px-8 py-14 space-y-6 text-sm text-[#575A63] leading-relaxed">
      <h1 className="font-display text-3xl font-bold text-[#0E0F12]">Privacy Notice (Demo)</h1>
      <p>
        TRAK is a portfolio engineering project. Any names, email addresses, Pakistani phone numbers, or sample orders entered during testing are stored solely for demonstration and are periodically cleared by the automated demo reset script.
      </p>
      <p>
        Passwords are hashed with Argon2id, refresh tokens remain inside HttpOnly cookies, and real payment card numbers are never requested or stored.
      </p>
    </div>
  );
}
