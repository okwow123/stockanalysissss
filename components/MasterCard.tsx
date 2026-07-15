'use client';

import Image from 'next/image';
import { useState } from 'react';
import { CheckCircle2, CircleDot, XCircle, Info, AlertTriangle, Activity } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { DataSource } from '@/lib/data-sources';
import { SOURCE_LABELS } from '@/lib/data-sources';
import type { MasterCheck } from '@/types/stock';

interface MasterCardProps {
  master: MasterCheck;
}

function statusColor(judge: 'pass' | 'partial' | 'fail'): string {
  if (judge === 'pass') return 'border-emerald-500/30 bg-emerald-500/5';
  if (judge === 'partial') return 'border-amber-500/30 bg-amber-500/5';
  return 'border-rose-500/30 bg-rose-500/5';
}

function statusBadgeColor(judge: 'pass' | 'partial' | 'fail'): string {
  if (judge === 'pass') return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
  if (judge === 'partial') return 'bg-amber-500/15 text-amber-700 dark:text-amber-300';
  return 'bg-rose-500/15 text-rose-700 dark:text-rose-300';
}

function statusIcon(judge: 'pass' | 'partial' | 'fail') {
  if (judge === 'pass') return <CheckCircle2 className="h-4 w-4" aria-hidden />;
  if (judge === 'partial') return <CircleDot className="h-4 w-4" aria-hidden />;
  return <XCircle className="h-4 w-4" aria-hidden />;
}

function sourceDot(source: DataSource | undefined) {
  if (source === 'live') {
    return (
      <span
        title={SOURCE_LABELS.live.description}
        className="inline-block h-2 w-2 flex-shrink-0 rounded-full bg-emerald-500"
        aria-label="live data"
      />
    );
  }
  if (source === 'estimated') {
    return (
      <span
        title={SOURCE_LABELS.estimated.description}
        className="inline-block h-2 w-2 flex-shrink-0 rounded-full bg-amber-500"
        aria-label="AI estimated"
      />
    );
  }
  if (source === 'fixed') {
    return (
      <span
        title={SOURCE_LABELS.fixed.description}
        className="inline-block h-2 w-2 flex-shrink-0 rounded-full bg-slate-400"
        aria-label="fixed value"
      />
    );
  }
  return (
    <span
      title={SOURCE_LABELS.unavailable.description}
      className="inline-block h-2 w-2 flex-shrink-0 rounded-full bg-rose-300"
      aria-label="unavailable"
    />
  );
}

function confidenceBadge(label: 'high' | 'mixed' | 'low') {
  if (label === 'high') {
    return (
      <Badge variant="outline" className="gap-1 border-emerald-500/40 bg-emerald-500/10 px-1.5 py-0 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
        <CheckCircle2 className="h-3 w-3" aria-hidden />
        신뢰도 높음
      </Badge>
    );
  }
  if (label === 'mixed') {
    return (
      <Badge variant="outline" className="gap-1 border-amber-500/40 bg-amber-500/10 px-1.5 py-0 text-[10px] font-medium text-amber-700 dark:text-amber-300">
        <Activity className="h-3 w-3" aria-hidden />
        일부 AI 추정
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="gap-1 border-rose-500/40 bg-rose-500/10 px-1.5 py-0 text-[10px] font-medium text-rose-700 dark:text-rose-300">
      <AlertTriangle className="h-3 w-3" aria-hidden />
      추정 다수
    </Badge>
  );
}

export function MasterCard({ master }: MasterCardProps) {
  const [imgError, setImgError] = useState(false);
  const initials = master.name
    .split(' ')
    .map((s) => s[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('');

  const entries = Object.entries(master.inputsUsed);

  return (
    <div
      className={cn(
        'rounded-lg border p-4 transition-shadow hover:shadow-md',
        statusColor(master.judge),
      )}
    >
      {/* Header: photo + name + score + confidence */}
      <div className="flex items-start gap-3">
        <div className="relative h-14 w-14 flex-shrink-0 overflow-hidden rounded-full border bg-muted">
          {!imgError ? (
            <Image
              src={master.photoUrl}
              alt={master.name}
              fill
              sizes="56px"
              className="object-cover"
              onError={() => setImgError(true)}
              unoptimized
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-primary/30 to-primary/10 text-sm font-semibold text-primary">
              {initials}
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-1.5">
            <h4 className="truncate text-sm font-semibold">{master.nameLocal}</h4>
            <span className="text-xs text-muted-foreground">({master.name})</span>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {master.born}{master.died ? `–${master.died}` : ''} · {master.nationality}
          </p>
          <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-foreground/80">
            {master.philosophy}
          </p>
          {master.confidence && (
            <div className="mt-1.5">{confidenceBadge(master.confidence.label)}</div>
          )}
        </div>
        <div className="flex flex-col items-end gap-1">
          <span className="text-2xl font-bold tabular-nums leading-none">{master.score}</span>
          <span className="text-[10px] uppercase tracking-wide text-muted-foreground">/100</span>
        </div>
      </div>

      {/* Formula + result */}
      <div className="mt-3 rounded-md border bg-background/60 p-3">
        <div className="mb-1 flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
          <Info className="h-3 w-3" aria-hidden />
          {master.formulaLabel}
        </div>
        <p className="font-mono text-[11px] text-foreground/80 break-words">
          {master.formulaExpression}
        </p>
        <div className="mt-2 flex items-baseline justify-between gap-2">
          <span className="text-xs text-muted-foreground">Result</span>
          <span className="text-sm font-semibold tabular-nums">{master.formulaDisplay}</span>
        </div>
      </div>

      {/* Status badge + comment */}
      <div className="mt-3 flex items-start gap-2">
        <Badge
          variant="outline"
          className={cn(
            'gap-1 px-2 py-0.5 text-[10px] font-semibold uppercase',
            statusBadgeColor(master.judge),
          )}
        >
          {statusIcon(master.judge)}
          {master.judge}
        </Badge>
        <p className="flex-1 text-xs leading-relaxed text-foreground/85">
          {master.comment}
        </p>
      </div>

      {/* Inputs with source dots */}
      <details className="mt-3">
        <summary className="cursor-pointer text-[10px] uppercase tracking-wide text-muted-foreground hover:text-foreground">
          Inputs used ({entries.length})
        </summary>
        <dl className="mt-1.5 space-y-1 text-[11px]">
          {entries.map(([k, v]) => (
            <div key={k} className="flex items-center justify-between gap-2">
              <dt className="flex items-center gap-1.5 text-muted-foreground">
                {sourceDot(master.inputsSource?.[k])}
                {k}
              </dt>
              <dd className="font-mono tabular-nums">{v ?? '—'}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-2 flex items-center gap-3 text-[9px] text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-500" />
            live
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-amber-500" />
            AI 추정
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-slate-400" />
            fixed
          </span>
        </div>
      </details>
    </div>
  );
}
