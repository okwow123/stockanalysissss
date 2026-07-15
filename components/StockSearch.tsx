'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { Search, Loader2 } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { resolveToSymbol } from '@/lib/stock-search';
import { normalizeSymbol } from '@/lib/utils';
import type { Locale } from '@/i18n/config';

interface StockSearchProps {
  defaultValue?: string;
}

export function StockSearch({ defaultValue = '' }: StockSearchProps) {
  const router = useRouter();
  const locale = useLocale() as Locale;
  const t = useTranslations();
  const [value, setValue] = useState(defaultValue);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = value.trim();
    if (!trimmed) {
      setError(t('errors.emptySymbol'));
      return;
    }
    // Resolve the input — accept tickers, English names, or Korean names
    const resolved = resolveToSymbol(trimmed);
    const ticker = resolved.matched ? resolved.ticker : normalizeSymbol(trimmed);
    if (!/^[A-Z0-9]{1,20}$/.test(ticker)) {
      setError(t('errors.invalidSymbol'));
      return;
    }
    setError(null);
    startTransition(() => {
      router.push(`/${locale}/analysis/${ticker}`);
    });
  }

  return (
    <form onSubmit={onSubmit} className="w-full">
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              if (error) setError(null);
            }}
            placeholder={t('common.placeholder')}
            className="pl-9"
            autoComplete="off"
            spellCheck={false}
            aria-label={t('common.placeholder')}
            disabled={isPending}
          />
        </div>
        <Button type="submit" disabled={isPending} size="lg">
          {isPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              {t('common.analyzing')}
            </>
          ) : (
            t('common.analyze')
          )}
        </Button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </form>
  );
}
