import { setRequestLocale, getTranslations } from 'next-intl/server';
import { StockSearch } from '@/components/StockSearch';
import { RecentAnalyses } from '@/components/RecentAnalyses';
import { SiteHeader } from '@/components/SiteHeader';
import { locales, type Locale } from '@/i18n/config';

export default async function HomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!(locales as readonly string[]).includes(locale)) return null;
  setRequestLocale(locale);

  const t = await getTranslations();

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="container flex-1 py-8 sm:py-12">
        <section className="mx-auto flex max-w-2xl flex-col items-center gap-6 text-center">
          <div className="space-y-2">
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl md:text-5xl">
              {t('home.heroTitle')}
            </h1>
            <p className="text-base text-muted-foreground sm:text-lg">
              {t('home.heroSubtitle')}
            </p>
          </div>
          <div className="w-full">
            <StockSearch />
          </div>
        </section>

        <section className="mx-auto mt-12 max-w-2xl">
          <RecentAnalyses locale={locale as Locale} limit={8} />
        </section>
      </main>
      <footer className="border-t py-6">
        <div className="container text-center text-xs text-muted-foreground">
          {t('common.disclaimer')}
        </div>
      </footer>
    </div>
  );
}
