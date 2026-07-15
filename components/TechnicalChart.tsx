'use client';

import { useMemo } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import type { Locale, PricePoint, TechnicalSnapshot } from '@/types/stock';
import { cn } from '@/lib/utils';

interface TechnicalChartProps {
  snapshot: TechnicalSnapshot;
  locale: Locale;
  /** LLM-written commentary on the price data. */
  commentary: string;
}

const localeCode = (l: Locale) => (l === 'ko' ? 'ko-KR' : 'en-US');

function formatPrice(value: number, currency: string, locale: Locale): string {
  if (value == null) return '—';
  try {
    return new Intl.NumberFormat(localeCode(locale), {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    // Currency code that Intl doesn't recognize (e.g. KRW in en-US sometimes needs care)
    return `${value.toLocaleString(localeCode(locale))} ${currency}`;
  }
}

function formatDateShort(iso: string, locale: Locale): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat(localeCode(locale), {
    month: 'short',
    day: 'numeric',
  }).format(d);
}

const CROSS_COLORS = {
  goldenShort: '#10b981',
  deathShort: '#f43f5e',
  goldenLong: '#059669',
  deathLong: '#be123c',
};

export function TechnicalChart({ snapshot, locale, commentary }: TechnicalChartProps) {
  const data = useMemo(() => snapshot.prices, [snapshot.prices]);

  // Find approximate points where crosses happened (last 10 bars)
  const crossMarkers = useMemo(() => {
    const markers: Array<{ idx: number; date: string; price: number; type: string; color: string }> = [];
    const lastIdx = data.length - 1;
    const lookback = 10;
    for (let i = Math.max(1, lastIdx - lookback); i < lastIdx; i++) {
      const prev = data[i - 1];
      const cur = data[i];
      if (!prev || !cur) continue;
      const isGoldenShort = prev.ma5 != null && prev.ma20 != null && cur.ma5 != null && cur.ma20 != null
        && prev.ma5 <= prev.ma20 && cur.ma5 > cur.ma20;
      const isDeathShort = prev.ma5 != null && prev.ma20 != null && cur.ma5 != null && cur.ma20 != null
        && prev.ma5 >= prev.ma20 && cur.ma5 < cur.ma20;
      if (isGoldenShort) {
        markers.push({ idx: i, date: cur.date, price: cur.close ?? 0, type: 'G', color: CROSS_COLORS.goldenShort });
      } else if (isDeathShort) {
        markers.push({ idx: i, date: cur.date, price: cur.close ?? 0, type: 'D', color: CROSS_COLORS.deathShort });
      }
    }
    return markers;
  }, [data]);

  const last = data[data.length - 1];
  const TrendIcon =
    snapshot.trend === 'uptrend' ? TrendingUp :
    snapshot.trend === 'downtrend' ? TrendingDown : Minus;
  const trendLabel =
    snapshot.trend === 'uptrend' ? 'Uptrend' :
    snapshot.trend === 'downtrend' ? 'Downtrend' : 'Sideways';

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle className="text-lg">Technical Analysis</CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant="outline"
              className={cn(
                'gap-1',
                snapshot.trend === 'uptrend' && 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
                snapshot.trend === 'downtrend' && 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300',
                snapshot.trend === 'sideways' && 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300',
              )}
            >
              <TrendIcon className="h-3.5 w-3.5" />
              {trendLabel}
            </Badge>
            {snapshot.goldenCrossShort && (
              <Badge variant="outline" className="border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                Short Golden Cross
              </Badge>
            )}
            {snapshot.deathCrossShort && (
              <Badge variant="outline" className="border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300">
                Short Death Cross
              </Badge>
            )}
            {snapshot.goldenCrossLong && (
              <Badge variant="outline" className="border-emerald-600/40 bg-emerald-600/10 text-emerald-800 dark:text-emerald-200">
                Long Golden Cross
              </Badge>
            )}
            {snapshot.deathCrossLong && (
              <Badge variant="outline" className="border-rose-600/40 bg-rose-600/10 text-rose-800 dark:text-rose-200">
                Long Death Cross
              </Badge>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Commentary */}
        <p className="whitespace-pre-line text-sm leading-relaxed text-foreground/90">
          {commentary}
        </p>

        {/* Stats row */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label="Price" value={formatPrice(snapshot.currentPrice ?? 0, snapshot.currency, locale)} />
          <Stat label="MA5" value={last?.ma5 != null ? formatPrice(last.ma5, snapshot.currency, locale) : '—'} />
          <Stat label="MA20" value={last?.ma20 != null ? formatPrice(last.ma20, snapshot.currency, locale) : '—'} />
          <Stat label="MA100" value={last?.ma100 != null ? formatPrice(last.ma100, snapshot.currency, locale) : '—'} />
        </div>

        {/* Chart */}
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 8, right: 12, bottom: 4, left: 4 }}>
              <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="3 3" />
              <XAxis
                dataKey="date"
                tickFormatter={(d: string) => formatDateShort(d, locale)}
                stroke="hsl(var(--muted-foreground))"
                fontSize={11}
                minTickGap={32}
              />
              <YAxis
                tickFormatter={(v: number) => formatPrice(v, snapshot.currency, locale)}
                stroke="hsl(var(--muted-foreground))"
                fontSize={11}
                width={70}
                domain={['auto', 'auto']}
              />
              <Tooltip
                contentStyle={{
                  background: 'hsl(var(--popover))',
                  border: '1px solid hsl(var(--border))',
                  borderRadius: '0.5rem',
                  fontSize: '12px',
                }}
                labelFormatter={(label: string) => `Date: ${label}`}
                formatter={((value: unknown, name: unknown) => {
                  if (value == null) return ['—', String(name)];
                  const num = typeof value === 'number' ? value : Number(value);
                  if (Number.isNaN(num)) return [String(value), String(name)];
                  return [formatPrice(num, snapshot.currency, locale), String(name)];
                }) as never}
              />
              <Line
                type="monotone"
                dataKey="close"
                name="Close"
                stroke="hsl(var(--muted-foreground))"
                strokeWidth={1.5}
                dot={false}
                isAnimationActive={false}
              />
              <Line
                type="monotone"
                dataKey="ma5"
                name="MA5"
                stroke="#f59e0b"
                strokeWidth={1.8}
                dot={false}
                isAnimationActive={false}
              />
              <Line
                type="monotone"
                dataKey="ma20"
                name="MA20"
                stroke="#3b82f6"
                strokeWidth={1.8}
                dot={false}
                isAnimationActive={false}
              />
              <Line
                type="monotone"
                dataKey="ma100"
                name="MA100"
                stroke="#a855f7"
                strokeWidth={1.8}
                dot={false}
                isAnimationActive={false}
              />
              {crossMarkers.map((m, i) => (
                <ReferenceDot
                  key={`${m.date}-${i}`}
                  x={m.date}
                  y={m.price}
                  r={4}
                  fill={m.color}
                  stroke={m.color}
                  ifOverflow="extendDomain"
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <Legend color="hsl(var(--muted-foreground))" label="Close" />
          <Legend color="#f59e0b" label="MA5" />
          <Legend color="#3b82f6" label="MA20" />
          <Legend color="#a855f7" label="MA100" />
          <span className="ml-auto">
            Data as of {formatDateShort(snapshot.asOf, locale)} · {snapshot.prices.length} bars
          </span>
        </div>
      </CardContent>
    </Card>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border bg-muted/30 px-3 py-2">
      <div className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="text-sm font-semibold tabular-nums">{value}</div>
    </div>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        aria-hidden
        className="inline-block h-0.5 w-4"
        style={{ background: color }}
      />
      {label}
    </span>
  );
}
