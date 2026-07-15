import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';
import { TrendingUp } from 'lucide-react';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import type { Locale } from '@/i18n/config';

export async function SiteHeader() {
  const t = await getTranslations();
  const locale = (await getLocale()) as Locale;

  return (
    <header className="sticky top-0 z-40 w-full border-b bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container flex h-14 items-center justify-between">
        <Link
          href={`/${locale}`}
          className="flex items-center gap-2 font-semibold"
        >
          <TrendingUp className="h-5 w-5 text-primary" aria-hidden />
          <span>{t('common.appName')}</span>
        </Link>
        <LanguageSwitcher />
      </div>
    </header>
  );
}
