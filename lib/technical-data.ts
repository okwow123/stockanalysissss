/**
 * Yahoo Finance public chart endpoint client.
 * No API key required. ~200ms typical response. ~120-130 daily points / 6mo range.
 *
 * Used for technical analysis (5/20/100-day moving averages + golden/death cross).
 */

export interface PricePoint {
  /** ISO date (YYYY-MM-DD) */
  date: string;
  /** Closing price (may be null on the latest day if not yet settled) */
  close: number | null;
  /** 5-day simple moving average — null until we have ≥5 data points */
  ma5: number | null;
  /** 20-day SMA */
  ma20: number | null;
  /** 100-day SMA */
  ma100: number | null;
}

export interface TechnicalSnapshot {
  symbol: string;
  yahooSymbol: string;
  displayName: string;
  market: string;
  currency: string;
  asOf: string; // ISO timestamp of the last data point
  currentPrice: number | null;
  /** Last ~130 days of price + MA series, sorted oldest → newest. */
  prices: PricePoint[];
  /** True if MA5 crossed above MA20 in the last 5 trading days. */
  goldenCrossShort: boolean;
  /** True if MA5 crossed below MA20 in the last 5 trading days. */
  deathCrossShort: boolean;
  /** True if MA20 crossed above MA100 in the last 10 trading days. */
  goldenCrossLong: boolean;
  /** True if MA20 crossed below MA100 in the last 10 trading days. */
  deathCrossLong: boolean;
  /** Overall trend classification based on MA5 vs MA20 vs MA100. */
  trend: 'uptrend' | 'downtrend' | 'sideways';
}

interface YahooChartResponse {
  chart: {
    result: Array<{
      meta: {
        symbol: string;
        longName?: string;
        shortName?: string;
        currency?: string;
        regularMarketPrice?: number;
      };
      timestamp: number[];
      indicators: {
        quote: Array<{
          close: Array<number | null>;
        }>;
      };
    }> | null;
    error: { code: string; description: string } | null;
  };
}

export class TechnicalDataError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TechnicalDataError';
  }
}

function sma(values: Array<number | null>, window: number, idx: number): number | null {
  // Standard simple moving average — returns null until we have `window` valid points
  if (idx + 1 < window) return null;
  let sum = 0;
  let count = 0;
  for (let i = idx - window + 1; i <= idx; i++) {
    const v = values[i];
    if (v == null) return null; // Don't compute through gaps
    sum += v;
    count++;
  }
  return count === window ? sum / window : null;
}

function detectCross(
  series: Array<number | null>,
  baseline: Array<number | null>,
  lookback: number,
  direction: 'above' | 'below',
): boolean {
  // Walks the last `lookback` bars and returns true if the first crossing
  // matches the requested direction (golden = short above long).
  const n = series.length;
  for (let i = Math.max(1, n - lookback); i < n; i++) {
    const prevShort = series[i - 1];
    const prevLong = baseline[i - 1];
    const curShort = series[i];
    const curLong = baseline[i];
    if (prevShort == null || prevLong == null || curShort == null || curLong == null) {
      continue;
    }
    const wasBelow = prevShort <= prevLong;
    const wasAbove = prevShort >= prevLong;
    const nowAbove = curShort > curLong;
    const nowBelow = curShort < curLong;
    if (direction === 'above' && wasBelow && nowAbove) return true;
    if (direction === 'below' && wasAbove && nowBelow) return true;
  }
  return false;
}

function classifyTrend(
  ma5: Array<number | null>,
  ma20: Array<number | null>,
  ma100: Array<number | null>,
): TechnicalSnapshot['trend'] {
  const lastIdx = ma5.length - 1;
  const last5 = ma5[lastIdx];
  const last20 = ma20[lastIdx];
  const last100 = ma100[lastIdx];
  if (last5 == null || last20 == null || last100 == null) return 'sideways';
  // Bullish: short > mid > long, all in ascending order
  if (last5 > last20 && last20 > last100) return 'uptrend';
  // Bearish: short < mid < long
  if (last5 < last20 && last20 < last100) return 'downtrend';
  return 'sideways';
}

export interface FetchTechnicalInput {
  yahooSymbol: string;
  displayName: string;
  market: string;
  /** Optional override of the lookback range (defaults to 6mo). */
  range?: '3mo' | '6mo' | '1y';
}

/**
 * Fetches daily price data from Yahoo Finance and computes a full technical
 * snapshot (MAs, cross events, trend).
 *
 * Throws `TechnicalDataError` on network / parse failures so callers can
 * gracefully degrade (e.g. skip the technical section instead of failing
 * the whole analysis).
 */
export async function fetchTechnicalSnapshot({
  yahooSymbol,
  displayName,
  market,
  range = '6mo',
}: FetchTechnicalInput): Promise<TechnicalSnapshot> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
    yahooSymbol,
  )}?range=${range}&interval=1d`;

  let res: Response;
  try {
    res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; AIStockAnalyst/1.0)',
        Accept: 'application/json',
      },
      cache: 'no-store',
    });
  } catch (err) {
    throw new TechnicalDataError(`Network error: ${(err as Error).message}`);
  }

  if (!res.ok) {
    throw new TechnicalDataError(`Yahoo Finance returned ${res.status}`);
  }

  const data = (await res.json()) as YahooChartResponse;
  const result = data.chart.result?.[0];
  if (!result || data.chart.error) {
    throw new TechnicalDataError(
      `Yahoo Finance error: ${data.chart.error?.description ?? 'no result'}`,
    );
  }

  const timestamps = result.timestamp;
  const closes = result.indicators.quote[0].close;
  if (!Array.isArray(timestamps) || !Array.isArray(closes) || timestamps.length === 0) {
    throw new TechnicalDataError('Yahoo Finance returned empty series');
  }

  // Build price + MA series
  const ma5: Array<number | null> = [];
  const ma20: Array<number | null> = [];
  const ma100: Array<number | null> = [];
  const prices: PricePoint[] = [];

  for (let i = 0; i < closes.length; i++) {
    const ts = timestamps[i] * 1000;
    const date = new Date(ts).toISOString().slice(0, 10);
    const close = closes[i];
    const m5 = sma(closes, 5, i);
    const m20 = sma(closes, 20, i);
    const m100 = sma(closes, 100, i);
    ma5.push(m5);
    ma20.push(m20);
    ma100.push(m100);
    prices.push({ date, close, ma5: m5, ma20: m20, ma100: m100 });
  }

  // Find last valid (non-null) close for "current price"
  let currentPrice: number | null = null;
  for (let i = prices.length - 1; i >= 0; i--) {
    if (prices[i].close != null) {
      currentPrice = prices[i].close;
      break;
    }
  }

  const asOfDate = prices[prices.length - 1]?.date ?? new Date().toISOString().slice(0, 10);
  const asOf = new Date(`${asOfDate}T00:00:00Z`).toISOString();

  return {
    symbol: yahooSymbol,
    yahooSymbol,
    displayName,
    market,
    currency: result.meta.currency ?? 'USD',
    asOf,
    currentPrice,
    prices,
    goldenCrossShort: detectCross(ma5, ma20, 5, 'above'),
    deathCrossShort: detectCross(ma5, ma20, 5, 'below'),
    goldenCrossLong: detectCross(ma20, ma100, 10, 'above'),
    deathCrossLong: detectCross(ma20, ma100, 10, 'below'),
    trend: classifyTrend(ma5, ma20, ma100),
  };
}

/**
 * Compact, LLM-friendly summary of the technical snapshot.
 * Included in the user prompt so the model can write a "technical_analysis"
 * section with real numbers instead of guessing.
 */
export function summarizeForLLM(snap: TechnicalSnapshot): string {
  const lastIdx = snap.prices.length - 1;
  const last = snap.prices[lastIdx];
  const fmt = (v: number | null) =>
    v == null ? 'n/a' : v.toLocaleString('en-US', { maximumFractionDigits: 2 });

  const crosses: string[] = [];
  if (snap.goldenCrossShort) crosses.push('Recent short-term golden cross (MA5 crossed above MA20)');
  if (snap.deathCrossShort) crosses.push('Recent short-term death cross (MA5 crossed below MA20)');
  if (snap.goldenCrossLong) crosses.push('Recent long-term golden cross (MA20 crossed above MA100)');
  if (snap.deathCrossLong) crosses.push('Recent long-term death cross (MA20 crossed below MA100)');
  if (crosses.length === 0) crosses.push('No fresh golden/death cross detected in the lookback window');

  return [
    `As of: ${snap.asOf.slice(0, 10)}`,
    `Market: ${snap.market} (${snap.currency})`,
    `Current price: ${fmt(snap.currentPrice)}`,
    `MA5:  ${fmt(last.ma5)}`,
    `MA20: ${fmt(last.ma20)}`,
    `MA100: ${fmt(last.ma100)}`,
    `Trend: ${snap.trend}`,
    `Cross events: ${crosses.join('; ')}`,
    `Series length: ${snap.prices.length} daily bars`,
  ].join('\n');
}
