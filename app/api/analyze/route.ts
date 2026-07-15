import { NextResponse } from 'next/server';
import { findAnalysis, insertAnalysis } from '@/lib/supabase';
import { generateStockReport, MiniMaxError } from '@/lib/MiniMax';
import { resolveToSymbol } from '@/lib/stock-search';
import { fetchTechnicalSnapshot, TechnicalDataError } from '@/lib/technical-data';
import { normalizeSymbol } from '@/lib/utils';
import type { AnalyzeRequestBody, AnalyzeResponse, Locale, StockAnalysisRow, TechnicalSnapshot } from '@/types/stock';

// Ensure this route runs on the Node.js runtime (not Edge) so fetch + env vars work
export const runtime = 'nodejs';
// Never cache — analysis is request-time
export const dynamic = 'force-dynamic';

const SYMBOL_RE = /^[A-Z0-9]{1,20}$/;
const SUPPORTED_LANGS: Locale[] = ['ko', 'en'];

// Simple in-process mutex: prevent the same (symbol, language) pair from
// triggering duplicate LLM calls when two users hit the button at the same time.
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

  // 1) Resolve free-text input (Korean name, English name, or ticker) → canonical ticker
  const resolved = resolveToSymbol(rawInput);
  const symbol = resolved.ticker;
  if (!resolved.matched || !SYMBOL_RE.test(symbol)) {
    return NextResponse.json<AnalyzeResponse>(
      { ok: false, fromCache: false, error: 'symbolNotFound' },
      { status: 400 },
    );
  }

  // 2) Cache hit?
  try {
    const cached = await findAnalysis(symbol, language);
    if (cached) {
      return NextResponse.json<AnalyzeResponse>({
        ok: true,
        fromCache: true,
        data: cached,
        technicalDataUnavailable: cached.technical_data == null,
      });
    }
  } catch (err) {
    console.error('[analyze] DB read failed:', err);
    // Fall through and try the LLM anyway — DB outage shouldn't block analysis
  }

  // 3) Deduplicate concurrent requests for the same key
  const key = inflightKey(symbol, language);
  if (inflight.has(key)) {
    return NextResponse.json<AnalyzeResponse>(
      { ok: false, fromCache: false, error: 'rateLimited' },
      { status: 429 },
    );
  }
  inflight.add(key);

  try {
    // 4) Fetch technical snapshot (best-effort — don't fail the whole request if it fails)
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

    // 5) Call MiniMax
    const report = await generateStockReport({
      symbol,
      language,
      companyDisplayName: resolved.displayName,
      technicalData,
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
