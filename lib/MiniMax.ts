import type { AIReport, Locale, TechnicalSnapshot } from '@/types/stock';
import { clampScore } from '@/lib/utils';
import { getCompanyName } from '@/lib/stock-lookup';
import { localeToPromptLanguage } from '@/i18n/config';
import { summarizeForLLM } from '@/lib/technical-data';

const SYSTEM_PROMPT = `You are a professional Wall Street equity analyst with deep expertise across global equity markets.

Your task is to analyze the requested company as an investment research analyst and produce a structured report.

Rules:
- Provide balanced analysis, covering both upside and downside.
- Do not guarantee future stock performance. Always include a clear disclaimer that this is informational and not financial advice.
- Ground claims in widely-known public information about the company (sector, business model, products, recent strategic moves). If you are uncertain, say so.
- Output must be valid JSON only — no prose before or after the JSON object, no markdown fences.
- The "investment_score" must be an integer from 0 to 100 reflecting your overall conviction (0 = strongly negative, 50 = neutral, 100 = strongly positive).
- The "investment_opinion" must be one of: "Strong Buy", "Buy", "Hold", "Sell", "Strong Sell".
- "technical_analysis" must be 1-2 sentences interpreting the provided price data (moving averages, golden/death crosses, trend). Reference the actual numbers given.`;

function buildUserPrompt(
  companyName: string,
  languageLabel: 'Korean' | 'English',
  technicalSummary: string | null,
) {
  const techSection = technicalSummary
    ? `\n\nTECHNICAL DATA (already computed; interpret, do NOT recompute):\n${technicalSummary}\n\nReference these numbers in your "technical_analysis" field.`
    : '\n\n(No price data is available for this symbol — keep the "technical_analysis" field as a one-sentence note that price data was unavailable.)';

  return `Analyze the following company.

Company:
${companyName}

Generate the entire report in: ${languageLabel}
${techSection}

Return ONLY a valid JSON object with this exact shape (no extra keys, no commentary):

{
  "summary": "1-2 sentence executive summary in ${languageLabel}",
  "business_analysis": "Detailed business overview (products, segments, moat) in ${languageLabel}",
  "financial_analysis": "Financial health analysis (revenue trends, margins, balance sheet) in ${languageLabel}",
  "technical_analysis": "1-2 sentence technical commentary interpreting the provided price data, in ${languageLabel}",
  "growth_factor": "Key growth drivers in ${languageLabel}",
  "risk_factor": "Key risk factors in ${languageLabel}",
  "investment_score": 0,
  "investment_opinion": "One of: Strong Buy, Buy, Hold, Sell, Strong Sell"
}

Remember: output valid JSON only. Do not wrap in markdown code fences.`;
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
  companyDisplayName: string; // Pre-resolved (may differ from the symbol for non-US)
  technicalData: TechnicalSnapshot | null;
}

export class MiniMaxError extends Error {
  constructor(message: string, public readonly status?: number) {
    super(message);
    this.name = 'MiniMaxError';
  }
}

function extractJson(content: string): unknown {
  // Strip markdown fences if the model added them despite the instruction
  const fenced = content.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const raw = fenced ? fenced[1].trim() : content.trim();

  // Try to find the first { ... } block
  const firstBrace = raw.indexOf('{');
  const lastBrace = raw.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1) {
    throw new MiniMaxError('AI response did not contain a JSON object');
  }
  const candidate = raw.slice(firstBrace, lastBrace + 1);
  try {
    return JSON.parse(candidate);
  } catch (err) {
    throw new MiniMaxError(
      `AI response was not valid JSON: ${(err as Error).message}`,
    );
  }
}

function normalizeReport(input: unknown, _language: Locale): AIReport {
  if (!input || typeof input !== 'object') {
    throw new MiniMaxError('AI response JSON was not an object');
  }
  const obj = input as Record<string, unknown>;

  const text = (v: unknown): string => {
    if (typeof v === 'string') return v;
    if (v == null) return '';
    return String(v);
  };

  const scoreRaw = typeof obj.investment_score === 'number'
    ? obj.investment_score
    : Number(obj.investment_score);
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
  };
}

export async function generateStockReport({
  symbol,
  language,
  companyDisplayName,
  technicalData,
}: GenerateReportInput): Promise<AIReport> {
  const apiKey = process.env.MINIMAX_API_KEY;
  const apiBase = process.env.MINIMAX_API_BASE ?? 'https://api.minimax.io/v1';
  const model = process.env.MINIMAX_MODEL ?? 'MiniMax-M3';

  if (!apiKey) {
    throw new MiniMaxError(
      'MINIMAX_API_KEY is not set. Add it to .env.local before calling the AI.',
    );
  }

  const languageLabel = localeToPromptLanguage[language];
  const companyName = companyDisplayName || getCompanyName(symbol);
  const techSummary = technicalData ? summarizeForLLM(technicalData) : null;

  const body = {
    model,
    temperature: 0.4,
    response_format: { type: 'json_object' as const },
    messages: [
      { role: 'system' as const, content: SYSTEM_PROMPT },
      {
        role: 'user' as const,
        content: buildUserPrompt(companyName, languageLabel, techSummary),
      },
    ],
  };

  let res: Response;
  try {
    res = await fetch(`${apiBase}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
      // No streaming — keep it simple for the MVP
      cache: 'no-store',
    });
  } catch (err) {
    throw new MiniMaxError(
      `Network error reaching MiniMax API: ${(err as Error).message}`,
    );
  }

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new MiniMaxError(
      `MiniMax API returned ${res.status}: ${text.slice(0, 300)}`,
      res.status,
    );
  }

  const data = (await res.json()) as MiniMaxChatResponse;
  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    throw new MiniMaxError('MiniMax API returned an empty completion');
  }

  const parsed = extractJson(content);
  return normalizeReport(parsed, language);
}
