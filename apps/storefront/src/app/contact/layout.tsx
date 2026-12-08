import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Contact TRAK Studio',
  description:
    'Get in touch with the TRAK Footwear Karachi design studio for sizing help, portfolio feedback, or simulated order inquiries.',
  alternates: { canonical: '/contact' },
};

export default function ContactLayout({ children }: { children: React.ReactNode }) {
  return children;
}
