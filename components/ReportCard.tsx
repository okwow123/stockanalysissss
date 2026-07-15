import { useTranslations } from 'next-intl';
import { Calendar, Hash, Database, Sparkles } from 'lucide-react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { ScoreBadge } from '@/components/ScoreBadge';
import { TechnicalChart } from '@/components/TechnicalChart';
import { TenBaggerPanel } from '@/components/TenBaggerPanel';
import { MastersAnalysisSection } from '@/components/MastersAnalysis';
import { formatDate } from '@/lib/utils';
import type { Locale, StockAnalysisRow } from '@/types/stock';

interface ReportCardProps {
  row: StockAnalysisRow;
  locale: Locale;
}

export function ReportCard({ row, locale }: ReportCardProps) {
  const t = useTranslations();
  const r = row.ai_report;

  return (
    <div className="space-y-6">
      {/* Header */}
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-2">
              <CardTitle className="text-2xl sm:text-3xl">
                {t('report.title', { company: row.company_name })}
              </CardTitle>
              <CardDescription className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                <span className="inline-flex items-center gap-1">
                  <Hash className="h-3.5 w-3.5" aria-hidden />
                  {t('report.symbol')}: <strong className="font-mono">{row.symbol}</strong>
                </span>
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" aria-hidden />
                  {t('report.generatedAt')}: {formatDate(row.created_at, locale)}
                </span>
              </CardDescription>
            </div>
            <div className="flex flex-col items-start gap-2 sm:items-end">
              <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {t('report.scoreLabel')}
              </span>
              <ScoreBadge score={row.investment_score} />
              <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                {row.technical_data ? (
                  <>
                    <Sparkles className="h-3.5 w-3.5" aria-hidden />
                    {t('report.fresh')}
                  </>
                ) : (
                  <>
                    <Database className="h-3.5 w-3.5" aria-hidden />
                    {t('report.cached')}
                  </>
                )}
              </span>
            </div>
          </div>
        </CardHeader>
      </Card>

      {/* 10 Legendary Investors — the headline feature */}
      {r.masters_analysis && r.masters_analysis.checks?.length > 0 && (
        <MastersAnalysisSection analysis={r.masters_analysis} />
      )}

      {/* 10× Stock Principles Check */}
      {r.ten_bagger && <TenBaggerPanel analysis={r.ten_bagger} />}

      {/* Summary */}
      <Section title={t('report.summary')}>{r.summary}</Section>

      {/* Technical analysis */}
      {row.technical_data ? (
        <TechnicalChart
          snapshot={row.technical_data}
          locale={locale}
          commentary={r.technical_analysis || '—'}
        />
      ) : (
        r.technical_analysis ? <Section title={t('report.technical')}>{r.technical_analysis}</Section> : null
      )}

      {/* Detail sections */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <Section title={t('report.business')}>{r.business_analysis}</Section>
        <Section title={t('report.financial')}>{r.financial_analysis}</Section>
        <Section title={t('report.growth')}>{r.growth_factor}</Section>
        <Section title={t('report.risk')}>{r.risk_factor}</Section>
      </div>

      {/* Opinion */}
      <Card className="border-primary/30 bg-primary/5">
        <CardHeader>
          <CardTitle className="text-lg">{t('report.opinion')}</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-base font-medium leading-relaxed">
            {r.investment_opinion}
          </p>
        </CardContent>
      </Card>

      <p className="text-center text-xs text-muted-foreground">
        {t('common.disclaimer')}
      </p>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <p className="whitespace-pre-line text-sm leading-relaxed text-foreground/90">
          {children}
        </p>
      </CardContent>
    </Card>
  );
}
