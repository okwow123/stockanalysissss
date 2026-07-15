'use client';

import { CheckCircle2, CircleDot, XCircle, Sparkles } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { TenBaggerAnalysis, TenBaggerCheck } from '@/types/stock';

interface TenBaggerPanelProps {
  analysis: TenBaggerAnalysis;
}

function statusOf(c: TenBaggerCheck): 'pass' | 'partial' | 'fail' {
  if (c.passed) return 'pass';
  if (c.partial) return 'partial';
  return 'fail';
}

function scoreColor(score: number): string {
  if (score >= 80) return 'text-emerald-600 dark:text-emerald-400';
  if (score >= 65) return 'text-lime-600 dark:text-lime-400';
  if (score >= 40) return 'text-amber-600 dark:text-amber-400';
  if (score >= 20) return 'text-orange-600 dark:text-orange-400';
  return 'text-rose-600 dark:text-rose-400';
}

function statusIcon(status: 'pass' | 'partial' | 'fail') {
  if (status === 'pass') {
    return <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" aria-hidden />;
  }
  if (status === 'partial') {
    return <CircleDot className="h-5 w-5 text-amber-500" aria-hidden />;
  }
  return <XCircle className="h-5 w-5 text-rose-500" aria-hidden />;
}

function statusLabel(status: 'pass' | 'partial' | 'fail') {
  if (status === 'pass') return '✓';
  if (status === 'partial') return '◐';
  return '✗';
}

export function TenBaggerPanel({ analysis }: TenBaggerPanelProps) {
  const { checks, ten_bagger_score, overall_comment, is_potential } = analysis;
  const passCount = checks.filter((c) => c.passed).length;
  const partialCount = checks.filter((c) => c.partial && !c.passed).length;
  const failCount = checks.length - passCount - partialCount;

  return (
    <Card className="overflow-hidden">
      <CardHeader>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-primary" aria-hidden />
              <CardTitle className="text-lg">10× Stock Check</CardTitle>
            </div>
            <p className="text-sm text-muted-foreground">
              6 principles for finding 10x return opportunities
            </p>
          </div>
          <div className="flex flex-col items-start gap-2 sm:items-end">
            <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              10× Score
            </span>
            <span
              className={cn(
                'text-4xl font-bold tabular-nums leading-none',
                scoreColor(ten_bagger_score),
              )}
            >
              {ten_bagger_score}
              <span className="text-base font-normal text-muted-foreground"> / 100</span>
            </span>
            {is_potential ? (
              <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/15">
                Potential 10× Stock
              </Badge>
            ) : (
              <Badge variant="outline" className="text-muted-foreground">
                Not a 10× candidate
              </Badge>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Score summary */}
        <div className="flex flex-wrap items-center gap-3 rounded-md border bg-muted/30 px-3 py-2 text-sm">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2 w-2 rounded-full bg-emerald-500" />
            <strong className="tabular-nums">{passCount}</strong>
            <span className="text-muted-foreground">pass</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2 w-2 rounded-full bg-amber-500" />
            <strong className="tabular-nums">{partialCount}</strong>
            <span className="text-muted-foreground">partial</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2 w-2 rounded-full bg-rose-500" />
            <strong className="tabular-nums">{failCount}</strong>
            <span className="text-muted-foreground">fail</span>
          </span>
        </div>

        {/* Checks */}
        <ul className="space-y-3">
          {checks.map((c) => {
            const s = statusOf(c);
            return (
              <li
                key={c.id}
                className={cn(
                  'rounded-md border p-3 transition-colors',
                  s === 'pass' && 'border-emerald-500/30 bg-emerald-500/5',
                  s === 'partial' && 'border-amber-500/30 bg-amber-500/5',
                  s === 'fail' && 'border-rose-500/20 bg-rose-500/5',
                )}
              >
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 flex-shrink-0">{statusIcon(s)}</div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h4 className="text-sm font-semibold">{c.label}</h4>
                      <span
                        className={cn(
                          'text-xs font-mono uppercase',
                          s === 'pass' && 'text-emerald-700 dark:text-emerald-300',
                          s === 'partial' && 'text-amber-700 dark:text-amber-300',
                          s === 'fail' && 'text-rose-700 dark:text-rose-300',
                        )}
                      >
                        {statusLabel(s)} {s}
                      </span>
                    </div>
                    <p className="mt-1 text-sm leading-relaxed text-foreground/85">
                      {c.comment}
                    </p>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>

        {/* Overall comment */}
        {overall_comment && (
          <div className="rounded-md border bg-primary/5 p-4">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Overall Verdict
            </p>
            <p className="mt-1 text-sm leading-relaxed text-foreground/90">
              {overall_comment}
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
