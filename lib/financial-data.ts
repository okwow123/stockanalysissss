/**
 * Financial data client (Finnhub).
 * Finnhub free tier: 60 calls/min. Requires FINNHUB_API_KEY in .env.local.
 *
 * We expose a normalized `FinancialContext` that the 10-masters engine
 * consumes. Missing fields are null and the engine falls back gracefully
 * (showing "—" for that master).
 */

export interface FinancialContext {
  symbol: string;
  displayName: string;
  currency: string;
  asOf: string; // ISO

  // Market
  currentPrice: number | null;
  marketCap: number | null;
  enterpriseValue: number | null;
  beta: number | null;
  week52High: number | null;
  week52Low: number | null;

  // Per-share
  eps: number | null;
  per: number | null; // trailing PE
  dividendYield: number | null; // 0..1

  // Growth
  epsGrowth5y: number | null; // 0..1
  revenueGrowthQuarterly: number | null; // 0..1
  earningsGrowthQuarterly: number | null; // 0..1

  // Margins
  grossMargin: number | null;
  operatingMargin: number | null;
  netMargin: number | null;

  // Returns
  roe: number | null;
  roa: number | null;
  roic: number | null; // 0..1

  // Cash & debt
  freeCashflow: number | null;
  operatingCashflow: number | null;
  totalDebt: number | null;
  totalEquity: number | null;

  // For DCF
  ebitda: number | null;
  revenueTTM: number | null;

  // Derived from price series (set by enrichWithTechnical)
  volatility: number | null; // annualized
  oneYearReturn: number | null;
}

interface FinnhubMetricResponse {
  metric?: Record<string, number | null>;
  series?: Record<string, unknown>;
}

interface FinnhubQuoteResponse {
  c: number; // current
  d: number | null; // change
  dp: number | null; // percent change
  h: number; // day high
  l: number; // day low
  o: number;
  pc: number; // previous close
  t: number; // epoch
}

export class FinancialDataError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FinancialDataError';
  }
}

function num(v: unknown): number | null {
  if (v == null) return null;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

export async function fetchFundamentals(symbol: string): Promise<FinancialContext> {
  const apiKey = process.env.FINNHUB_API_KEY;
  const base: FinancialContext = {
    symbol,
    displayName: symbol,
    currency: 'USD',
    asOf: new Date().toISOString(),
    currentPrice: null,
    marketCap: null,
    enterpriseValue: null,
    beta: null,
    week52High: null,
    week52Low: null,
    eps: null,
    per: null,
    dividendYield: null,
    epsGrowth5y: null,
    revenueGrowthQuarterly: null,
    earningsGrowthQuarterly: null,
    grossMargin: null,
    operatingMargin: null,
    netMargin: null,
    roe: null,
    roa: null,
    roic: null,
    freeCashflow: null,
    operatingCashflow: null,
    totalDebt: null,
    totalEquity: null,
    ebitda: null,
    revenueTTM: null,
    volatility: null,
    oneYearReturn: null,
  };

  if (!apiKey) {
    // Graceful degradation — engine will return "—" for any null input
    return base;
  }

  const metricUrl = `https://finnhub.io/api/v1/stock/metric?symbol=${encodeURIComponent(
    symbol,
  )}&metric=all&token=${encodeURIComponent(apiKey)}`;

  let m: FinnhubMetricResponse = {};
  let q: FinnhubQuoteResponse | null = null;
  try {
    const [mr, qr] = await Promise.all([
      fetch(metricUrl, { headers: { 'User-Agent': 'AIStockAnalyst/1.0' }, cache: 'no-store' }),
      fetch(`https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(symbol)}&token=${encodeURIComponent(apiKey)}`, {
        headers: { 'User-Agent': 'AIStockAnalyst/1.0' },
        cache: 'no-store',
      }),
    ]);
    if (mr.ok) m = (await mr.json()) as FinnhubMetricResponse;
    if (qr.ok) q = (await qr.json()) as FinnhubQuoteResponse;
  } catch (err) {
    throw new FinancialDataError(`Network error: ${(err as Error).message}`);
  }

  const metric = m.metric ?? {};
  return {
    ...base,
    currentPrice: num(q?.c) ?? num(metric['currentPrice']),
    marketCap: num(metric['marketCapitalization']),
    enterpriseValue: num(metric['enterpriseValue']),
    beta: num(metric['beta']),
    week52High: num(metric['52WeekHigh']),
    week52Low: num(metric['52WeekLow']),
    eps: num(metric['epsBasicExtraTTM']) ?? num(metric['epsInclExtraItemsTTM']),
    per: num(metric['peBasicExtraTTM']),
    dividendYield: num(metric['dividendYieldIndicatedAnnual']),
    epsGrowth5y: num(metric['epsGrowth5Y']),
    revenueGrowthQuarterly: num(metric['revenueGrowthQuarterly']),
    earningsGrowthQuarterly: num(metric['earningsGrowthQuarterly']),
    grossMargin: num(metric['grossMarginTTM']),
    operatingMargin: num(metric['operatingMarginTTM']),
    netMargin: num(metric['netMarginTTM']),
    roe: num(metric['roeTTM']),
    roa: num(metric['roaTTM']),
    roic: num(metric['roicTTM']),
    freeCashflow: num(metric['freeCashflowTTM']),
    operatingCashflow: num(metric['operatingCashflowTTM']),
    totalDebt: num(metric['totalDebt']),
    totalEquity: num(metric['totalEquityAnnual']),
    ebitda: num(metric['ebitdaTTM']),
    revenueTTM: num(metric['revenueTTM']),
  };
}

/**
 * Augment the financial context with volatility and 1-year return
 * computed from the price series already fetched for technical analysis.
 * Keeps things to a single Yahoo Finance call.
 */
export function enrichWithReturns(
  ctx: FinancialContext,
  prices: { date: string; close: number | null }[],
): FinancialContext {
  const closes = prices
    .map((p) => p.close)
    .filter((c): c is number => c != null);
  if (closes.length < 2) return ctx;

  // 1-year return: compare latest to ~252 trading days ago (or earliest if shorter)
  const idxOneYear = Math.max(0, closes.length - 252);
  const oneYearReturn = idxOneYear < closes.length - 1
    ? (closes[closes.length - 1] - closes[idxOneYear]) / closes[idxOneYear]
    : null;

  // Annualized volatility of daily log returns
  const logReturns: number[] = [];
  for (let i = 1; i < closes.length; i++) {
    if (closes[i] <= 0 || closes[i - 1] <= 0) continue;
    logReturns.push(Math.log(closes[i] / closes[i - 1]));
  }
  let volatility: number | null = null;
  if (logReturns.length > 5) {
    const mean = logReturns.reduce((a, b) => a + b, 0) / logReturns.length;
    const variance =
      logReturns.reduce((acc, r) => acc + (r - mean) ** 2, 0) / (logReturns.length - 1);
    const dailyStd = Math.sqrt(variance);
    volatility = dailyStd * Math.sqrt(252); // annualize
  }

  return { ...ctx, volatility, oneYearReturn };
}
