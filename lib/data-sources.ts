/**
 * Data-source tagging for every input that flows into the 10-masters engine.
 * Lets the UI show "● live" vs "🟡 AI 추정" so the user knows which
 * numbers are real and which are LLM-estimated.
 */

export type DataSource = 'live' | 'estimated' | 'fixed' | 'unavailable';

export interface FinancialSources {
  [field: string]: DataSource;
}

export const SOURCE_LABELS: Record<DataSource, { label: string; color: string; description: string }> = {
  live: {
    label: 'live',
    color: 'text-emerald-600 dark:text-emerald-400',
    description: 'Real-time data from market API',
  },
  estimated: {
    label: 'AI 추정',
    color: 'text-amber-600 dark:text-amber-400',
    description: 'Estimated by AI from training data — may be inaccurate',
  },
  fixed: {
    label: 'fixed',
    color: 'text-slate-500 dark:text-slate-400',
    description: 'Constant value in the analysis model',
  },
  unavailable: {
    label: 'n/a',
    color: 'text-rose-500',
    description: 'No data available',
  },
};

/**
 * Compute an overall confidence score (0..1) for a master card:
 * - All live/fixed → 1.0 (fully trusted)
 * - Some estimated → mixed
 * - All estimated or unavailable → low
 */
export function confidenceFromSources(
  sources: Array<DataSource | undefined>,
): { ratio: number; label: 'high' | 'mixed' | 'low' } {
  if (sources.length === 0) return { ratio: 0, label: 'low' };
  const known = sources.filter((s): s is DataSource => s != null);
  if (known.length === 0) return { ratio: 0, label: 'low' };
  const liveWeight = known.filter((s) => s === 'live' || s === 'fixed').length;
  const estWeight = known.filter((s) => s === 'estimated').length * 0.5;
  const total = known.length;
  const ratio = (liveWeight + estWeight) / total;
  if (ratio >= 0.8) return { ratio, label: 'high' };
  if (ratio >= 0.4) return { ratio, label: 'mixed' };
  return { ratio, label: 'low' };
}
