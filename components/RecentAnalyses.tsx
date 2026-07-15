import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { TrendingUp } from 'lucide-react';
import { listRecentAnalyses } from '@/lib/supabase';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { Locale, StockAnalysisRow } from '@/types/stock';

interface RecentAnalysesProps {
  locale: Locale;
  limit?: number;
}

export async function RecentAnalyses({ locale, limit = 8 }: RecentAnalysesProps) {
  const t = await getTranslations();
  let rows: StockAnalysisRow[] = [];
  let dbError = false;

  try {
    rows = await listRecentAnalyses(limit);
  } catch (err) {
    console.error('[RecentAnalyses] failed to load:', err);
    dbError = true;
  }

  if (dbError) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">{t('home.recentTitle')}</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">{t('common.error')}</p>
        </CardContent>
      </Card>
    );
  }

  if (rows.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">{t('home.recentTitle')}</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">{t('home.noRecent')}</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">{t('home.recentTitle')}</CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {rows.map((row) => (
            <li key={row.id}>
              <Link
                href={`/${locale}/analysis/${row.symbol}`}
                className="group flex items-center justify-between rounded-md border bg-card p-3 transition-colors hover:border-primary hover:bg-accent"
              >
                <span className="flex items-center gap-2">
                  <TrendingUp
                    className="h-4 w-4 text-muted-foreground group-hover:text-primary"
                    aria-hidden
                  />
                  <span className="font-medium">{row.company_name}</span>
                  <span className="font-mono text-xs text-muted-foreground">
                    {row.symbol}
                  </span>
                </span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {row.investment_score}/100
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
