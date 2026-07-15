import type { FinancialContext } from '@/lib/financial-data';
import { clampScore } from '@/lib/utils';

/**
 * Fields that the 10-masters engine can consume. Each entry:
 *   key    — the property on FinancialContext
 *   unit   — what we tell the LLM about how to format the number
 *   desc   — what the metric means
 *
 * The LLM is asked to estimate ONLY the fields that came back null from
 * Finnhub (or all of them, if the key is missing entirely).
 */
export const ESTIMATABLE_FIELDS: Array<{
  key: keyof FinancialContext;
  unit: string;
  desc: string;
}> = [
  { key: 'eps',                       unit: 'USD per share',           desc: 'Trailing 12-month EPS' },
  { key: 'per',                       unit: 'multiple',                desc: 'Price-to-Earnings ratio (TTM)' },
  { key: 'dividendYield',             unit: 'decimal (0.02 = 2%)',     desc: 'Annual dividend yield' },
  { key: 'epsGrowth5y',               unit: 'decimal (0.10 = 10%)',    desc: '5-year annualized EPS growth' },
  { key: 'revenueGrowthQuarterly',    unit: 'decimal (0.20 = 20%)',    desc: 'Year-over-year quarterly revenue growth' },
  { key: 'earningsGrowthQuarterly',   unit: 'decimal (0.20 = 20%)',    desc: 'Year-over-year quarterly earnings growth' },
  { key: 'grossMargin',               unit: 'decimal (0.40 = 40%)',    desc: 'Gross margin (TTM)' },
  { key: 'operatingMargin',           unit: 'decimal (0.20 = 20%)',    desc: 'Operating margin (TTM)' },
  { key: 'netMargin',                 unit: 'decimal (0.10 = 10%)',    desc: 'Net margin (TTM)' },
  { key: 'roe',                       unit: 'decimal (0.20 = 20%)',    desc: 'Return on Equity (TTM)' },
  { key: 'roa',                       unit: 'decimal (0.05 = 5%)',     desc: 'Return on Assets (TTM)' },
  { key: 'roic',                      unit: 'decimal (0.15 = 15%)',    desc: 'Return on Invested Capital (TTM)' },
  { key: 'freeCashflow',              unit: 'USD (absolute number)',   desc: 'Free Cash Flow (TTM)' },
  { key: 'totalDebt',                 unit: 'USD (absolute number)',   desc: 'Total debt' },
  { key: 'totalEquity',               unit: 'USD (absolute number)',   desc: 'Total stockholders equity' },
  { key: 'marketCap',                 unit: 'USD (absolute number)',   desc: 'Market capitalization' },
  { key: 'enterpriseValue',           unit: 'USD (absolute number)',   desc: 'Enterprise value' },
  { key: 'beta',                      unit: 'number (e.g. 1.2)',       desc: 'Beta vs market' },
  { key: 'week52High',                unit: 'USD',                     desc: '52-week high price' },
  { key: 'week52Low',                 unit: 'USD',                     desc: '52-week low price' },
  { key: 'ebitda',                    unit: 'USD (absolute number)',   desc: 'EBITDA (TTM)' },
  { key: 'revenueTTM',                unit: 'USD (absolute number)',   desc: 'Revenue (TTM)' },
];

const SYSTEM_PROMPT = `You are a conservative financial data estimation assistant. Given a company and a list of missing financial metrics, provide your best estimates as a single JSON object.

CRITICAL RULES:
1. Output ONLY a JSON object — no prose, no markdown fences, no commentary.
2. For each field, either return a numeric value OR null. Never guess.
3. If you do not have reasonable confidence in a number, return null for that field.
4. Use the EXACT unit the field descriptor specifies. Percentages MUST be decimals (0.20 = 20%, NOT 20).
5. Dollar amounts MUST be absolute numbers (not in thousands/millions).
6. Your training data has a cutoff; be honest about recent data uncertainty.
7. Do NOT include any field that wasn't requested.`;

function buildUserPrompt(
  companyName: string,
  symbol: string,
  fields: Array<{ key: string; unit: string; desc: string }>,
) {
  const fieldList = fields
    .map((f) => `  "${f.key}": <${f.unit}>  // ${f.desc}`)
    .join('\n');
  return `Company: ${companyName} (ticker: ${symbol})

For each of the following fields, provide your best estimate or null if uncertain:

${fieldList}

Return ONLY a JSON object with EXACTLY these field names as keys. Each value must be a number or null.`;
}

interface EstimateResult {
  estimates: Partial<FinancialContext>;
  /** How many of the requested fields we actually got values for. */
  fieldsFilled: number;
  fieldsRequested: number;
}

/**
 * Returns the list of FinancialContext fields that are currently null.
 */
export function getMissingFields(ctx: FinancialContext): Array<keyof FinancialContext> {
  return ESTIMATABLE_FIELDS
    .filter((f) => {
      const v = ctx[f.key];
      // Skip 'asOf', 'symbol', 'displayName', 'currency' (strings/non-numeric)
      return typeof v !== 'number' || v == null || !Number.isFinite(v);
    })
    .map((f) => f.key);
}

export class LLMEstimateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LLMEstimateError';
  }
}

function extractJson(content: string): Record<string, unknown> {
  const fenced = content.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const raw = fenced ? fenced[1].trim() : content.trim();
  const first = raw.indexOf('{');
  const last = raw.lastIndexOf('}');
  if (first === -1 || last === -1) {
    throw new LLMEstimateError('LLM did not return a JSON object');
  }
  try {
    return JSON.parse(raw.slice(first, last + 1)) as Record<string, unknown>;
  } catch (err) {
    throw new LLMEstimateError(`LLM JSON parse error: ${(err as Error).message}`);
  }
}

function coerceNumber(v: unknown): number | null {
  if (v == null) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string') {
    // Strip common noise: %, $, commas, spaces
    const cleaned = v.replace(/[\s,$%]/g, '').trim();
    if (cleaned === '' || cleaned.toLowerCase() === 'n/a' || cleaned.toLowerCase() === 'null') {
      return null;
    }
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/**
 * Asks the LLM to estimate the given missing financial fields.
 * Best-effort: returns whatever the model produced; missing fields stay null.
 */
export async function estimateMissingFinancials(
  ctx: FinancialContext,
  missingKeys: Array<keyof FinancialContext>,
): Promise<EstimateResult> {
  const apiKey = process.env.MINIMAX_API_KEY;
  const apiBase = process.env.MINIMAX_API_BASE ?? 'https://api.minimax.io/v1';
  const model = process.env.MINIMAX_MODEL ?? 'MiniMax-M3';

  const fields = ESTIMATABLE_FIELDS.filter((f) => missingKeys.includes(f.key));
  if (fields.length === 0 || !apiKey) {
    return { estimates: {}, fieldsFilled: 0, fieldsRequested: fields.length };
  }

  const body = {
    model,
    temperature: 0.2, // low — we want conservative, consistent estimates
    response_format: { type: 'json_object' as const },
    messages: [
      { role: 'system' as const, content: SYSTEM_PROMPT },
      { role: 'user' as const, content: buildUserPrompt(ctx.displayName || ctx.symbol, ctx.symbol, fields) },
    ],
  };

  let res: Response;
  try {
    res = await fetch(`${apiBase}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify(body),
      cache: 'no-store',
    });
  } catch (err) {
    throw new LLMEstimateError(`Network error: ${(err as Error).message}`);
  }

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new LLMEstimateError(`LLM returned ${res.status}: ${text.slice(0, 200)}`);
  }

  const data = (await res.json()) as { choices: Array<{ message: { content: string } }> };
  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    throw new LLMEstimateError('LLM returned empty content');
  }

  const parsed = extractJson(content);
  const estimates: Partial<FinancialContext> = {};
  let fieldsFilled = 0;
  for (const f of fields) {
    const raw = parsed[f.key as string];
    const num = coerceNumber(raw);
    if (num != null) {
      // Sanity-clamp: percentages between -1 and 1, multiples between 0 and 1000
      if (f.key === 'per' && (num < 0 || num > 1000)) continue;
      if (
        [
          'dividendYield', 'epsGrowth5y', 'revenueGrowthQuarterly',
          'earningsGrowthQuarterly', 'grossMargin', 'operatingMargin',
          'netMargin', 'roe', 'roa', 'roic',
        ].includes(f.key as string) && (num < -1 || num > 1)
      ) {
        continue; // reject obviously broken percentages
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (estimates as any)[f.key] = num;
      fieldsFilled++;
    }
  }

  return { estimates, fieldsFilled, fieldsRequested: fields.length };
}

/**
 * Merge Finnhub data with LLM estimates, returning a single context
 * with source tags.
 */
export function mergeWithEstimates(
  live: FinancialContext,
  estimated: Partial<FinancialContext>,
): { merged: FinancialContext; filledFromEstimate: number } {
  const merged: FinancialContext = { ...live };
  let filledFromEstimate = 0;
  for (const f of ESTIMATABLE_FIELDS) {
    const liveVal = live[f.key];
    const estVal = estimated[f.key];
    if ((liveVal == null || !Number.isFinite(liveVal as number)) && estVal != null) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (merged as any)[f.key] = estVal;
      filledFromEstimate++;
    }
  }
  return { merged, filledFromEstimate };
}
