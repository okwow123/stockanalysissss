import { NextResponse } from 'next/server';
import { findAnalysis, insertAnalysis } from '@/lib/supabase';
import { generateStockReport, MiniMaxError } from '@/lib/MiniMax';
import { resolveToSymbol } from '@/lib/stock-search';
import { fetchTechnicalSnapshot, TechnicalDataError } from '@/lib/technical-data';
import { fetchFundamentals, enrichWithReturns, FinancialDataError, type FinancialContext } from '@/lib/financial-data';
import { computeAllMasters } from '@/lib/masters';
import {
  getMissingFields,
  estimateMissingFinancials,
  mergeWithEstimates,
  LLMEstimateError,
} from '@/lib/llm-estimates';
import type { FinancialSources } from '@/lib/data-sources';
import type { AnalyzeRequestBody, AnalyzeResponse, Locale, StockAnalysisRow, TechnicalSnapshot } from '@/types/stock';
import type { MasterResult } from '@/lib/masters';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SYMBOL_RE = /^[A-Z0-9]{1,20}$/;
const SUPPORTED_LANGS: Locale[] = ['ko', 'en'];

const inflight = new Set<string>();
const inflightKey = (s: string, l: string) => `${s}::${l}`;

export async function POST(req: Request) {
  let body: Partial<AnalyzeRequestBody>;
  try {
    body = (await req.json()) as Partial<AnalyzeRequestBody>;
  } catch {
    return NextResponse.json<AnalyzeResponse>(
      { ok: false, fromCache: false, error: 'Invalid JSON body' },
      { status: 400 },
    );
  }

  const rawInput = (body.symbol ?? '').toString();
  const language = body.language;

  if (!rawInput.trim()) {
    return NextResponse.json<AnalyzeResponse>(
      { ok: false, fromCache: false, error: 'emptySymbol' },
      { status: 400 },
    );
  }
  if (!language || !SUPPORTED_LANGS.includes(language)) {
    return NextResponse.json<AnalyzeResponse>(
      { ok: false, fromCache: false, error: 'unsupportedLanguage' },
      { status: 400 },
    );
  }

  const resolved = resolveToSymbol(rawInput);
  const symbol = resolved.ticker;
  if (!resolved.matched || !SYMBOL_RE.test(symbol)) {
    return NextResponse.json<AnalyzeResponse>(
      { ok: false, fromCache: false, error: 'symbolNotFound' },
      { status: 400 },
    );
  }

  // Cache hit?
  try {
    const cached = await findAnalysis(symbol, language);
    if (cached) {
      return NextResponse.json<AnalyzeResponse>({
        ok: true,
        fromCache: true,
        data: cached,
        technicalDataUnavailable: cached.technical_data == null,
        financialDataUnavailable: !cached.ai_report?.masters_analysis?.checks?.length,
      });
    }
  } catch (err) {
    console.error('[analyze] DB read failed:', err);
  }

  // Deduplicate
  const key = inflightKey(symbol, language);
  if (inflight.has(key)) {
    return NextResponse.json<AnalyzeResponse>(
      { ok: false, fromCache: false, error: 'rateLimited' },
      { status: 429 },
    );
  }
  inflight.add(key);

  try {
    // 1) Technical snapshot
    let technicalData: TechnicalSnapshot | null = null;
    let technicalDataUnavailable = false;
    try {
      technicalData = await fetchTechnicalSnapshot({
        yahooSymbol: resolved.yahooSymbol,
        displayName: resolved.displayName,
        market: resolved.market,
      });
    } catch (err) {
      technicalDataUnavailable = true;
      if (err instanceof TechnicalDataError) {
        console.warn('[analyze] technical data fetch failed:', err.message);
      } else {
        console.error('[analyze] unexpected technical data error:', err);
      }
    }

    // 2) Financial fundamentals (Finnhub)
    let liveFinancialCtx: FinancialContext | null = null;
    let financialDataUnavailable = false;
    let hadFinnhubKey = false;
    try {
      hadFinnhubKey = Boolean(process.env.FINNHUB_API_KEY);
      liveFinancialCtx = await fetchFundamentals(symbol);
      liveFinancialCtx.displayName = resolved.displayName;
      if (technicalData) {
        liveFinancialCtx = enrichWithReturns(liveFinancialCtx, technicalData.prices);
      }
    } catch (err) {
      financialDataUnavailable = true;
      if (err instanceof FinancialDataError) {
        console.warn('[analyze] financial data fetch failed:', err.message);
      } else {
        console.error('[analyze] unexpected financial data error:', err);
      }
    }

    // 3) LLM estimates for any null fields
    const sources: FinancialSources = {};
    let financialCtx: FinancialContext | null = liveFinancialCtx;
    if (liveFinancialCtx) {
      const { ESTIMATABLE_FIELDS } = await import('@/lib/llm-estimates');
      // Tag every numeric field we actually have as 'live'
      for (const f of ESTIMATABLE_FIELDS) {
        const v = liveFinancialCtx[f.key];
        if (typeof v === 'number' && v != null && Number.isFinite(v)) {
          sources[f.key as string] = 'live';
        }
      }
      // Volatility and 1Y return come from Yahoo (always 'live' if present)
      sources['volatility'] = liveFinancialCtx.volatility != null ? 'live' : 'unavailable';
      sources['oneYearReturn'] = liveFinancialCtx.oneYearReturn != null ? 'live' : 'unavailable';

      // Try to fill the gaps with an LLM estimate
      const missing = getMissingFields(liveFinancialCtx);
      if (missing.length > 0) {
        try {
          const { estimates, fieldsFilled } = await estimateMissingFinancials(
            liveFinancialCtx,
            missing,
          );
          if (Object.keys(estimates).length > 0) {
            const merged = mergeWithEstimates(liveFinancialCtx, estimates);
            financialCtx = merged.merged;
            for (const k of Object.keys(estimates)) {
              sources[k] = 'estimated';
            }
            console.log(`[analyze] LLM filled ${fieldsFilled}/${missing.length} missing fields`);
          }
        } catch (err) {
          if (err instanceof LLMEstimateError) {
            console.warn('[analyze] LLM estimate failed:', err.message);
          } else {
            console.error('[analyze] unexpected LLM estimate error:', err);
          }
        }
      }
    }

    // 4) Compute the 10 masters (pass sources along for the UI to display)
    const masterResults: MasterResult[] = financialCtx
      ? computeAllMasters(financialCtx, sources)
      : [];

    // 5) LLM analysis
    const report = await generateStockReport({
      symbol,
      language,
      companyDisplayName: resolved.displayName,
      technicalData,
      financialData: financialCtx,
      masters: masterResults,
    });

    // 6) Persist
    const saved = await insertAnalysis({
      symbol,
      company_name: resolved.displayName || symbol,
      language,
      ai_report: report,
      technical_data: technicalData,
      investment_score: report.investment_score,
    });

    if (!saved) {
      return NextResponse.json<AnalyzeResponse>(
        { ok: false, fromCache: false, error: 'serverError' },
        { status: 500 },
      );
    }

    return NextResponse.json<AnalyzeResponse>({
      ok: true,
      fromCache: false,
      data: saved,
      technicalDataUnavailable,
      financialDataUnavailable,
    });
  } catch (err) {
    if (err instanceof MiniMaxError) {
      console.error('[analyze] MiniMax error:', err.message);
      return NextResponse.json<AnalyzeResponse>(
        { ok: false, fromCache: false, error: 'aiFailed' },
        { status: 502 },
      );
    }
    console.error('[analyze] unexpected error:', err);
    return NextResponse.json<AnalyzeResponse>(
      { ok: false, fromCache: false, error: 'serverError' },
      { status: 500 },
    );
  } finally {
    inflight.delete(key);
  }
}
