import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';

interface ScoreBadgeProps {
  score: number;
  outOf?: number;
  className?: string;
}

function scoreColor(score: number): string {
  if (score >= 80) return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30';
  if (score >= 60) return 'bg-lime-500/15 text-lime-700 dark:text-lime-300 border-lime-500/30';
  if (score >= 40) return 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30';
  if (score >= 20) return 'bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/30';
  return 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30';
}

export function ScoreBadge({ score, outOf = 100, className }: ScoreBadgeProps) {
  return (
    <Badge
      variant="outline"
      className={cn(
        'px-3 py-1 text-base font-bold tabular-nums',
        scoreColor(score),
        className,
      )}
      aria-label={`Score: ${score} out of ${outOf}`}
    >
      {score} <span className="text-xs font-normal opacity-70">/ {outOf}</span>
    </Badge>
  );
}
