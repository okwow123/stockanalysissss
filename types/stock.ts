export type Locale = 'ko' | 'en';

export type InvestmentOpinion =
  | 'strong_buy'
  | 'buy'
  | 'hold'
  | 'sell'
  | 'strong_sell';

export interface AIReport {
  summary: string;
  business_analysis: string;
  financial_analysis: string;
  technical_analysis: string; // NEW — LLM-written commentary on the price data
  growth_factor: string;
  risk_factor: string;
  investment_score: number; // 0-100
  investment_opinion: InvestmentOpinion | string; // Allow free-form from LLM
}

/** One bar of the price + MA series shown in the chart. */
export interface PricePoint {
  date: string; // YYYY-MM-DD
  close: number | null;
  ma5: number | null;
  ma20: number | null;
  ma100: number | null;
}

/**
 * Computed technical snapshot stored alongside the LLM report. Frozen at
 * the moment of analysis, so reopening the report weeks later still shows
 * the technical picture as it was on analysis day.
 */
export interface TechnicalSnapshot {
  symbol: string;
  yahooSymbol: string;
  displayName: string;
  market: string;
  currency: string;
  asOf: string; // ISO timestamp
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
  technical_data: TechnicalSnapshot | null; // NEW — null if the fetch failed
  investment_score: number;
  created_at: string; // ISO timestamp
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
  /** True if the technical data fetch failed and the report was generated without it. */
  technicalDataUnavailable?: boolean;
}
