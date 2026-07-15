'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Loader2, AlertCircle, RefreshCw, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ReportCard } from '@/components/ReportCard';
import type { AnalyzeResponse, Locale, StockAnalysisRow } from '@/types/stock';

interface AnalysisTriggerProps {
  symbol: string;
  locale: Locale;
}

type State =
  | { kind: 'loading' }
  | { kind: 'error'; code: string }
  | { kind: 'success'; row: StockAnalysisRow };

export function AnalysisTrigger({ symbol, locale }: AnalysisTriggerProps) {
  const t = useTranslations();
  const router = useRouter();
  const [state, setState] = useState<State>({ kind: 'loading' });
  const startedRef = useRef(false);

  async function run() {
    setState({ kind: 'loading' });
    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ symbol, language: locale }),
        cache: 'no-store',
      });
      const json = (await res.json()) as AnalyzeResponse;
      if (!res.ok || !json.ok || !json.data) {
        setState({ kind: 'error', code: json.error ?? 'serverError' });
        return;
      }
      setState({ kind: 'success', row: json.data });
      // Refresh the server component so subsequent navigations get the cached version
      router.refresh();
    } catch (err) {
      console.error('[AnalysisTrigger] fetch failed:', err);
      setState({ kind: 'error', code: 'serverError' });
    }
  }

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (state.kind === 'success') {
    return <ReportCard row={state.row} locale={locale} />;
  }

  if (state.kind === 'error') {
    const errorKey = t(`errors.${state.code}`, { defaultValue: t('errors.serverError') });
    return (
      <Card className="border-destructive/40">
        <CardContent className="flex flex-col items-center gap-4 p-8 text-center">
          <AlertCircle className="h-8 w-8 text-destructive" aria-hidden />
          <div>
            <p className="font-semibold">{t('common.error')}</p>
            <p className="mt-1 text-sm text-muted-foreground">{errorKey}</p>
          </div>
          <Button onClick={run} variant="outline" size="sm">
            <RefreshCw className="h-4 w-4" />
            {t('common.retry')}
          </Button>
        </CardContent>
      </Card>
    );
  }

  // loading
  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="flex flex-col items-center gap-4 p-12 text-center">
          <div className="flex items-center gap-2 text-primary">
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
            <Sparkles className="h-5 w-5" aria-hidden />
          </div>
          <div>
            <p className="text-base font-semibold">{t('common.analyzing')}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {t('common.loading')}
            </p>
          </div>
        </CardContent>
      </Card>
      <Skeleton className="h-32 w-full" />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    </div>
  );
}
