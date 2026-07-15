import { Award } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { MasterCard } from '@/components/MasterCard';
import { cn } from '@/lib/utils';
import type { MastersAnalysis as MastersAnalysisType } from '@/types/stock';

interface MastersAnalysisProps {
  analysis: MastersAnalysisType;
}

function scoreColor(score: number): string {
  if (score >= 80) return 'text-emerald-600 dark:text-emerald-400';
  if (score >= 60) return 'text-lime-600 dark:text-lime-400';
  if (score >= 40) return 'text-amber-600 dark:text-amber-400';
  if (score >= 20) return 'text-orange-600 dark:text-orange-400';
  return 'text-rose-600 dark:text-rose-400';
}

export function MastersAnalysisSection({ analysis }: MastersAnalysisProps) {
  if (!analysis.checks || analysis.checks.length === 0) {
    return null;
  }
  return (
    <Card className="overflow-hidden">
      <CardHeader>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <Award className="h-5 w-5 text-primary" aria-hidden />
              <CardTitle className="text-lg">10 Legendary Investors</CardTitle>
            </div>
            <p className="text-sm text-muted-foreground">
              {analysis.pass_count} pass · {analysis.partial_count} partial · {analysis.fail_count} fail
            </p>
          </div>
          <div className="flex flex-col items-start gap-2 sm:items-end">
            <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Masters Score
            </span>
            <span
              className={cn(
                'text-4xl font-bold tabular-nums leading-none',
                scoreColor(analysis.masters_score),
              )}
            >
              {analysis.masters_score}
              <span className="text-base font-normal text-muted-foreground"> / 100</span>
            </span>
            {analysis.masters_score >= 75 ? (
              <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/15">
                Widely Approved
              </Badge>
            ) : analysis.masters_score >= 50 ? (
              <Badge variant="outline" className="border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300">
                Mixed Signals
              </Badge>
            ) : (
              <Badge variant="outline" className="text-muted-foreground">
                Mostly Disapproved
              </Badge>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {analysis.overall_comment && (
          <div className="rounded-md border bg-primary/5 p-4">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Synthesis
            </p>
            <p className="mt-1 text-sm leading-relaxed text-foreground/90">
              {analysis.overall_comment}
            </p>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {analysis.checks.map((m) => (
            <MasterCard key={m.id} master={m} />
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
