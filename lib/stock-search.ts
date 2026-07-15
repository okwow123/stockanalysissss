import { normalizeSymbol } from '@/lib/utils';

export interface SearchEntry {
  /** Canonical Yahoo Finance symbol used to fetch price data. */
  yahooSymbol: string;
  /** The Ticker used in URLs, DB, and (the common) symbol column. */
  ticker: string;
  /** All searchable names — Korean aliases, English aliases, ticker. */
  aliases: string[];
  /** Display name of the company. */
  displayName: string;
  /** Listing market — used in the UI badge. */
  market: 'US' | 'KR' | 'JP' | 'HK' | 'CN' | 'OTHER';
}

/**
 * Coverage of ~80 of the most-asked-about global tickers.
 * Each row carries multiple aliases (Korean, English, ticker) so a user can
 * type any of them and land on the same canonical ticker.
 *
 * `yahooSymbol` is what we feed to Yahoo Finance's chart endpoint:
 *   - US: just the ticker  (AAPL, NVDA)
 *   - KR: 6-digit ticker + ".KS" (KOSPI) or ".KQ" (KOSDAQ)
 */
const ENTRIES: SearchEntry[] = [
  // ───── US mega caps ─────
  { yahooSymbol: 'AAPL',  ticker: 'AAPL',  displayName: 'Apple Inc.',                              market: 'US', aliases: ['apple', 'aapl', '애플', '에플'] },
  { yahooSymbol: 'MSFT',  ticker: 'MSFT',  displayName: 'Microsoft Corporation',                   market: 'US', aliases: ['microsoft', 'msft', '마이크로소프트', '마소'] },
  { yahooSymbol: 'GOOGL', ticker: 'GOOGL', displayName: 'Alphabet Inc.',                           market: 'US', aliases: ['google', 'alphabet', 'googl', '구글', '알파벳'] },
  { yahooSymbol: 'AMZN',  ticker: 'AMZN',  displayName: 'Amazon.com, Inc.',                        market: 'US', aliases: ['amazon', 'amzn', '아마존'] },
  { yahooSymbol: 'META',  ticker: 'META',  displayName: 'Meta Platforms, Inc.',                    market: 'US', aliases: ['meta', 'facebook', 'fb', '메타', '페이스북'] },
  { yahooSymbol: 'TSLA',  ticker: 'TSLA',  displayName: 'Tesla, Inc.',                             market: 'US', aliases: ['tesla', 'tsla', '테슬라'] },
  { yahooSymbol: 'NVDA',  ticker: 'NVDA',  displayName: 'NVIDIA Corporation',                      market: 'US', aliases: ['nvidia', 'nvda', '엔비디아', '엔비'] },
  { yahooSymbol: 'AMD',   ticker: 'AMD',   displayName: 'Advanced Micro Devices, Inc.',            market: 'US', aliases: ['amd', '에이엠디'] },
  { yahooSymbol: 'INTC',  ticker: 'INTC',  displayName: 'Intel Corporation',                       market: 'US', aliases: ['intel', 'intc', '인텔'] },
  { yahooSymbol: 'NFLX',  ticker: 'NFLX',  displayName: 'Netflix, Inc.',                           market: 'US', aliases: ['netflix', 'nflx', '넷플릭스'] },
  { yahooSymbol: 'DIS',   ticker: 'DIS',   displayName: 'The Walt Disney Company',                 market: 'US', aliases: ['disney', 'dis', '디즈니'] },
  { yahooSymbol: 'JPM',   ticker: 'JPM',   displayName: 'JPMorgan Chase & Co.',                    market: 'US', aliases: ['jpmorgan', 'jp morgan', 'jpm', '제이피모건'] },
  { yahooSymbol: 'V',     ticker: 'V',     displayName: 'Visa Inc.',                               market: 'US', aliases: ['visa', 'v', '비자'] },
  { yahooSymbol: 'MA',    ticker: 'MA',    displayName: 'Mastercard Incorporated',                 market: 'US', aliases: ['mastercard', 'ma', '마스터카드'] },
  { yahooSymbol: 'JNJ',   ticker: 'JNJ',   displayName: 'Johnson & Johnson',                       market: 'US', aliases: ['johnson', 'jnj', '존슨앤존슨', '존슨'] },
  { yahooSymbol: 'KO',    ticker: 'KO',    displayName: 'The Coca-Cola Company',                   market: 'US', aliases: ['coca-cola', 'coca cola', 'coke', 'ko', '코카콜라'] },
  { yahooSymbol: 'PEP',   ticker: 'PEP',   displayName: 'PepsiCo, Inc.',                           market: 'US', aliases: ['pepsi', 'pepsico', 'pep', '펩시'] },
  { yahooSymbol: 'WMT',   ticker: 'WMT',   displayName: 'Walmart Inc.',                            market: 'US', aliases: ['walmart', 'wmt', '월마트'] },
  { yahooSymbol: 'COST',  ticker: 'COST',  displayName: 'Costco Wholesale Corporation',            market: 'US', aliases: ['costco', 'cost', '코스트코'] },
  { yahooSymbol: 'HD',    ticker: 'HD',    displayName: 'The Home Depot, Inc.',                    market: 'US', aliases: ['home depot', 'homedepot', 'hd', '홈디포'] },
  { yahooSymbol: 'MCD',   ticker: 'MCD',   displayName: "McDonald's Corporation",                  market: 'US', aliases: ['mcdonald', 'mcdonalds', "mcdonald's", 'mcd', '맥도날드'] },
  { yahooSymbol: 'NKE',   ticker: 'NKE',   displayName: 'NIKE, Inc.',                              market: 'US', aliases: ['nike', 'nke', '나이키'] },
  { yahooSymbol: 'SBUX',  ticker: 'SBUX',  displayName: 'Starbucks Corporation',                   market: 'US', aliases: ['starbucks', 'sbux', '스타벅스'] },
  { yahooSymbol: 'BA',    ticker: 'BA',    displayName: 'The Boeing Company',                      market: 'US', aliases: ['boeing', 'ba', '보잉'] },
  { yahooSymbol: 'F',     ticker: 'F',     displayName: 'Ford Motor Company',                      market: 'US', aliases: ['ford', 'f', '포드'] },
  { yahooSymbol: 'GM',    ticker: 'GM',    displayName: 'General Motors Company',                  market: 'US', aliases: ['gm', 'general motors', '지엠', '제너럴모터스'] },
  { yahooSymbol: 'CRM',   ticker: 'CRM',   displayName: 'Salesforce, Inc.',                        market: 'US', aliases: ['salesforce', 'crm', '세일즈포스'] },
  { yahooSymbol: 'ORCL',  ticker: 'ORCL',  displayName: 'Oracle Corporation',                      market: 'US', aliases: ['oracle', 'orcl', '오라클'] },
  { yahooSymbol: 'IBM',   ticker: 'IBM',   displayName: 'International Business Machines Corp.',   market: 'US', aliases: ['ibm', '아이비엠'] },
  { yahooSymbol: 'CSCO',  ticker: 'CSCO',  displayName: 'Cisco Systems, Inc.',                     market: 'US', aliases: ['cisco', 'csco', '시스코'] },
  { yahooSymbol: 'ADBE',  ticker: 'ADBE',  displayName: 'Adobe Inc.',                              market: 'US', aliases: ['adobe', 'adbe', '어도비'] },
  { yahooSymbol: 'UBER',  ticker: 'UBER',  displayName: 'Uber Technologies, Inc.',                 market: 'US', aliases: ['uber', '우버'] },
  { yahooSymbol: 'ABNB',  ticker: 'ABNB',  displayName: 'Airbnb, Inc.',                            market: 'US', aliases: ['airbnb', 'abnb', '에어비앤비'] },
  { yahooSymbol: 'SHOP',  ticker: 'SHOP',  displayName: 'Shopify Inc.',                            market: 'US', aliases: ['shopify', 'shop', '쇼피파이'] },
  { yahooSymbol: 'PYPL',  ticker: 'PYPL',  displayName: 'PayPal Holdings, Inc.',                   market: 'US', aliases: ['paypal', 'pypl', '페이팔'] },
  { yahooSymbol: 'COIN',  ticker: 'COIN',  displayName: 'Coinbase Global, Inc.',                   market: 'US', aliases: ['coinbase', 'coin', '코인베이스'] },
  { yahooSymbol: 'PLTR',  ticker: 'PLTR',  displayName: 'Palantir Technologies Inc.',              market: 'US', aliases: ['palantir', 'pltr', '팔란티어'] },

  // ───── Asia / cross-listed ─────
  { yahooSymbol: 'TSM',   ticker: 'TSM',   displayName: 'Taiwan Semiconductor Manufacturing Co.',  market: 'US', aliases: ['tsmc', 'taiwan semiconductor', 'tsm', '대만반도체'] },
  { yahooSymbol: 'BABA',  ticker: 'BABA',  displayName: 'Alibaba Group Holding Limited',           market: 'US', aliases: ['alibaba', 'baba', '알리바바'] },
  { yahooSymbol: 'SONY',  ticker: 'SONY',  displayName: 'Sony Group Corporation',                  market: 'US', aliases: ['sony', '소니'] },

  // ───── KOSPI (KR) ─────
  { yahooSymbol: '005930.KS', ticker: '005930', displayName: 'Samsung Electronics Co., Ltd.',  market: 'KR', aliases: ['삼성전자', 'samsung', 'samsung electronics', '삼성'] },
  { yahooSymbol: '000660.KS', ticker: '000660', displayName: 'SK hynix Inc.',                  market: 'KR', aliases: ['sk하이닉스', 'sk hynix', '에스케이하이닉스', '하이닉스', 'sk hynix'] },
  { yahooSymbol: '035420.KS', ticker: '035420', displayName: 'NAVER Corporation',              market: 'KR', aliases: ['네이버', 'naver'] },
  { yahooSymbol: '035720.KS', ticker: '035720', displayName: 'Kakao Corp.',                    market: 'KR', aliases: ['카카오', 'kakao', '카카오톡'] },
  { yahooSymbol: '051910.KS', ticker: '051910', displayName: 'LG Chem, Ltd.',                  market: 'KR', aliases: ['lg화학', 'lg chem', '엘지화학', 'lg화학주'] },
  { yahooSymbol: '005380.KS', ticker: '005380', displayName: 'Hyundai Motor Company',          market: 'KR', aliases: ['현대차', 'hyundai', 'hyundai motor', '현대자동차'] },
  { yahooSymbol: '005490.KS', ticker: '005490', displayName: 'POSCO Holdings Inc.',            market: 'KR', aliases: ['포스코', 'posco', '포스코홀딩스'] },
  { yahooSymbol: '006400.KS', ticker: '006400', displayName: 'Samsung SDI Co., Ltd.',          market: 'KR', aliases: ['삼성SDI', 'samsung sdi', '삼성 에스디아이', '삼성sdi'] },
  { yahooSymbol: '028260.KS', ticker: '028260', displayName: 'Samsung C&T Corporation',        market: 'KR', aliases: ['삼성물산', 'samsung c&t', '삼성 c&t'] },
  { yahooSymbol: '068270.KS', ticker: '068270', displayName: 'Celltrion, Inc.',                market: 'KR', aliases: ['셀트리온', 'celltrion'] },
  { yahooSymbol: '003670.KS', ticker: '003670', displayName: 'POSCO Future M Co., Ltd.',       market: 'KR', aliases: ['포스코퓨처엠', 'posco future m', 'posco chemical'] },
  { yahooSymbol: '207940.KS', ticker: '207940', displayName: 'Samsung Biologics Co., Ltd.',    market: 'KR', aliases: ['삼성바이오로직스', 'samsung biologics', '삼성바이오'] },
  { yahooSymbol: '012330.KS', ticker: '012330', displayName: 'Hyundai Mobis Co., Ltd.',        market: 'KR', aliases: ['현대모비스', 'hyundai mobis'] },
  { yahooSymbol: '066570.KS', ticker: '066570', displayName: 'LG Electronics Inc.',            market: 'KR', aliases: ['LG전자', 'lg electronics', '엘지전자'] },
  { yahooSymbol: '003550.KS', ticker: '003550', displayName: 'LG Corp.',                       market: 'KR', aliases: ['LG', 'lg corp', '엘지'] },
];

// Build a flat lowercase alias index once at module load (fast lookup).
const ALIAS_INDEX: Array<{ alias: string; entry: SearchEntry }> = ENTRIES.flatMap(
  (entry) => entry.aliases.map((a) => ({ alias: a.toLowerCase(), entry })),
);

export interface ResolveResult {
  /** Did the input match a known ticker or company name? */
  matched: boolean;
  /** The canonical ticker (uppercase) used in URLs and DB lookups. */
  ticker: string;
  /** Yahoo Finance symbol (may differ from ticker for KR/JP stocks). */
  yahooSymbol: string;
  /** Display name of the company (helps the UI show what got matched). */
  displayName: string;
  /** Listing market. */
  market: SearchEntry['market'];
}

/**
 * Resolves free-text user input to a canonical ticker.
 *
 * 1. Try exact alias match (case-insensitive, whitespace-normalized).
 * 2. If no match and the input looks like a ticker (uppercase alphanumeric),
 *    accept it as-is so users can still type obscure symbols we don't index.
 * 3. Otherwise return matched=false with the input uppercased as a "guess"
 *    — caller can decide whether to show an error.
 */
export function resolveToSymbol(input: string): ResolveResult {
  const trimmed = input.trim();
  if (!trimmed) {
    return { matched: false, ticker: '', yahooSymbol: '', displayName: '', market: 'OTHER' };
  }

  const normalized = trimmed.toLowerCase().replace(/\s+/g, ' ').trim();

  // 1) Alias match
  for (const { alias, entry } of ALIAS_INDEX) {
    if (alias === normalized) {
      return {
        matched: true,
        ticker: entry.ticker,
        yahooSymbol: entry.yahooSymbol,
        displayName: entry.displayName,
        market: entry.market,
      };
    }
  }

  // 2) Ticker-shaped input (alphanumeric, 1-20 chars, case-insensitive)
  const asTicker = normalizeSymbol(trimmed);
  if (/^[A-Z0-9]{1,20}$/.test(asTicker)) {
    // Look up the entry by ticker so we can return a friendly display name
    const known = ENTRIES.find((e) => e.ticker === asTicker);
    return {
      matched: true,
      ticker: asTicker,
      yahooSymbol: known?.yahooSymbol ?? asTicker,
      displayName: known?.displayName ?? asTicker,
      market: known?.market ?? 'US',
    };
  }

  // 3) Last resort: allow the input through as a ticker guess
  return {
    matched: false,
    ticker: asTicker,
    yahooSymbol: asTicker,
    displayName: asTicker,
    market: 'OTHER',
  };
}

/** Convenience: list a few entries for autocomplete or recent searches. */
export function listAllEntries(): SearchEntry[] {
  return ENTRIES.slice();
}
