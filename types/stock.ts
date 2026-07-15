export type Locale = 'ko' | 'en';

export type InvestmentOpinion =
  | 'strong_buy'
  | 'buy'
  | 'hold'
  | 'sell'
  | 'strong_sell';

export type Judge = 'pass' | 'partial' | 'fail';

export interface AIReport {
  summary: string;
  business_analysis: string;
  financial_analysis: string;
  technical_analysis: string;
  growth_factor: string;
  risk_factor: string;
  investment_score: number;
  investment_opinion: InvestmentOpinion | string;
  ten_bagger: TenBaggerAnalysis;
  /** 10 legendary investors' check. Stored as a snapshot in the AI report. */
  masters_analysis: MastersAnalysis;
}

/** ────────────────────────────────────────────────────────────
 *  10-bagger principles
 *  ──────────────────────────────────────────────────────────── */

export type TenBaggerPrincipleId =
  | 'platform_business'
  | 'industry_disruption'
  | 'revenue_growth'
  | 'good_business_pattern'
  | 'long_term_holdable'
  | 'contrarian_opportunity';

export interface TenBaggerCheck {
  id: TenBaggerPrincipleId;
  label: string;
  passed: boolean;
  partial: boolean;
  comment: string;
}

export interface TenBaggerAnalysis {
  checks: TenBaggerCheck[];
  ten_bagger_score: number;
  overall_comment: string;
  is_potential: boolean;
}

/** ────────────────────────────────────────────────────────────
 *  10 master investors
 *  ──────────────────────────────────────────────────────────── */

export interface MasterCheck {
  id: string;
  name: string;
  nameLocal: string;
  born: number;
  died?: number;
  nationality: string;
  photoUrl: string;
  bio: string;
  philosophy: string;
  formulaLabel: string;
  formulaExpression: string;
  formulaResult: number | string;
  formulaDisplay: string;
  /** Display-friendly input values. */
  inputsUsed: Record<string, string | number | null>;
  /** Data source per input (live / estimated / fixed / unavailable). */
  inputsSource: Record<string, 'live' | 'estimated' | 'fixed' | 'unavailable'>;
  /** Overall confidence in the result (ratio 0..1 + label). */
  confidence: { ratio: number; label: 'high' | 'mixed' | 'low' };
  judge: Judge;
  score: number;
  comment: string;
}

export interface MastersAnalysis {
  checks: MasterCheck[];
  /** Average of all 10 master scores, 0-100. */
  masters_score: number;
  /** Number of masters who said "pass" (score >= 75). */
  pass_count: number;
  /** Number of masters who said "partial" (45 <= score < 75). */
  partial_count: number;
  /** Number of masters who said "fail" (score < 45). */
  fail_count: number;
  overall_comment: string;
}

/** ────────────────────────────────────────────────────────────
 *  Technical / price snapshot
 *  ──────────────────────────────────────────────────────────── */

export interface PricePoint {
  date: string;
  close: number | null;
  ma5: number | null;
  ma20: number | null;
  ma100: number | null;
}

export interface TechnicalSnapshot {
  symbol: string;
  yahooSymbol: string;
  displayName: string;
  market: string;
  currency: string;
  asOf: string;
  currentPrice: number | null;
  prices: PricePoint[];
  goldenCrossShort: boolean;
  deathCrossShort: boolean;
  goldenCrossLong: boolean;
  deathCrossLong: boolean;
  trend: 'uptrend' | 'downtrend' | 'sideways';
}

export interface StockAnalysisRow {
  id: number;
  symbol: string;
  company_name: string;
  language: Locale;
  ai_report: AIReport;
  technical_data: TechnicalSnapshot | null;
  investment_score: number;
  created_at: string;
}

export interface AnalyzeRequestBody {
  symbol: string;
  language: Locale;
}

export interface AnalyzeResponse {
  ok: boolean;
  fromCache: boolean;
  data?: StockAnalysisRow;
  error?: string;
  technicalDataUnavailable?: boolean;
  financialDataUnavailable?: boolean;
}
