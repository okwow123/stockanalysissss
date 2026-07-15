import type { Metadata } from 'next';

// Root layout is required by Next.js, but next-intl renders the real <html>
// in app/[locale]/layout.tsx. We return children only to avoid double <html>.
export const metadata: Metadata = {
  title: {
    default: 'AI Stock Analyst',
    template: '%s · AI Stock Analyst',
  },
  description:
    'AI-powered equity research reports for global stocks. Multi-language support.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
