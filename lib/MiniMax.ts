import type {
  AIReport,
  Judge,
  Locale,
  MastersAnalysis,
  MasterCheck,
  TechnicalSnapshot,
  TenBaggerPrincipleId,
} from '@/types/stock';
import { clampScore } from '@/lib/utils';
import { getCompanyName } from '@/lib/stock-lookup';
import { localeToPromptLanguage } from '@/i18n/config';
import { summarizeForLLM } from '@/lib/technical-data';
import { toMasterChecks } from '@/lib/masters';

const SYSTEM_PROMPT = `You are a professional Wall Street equity analyst with deep expertise across global equity markets.

Your task is to analyze the requested company as an investment research analyst and produce a structured report that includes a general investment assessment, a "10-bagger" principle check, and a 1-2 sentence "overall_comment" about how the 10 legendary investors would collectively view this company.

===== GENERAL RULES =====
- Provide balanced analysis, covering both upside and downside.
- Do not guarantee future stock performance. Always include a clear disclaimer that this is informational and not financial advice.
- Ground claims in widely-known public information about the company. If you are uncertain, say so.
- Output must be valid JSON only — no prose before or after the JSON object, no markdown fences.
- "investment_score" must be 0-100 (overall conviction).
- "investment_opinion" must be one of: Strong Buy, Buy, Hold, Sell, Strong Sell.
- "technical_analysis" must be 1-2 sentences interpreting the provided price data.
- "ten_bagger" must follow the 6-principle checklist format below.
- "masters_overall_comment" must be 1-2 sentences synthesizing how the 10 legendary investors (Bogle, Buffett, Graham, Lynch, Munger, Greenblatt, Fisher, Marks, Dalio, Simons) would collectively view this company, written in the report language.

===== 10-BAGGER PRINCIPLES =====
1. PLATFORM BUSINESS — does it operate a platform with network effects?
2. INDUSTRY DISRUPTION — does it replace/transform a large existing industry?
3. REVENUE GROWTH — is revenue growing rapidly (>20% YoY for years)?
4. GOOD BUSINESS PATTERN — people gather + existed before + innovation + trend?
5. LONG-TERM HOLDABLE — is there a durable moat for 10+ years?
6. CONTRARIAN OPPORTUNITY — is it underappreciated by the mainstream market?

For each: passed (true/false), partial (true/false), comment (1-2 sentences in the report language).
ten_bagger_score = round((passed_count*2 + partial_count*1) / 12 * 100). is_potential = score >= 65.`;

function buildUserPrompt(
  companyName: string,
  languageLabel: 'Korean' | 'English',
  technicalSummary: string | null,
  financialSummary: string | null,
  mastersSummary: string | null,
) {
  const techSection = technicalSummary
    ? `\n\nTECHNICAL DATA (already computed; interpret, do NOT recompute):\n${technicalSummary}\n\nReference these numbers in "technical_analysis".`
    : '\n\n(No price data available — keep "technical_analysis" brief.)';

  const finSection = financialSummary
    ? `\n\nFINANCIAL DATA (already computed from market sources — use these as facts):\n${financialSummary}\n\nReference these numbers in "financial_analysis".`
    : '\n\n(No financial data available — keep "financial_analysis" general.)';

  const mastersSection = mastersSummary
    ? `\n\nLEGENDARY INVESTORS SCREEN (already computed — do NOT recompute, just synthesize):\n${mastersSummary}\n\nReflect this in "masters_overall_comment".`
    : '';

  return `Analyze the following company.

Company:
${companyName}

Generate the entire report in: ${languageLabel}
${techSection}
${finSection}
${mastersSection}

Return ONLY a valid JSON object with this exact shape (no extra keys, no commentary):

{
  "summary": "1-2 sentence executive summary in ${languageLabel}",
  "business_analysis": "Detailed business overview in ${languageLabel}",
  "financial_analysis": "Financial health analysis in ${languageLabel}",
  "technical_analysis": "1-2 sentence technical commentary in ${languageLabel}",
  "growth_factor": "Key growth drivers in ${languageLabel}",
  "risk_factor": "Key risk factors in ${languageLabel}",
  "investment_score": 0,
  "investment_opinion": "One of: Strong Buy, Buy, Hold, Sell, Strong Sell",
  "ten_bagger": {
    "checks": [
      { "id": "platform_business",        "label": "<...>", "passed": ..., "partial": ..., "comment": "..." },
      { "id": "industry_disruption",      "label": "<...>", "passed": ..., "partial": ..., "comment": "..." },
      { "id": "revenue_growth",           "label": "<...>", "passed": ..., "partial": ..., "comment": "..." },
      { "id": "good_business_pattern",    "label": "<...>", "passed": ..., "partial": ..., "comment": "..." },
      { "id": "long_term_holdable",       "label": "<...>", "passed": ..., "partial": ..., "comment": "..." },
      { "id": "contrarian_opportunity",   "label": "<...>", "passed": ..., "partial": ..., "comment": "..." }
    ],
    "ten_bagger_score": 0,
    "overall_comment": "1-2 sentence verdict on whether this is a potential 10x stock, in ${languageLabel}",
    "is_potential": true_or_false
  },
  "masters_overall_comment": "1-2 sentences synthesizing how the 10 legendary investors would collectively view this company, in ${languageLabel}"
}

Important: Output valid JSON only. No markdown fences. All string values in ${languageLabel}.`;
}

interface MiniMaxChatChoice {
  message: { role: 'assistant' | 'user' | 'system'; content: string };
  index: number;
  finish_reason: string;
}

interface MiniMaxChatResponse {
  id: string;
  model: string;
  choices: MiniMaxChatChoice[];
  usage?: { prompt_tokens: number; completion_tokens: number; total_tokens: number };
}

export interface GenerateReportInput {
  symbol: string;
  language: Locale;
  companyDisplayName: string;
  technicalData: TechnicalSnapshot | null;
  financialData: import('@/lib/financial-data').FinancialContext | null;
  masters: import('@/lib/masters').MasterResult[] | null;
}

export class MiniMaxError extends Error {
  constructor(message: string, public readonly status?: number) {
    super(message);
    this.name = 'MiniMaxError';
  }
}

const TEN_BAGGER_IDS: TenBaggerPrincipleId[] = [
  'platform_business',
  'industry_disruption',
  'revenue_growth',
  'good_business_pattern',
  'long_term_holdable',
  'contrarian_opportunity',
];

function extractJson(content: string): unknown {
  const fenced = content.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const raw = fenced ? fenced[1].trim() : content.trim();
  const firstBrace = raw.indexOf('{');
  const lastBrace = raw.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1) {
    throw new MiniMaxError('AI response did not contain a JSON object');
  }
  const candidate = raw.slice(firstBrace, lastBrace + 1);
  try {
    return JSON.parse(candidate);
  } catch (err) {
    throw new MiniMaxError(`AI response was not valid JSON: ${(err as Error).message}`);
  }
}

function normalizeTenBagger(input: unknown): AIReport['ten_bagger'] {
  const fallback = (): AIReport['ten_bagger'] => ({
    checks: TEN_BAGGER_IDS.map((id) => ({
      id,
      label: id,
      passed: false,
      partial: false,
      comment: '—',
    })),
    ten_bagger_score: 0,
    overall_comment: '',
    is_potential: false,
  });
  if (!input || typeof input !== 'object') return fallback();
  const obj = input as Record<string, unknown>;
  const rawChecks = Array.isArray(obj.checks) ? obj.checks : [];
  const checks = TEN_BAGGER_IDS.map((id) => {
    const found = rawChecks.find(
      (c) => c && typeof c === 'object' && (c as Record<string, unknown>).id === id,
    ) as Record<string, unknown> | undefined;
    return {
      id,
      label: typeof found?.label === 'string' ? found.label : id,
      passed: Boolean(found?.passed),
      partial: Boolean(found?.partial) && !found?.passed,
      comment: typeof found?.comment === 'string' ? found.comment : '',
    };
  });
  const points = checks.reduce((acc, c) => acc + (c.passed ? 2 : c.partial ? 1 : 0), 0);
  const ten_bagger_score = clampScore(Math.round((points / (TEN_BAGGER_IDS.length * 2)) * 100));
  return {
    checks,
    ten_bagger_score,
    overall_comment: typeof obj.overall_comment === 'string' ? obj.overall_comment : '',
    is_potential: ten_bagger_score >= 65,
  };
}

function buildMastersAnalysis(
  masterResults: import('@/lib/masters').MasterResult[] | null,
  mastersOverallComment: string,
): MastersAnalysis {
  if (!masterResults || masterResults.length === 0) {
    return {
      checks: [],
      masters_score: 0,
      pass_count: 0,
      partial_count: 0,
      fail_count: 0,
      overall_comment: mastersOverallComment,
    };
  }
  const pass = masterResults.filter((r) => r.judge === 'pass').length;
  const partial = masterResults.filter((r) => r.judge === 'partial').length;
  const fail = masterResults.filter((r) => r.judge === 'fail').length;
  const score = Math.round(masterResults.reduce((a, r) => a + r.score, 0) / masterResults.length);
  return {
    checks: toMasterChecks(masterResults),
    masters_score: score,
    pass_count: pass,
    partial_count: partial,
    fail_count: fail,
    overall_comment: mastersOverallComment,
  };
}

function normalizeReport(input: unknown, _language: Locale, mastersAnalysis: MastersAnalysis): AIReport {
  if (!input || typeof input !== 'object') {
    throw new MiniMaxError('AI response JSON was not an object');
  }
  const obj = input as Record<string, unknown>;
  const text = (v: unknown): string => {
    if (typeof v === 'string') return v;
    if (v == null) return '';
    return String(v);
  };
  const scoreRaw = typeof obj.investment_score === 'number' ? obj.investment_score : Number(obj.investment_score);
  const score = clampScore(Number.isFinite(scoreRaw) ? scoreRaw : 0);
  const opinion = text(obj.investment_opinion).trim() || 'Hold';

  return {
    summary: text(obj.summary),
    business_analysis: text(obj.business_analysis),
    financial_analysis: text(obj.financial_analysis),
    technical_analysis: text(obj.technical_analysis),
    growth_factor: text(obj.growth_factor),
    risk_factor: text(obj.risk_factor),
    investment_score: score,
    investment_opinion: opinion,
    ten_bagger: normalizeTenBagger(obj.ten_bagger),
    masters_analysis: {
      ...mastersAnalysis,
      overall_comment:
        text(obj.masters_overall_comment) || mastersAnalysis.overall_comment,
    },
  };
}

export async function generateStockReport({
  symbol,
  language,
  companyDisplayName,
  technicalData,
  financialData,
  masters,
}: GenerateReportInput): Promise<AIReport> {
  const apiKey = process.env.MINIMAX_API_KEY;
  const apiBase = process.env.MINIMAX_API_BASE ?? 'https://api.minimax.io/v1';
  const model = process.env.MINIMAX_MODEL ?? 'MiniMax-M3';

  if (!apiKey) {
    throw new MiniMaxError('MINIMAX_API_KEY is not set. Add it to .env.local before calling the AI.');
  }

  const languageLabel = localeToPromptLanguage[language];
  const companyName = companyDisplayName || getCompanyName(symbol);
  const techSummary = technicalData ? summarizeForLLM(technicalData) : null;

  // Build financial summary
  let finSummary: string | null = null;
  if (financialData) {
    const f = financialData;
    const lines = [
      `Symbol: ${f.symbol}`,
      `Currency: ${f.currency}`,
      f.currentPrice != null ? `Current price: ${f.currentPrice.toFixed(2)}` : null,
      f.marketCap != null ? `Market cap: ${f.marketCap.toLocaleString('en-US')}` : null,
      f.eps != null ? `EPS (TTM): ${f.eps.toFixed(2)}` : null,
      f.per != null ? `P/E (TTM): ${f.per.toFixed(1)}` : null,
      f.dividendYield != null ? `Dividend yield: ${(f.dividendYield * 100).toFixed(2)}%` : null,
      f.epsGrowth5y != null ? `EPS growth (5Y): ${(f.epsGrowth5y * 100).toFixed(1)}%` : null,
      f.revenueGrowthQuarterly != null ? `Revenue growth (Q): ${(f.revenueGrowthQuarterly * 100).toFixed(1)}%` : null,
      f.roe != null ? `ROE: ${(f.roe * 100).toFixed(1)}%` : null,
      f.roic != null ? `ROIC: ${(f.roic * 100).toFixed(1)}%` : null,
      f.operatingMargin != null ? `Operating margin: ${(f.operatingMargin * 100).toFixed(1)}%` : null,
      f.netMargin != null ? `Net margin: ${(f.netMargin * 100).toFixed(1)}%` : null,
      f.freeCashflow != null ? `FCF: ${f.freeCashflow.toLocaleString('en-US')}` : null,
      f.totalDebt != null ? `Total debt: ${f.totalDebt.toLocaleString('en-US')}` : null,
      f.beta != null ? `Beta: ${f.beta.toFixed(2)}` : null,
    ].filter(Boolean) as string[];
    finSummary = lines.join('\n');
  }

  // Build masters summary
  let mastersSummary: string | null = null;
  if (masters && masters.length > 0) {
    const { MASTERS } = await import('@/lib/masters');
    const lines = masters.map((m, i) => {
      const master = MASTERS[i];
      return `${i + 1}. ${master?.name ?? `Master #${i + 1}`}: ${m.formulaDisplay} (score ${m.score}/100, ${m.judge})`;
    });
    mastersSummary = lines.join('\n');
  }

  const body = {
    model,
    temperature: 0.4,
    response_format: { type: 'json_object' as const },
    messages: [
      { role: 'system' as const, content: SYSTEM_PROMPT },
      { role: 'user' as const, content: buildUserPrompt(companyName, languageLabel, techSummary, finSummary, mastersSummary) },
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
    throw new MiniMaxError(`Network error reaching MiniMax API: ${(err as Error).message}`);
  }

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new MiniMaxError(`MiniMax API returned ${res.status}: ${text.slice(0, 300)}`, res.status);
  }

  const data = (await res.json()) as MiniMaxChatResponse;
  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    throw new MiniMaxError('MiniMax API returned an empty completion');
  }

  const parsed = extractJson(content);
  // Compute the masters analysis deterministically from the masters results
  const mastersAnalysis = buildMastersAnalysis(masters, '');
  return normalizeReport(parsed, language, mastersAnalysis);
}
