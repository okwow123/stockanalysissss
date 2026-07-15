import { notFound } from 'next/navigation';
import { setRequestLocale, getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { findAnalysis } from '@/lib/supabase';
import { ReportCard } from '@/components/ReportCard';
import { AnalysisTrigger } from '@/components/AnalysisTrigger';
import { SiteHeader } from '@/components/SiteHeader';
import { buttonVariants } from '@/components/ui/button-variants';
import { cn } from '@/lib/utils';
import { normalizeSymbol } from '@/lib/utils';
import { locales, type Locale } from '@/i18n/config';

interface PageProps {
  params: Promise<{ locale: string; symbol: string }>;
}

export default async function AnalysisPage({ params }: PageProps) {
  const { locale, symbol: rawSymbol } = await params;
  if (!(locales as readonly string[]).includes(locale)) notFound();

  const symbol = normalizeSymbol(rawSymbol);
  if (!/^[A-Z0-9]{1,20}$/.test(symbol)) notFound();

  setRequestLocale(locale);
  const t = await getTranslations();

  // Try cache first — fastest path
  let cached = null;
  try {
    cached = await findAnalysis(symbol, locale as Locale);
  } catch (err) {
    console.error('[analysis] DB read failed:', err);
    // Fall through to client-side trigger
  }

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="container flex-1 py-8 sm:py-10">
        <div className="mx-auto max-w-3xl">
          <Link
            href={`/${locale}`}
            className={cn(
              buttonVariants({ variant: 'ghost', size: 'sm' }),
              'mb-6 -ml-2',
            )}
          >
            <ArrowLeft className="h-4 w-4" />
            {t('common.back')}
          </Link>

          {cached ? (
            <ReportCard row={cached} locale={locale as Locale} />
          ) : (
            <AnalysisTrigger symbol={symbol} locale={locale as Locale} />
          )}
        </div>
      </main>
      <footer className="border-t py-6">
        <div className="container text-center text-xs text-muted-foreground">
          {t('common.disclaimer')}
        </div>
      </footer>
    </div>
  );
}
