import type { FinancialContext } from '@/lib/financial-data';
import type { FinancialSources } from '@/lib/data-sources';
import { confidenceFromSources } from '@/lib/data-sources';

/**
 * 10 legendary investors × their core formula.
 * Each `compute()` returns a `MasterResult` from real financial data —
 * the math is deterministic, the LLM only adds interpretation.
 */

export type Judge = 'pass' | 'partial' | 'fail';
export type DataSource = 'live' | 'estimated' | 'fixed' | 'unavailable';

export interface MasterResult {
  formulaResult: number | string;
  formulaDisplay: string;
  inputsUsed: Record<string, string | number | null>;
  inputsSource: Record<string, DataSource>;
  confidence: { ratio: number; label: 'high' | 'mixed' | 'low' };
  judge: Judge;
  score: number;
  comment: string;
}

export interface MasterInvestor {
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
  compute: (ctx: FinancialContext, sources: FinancialSources) => MasterResult;
}

// ──────────────────────────────────────────────────────────────
// Helpers
// ──────────────────────────────────────────────────────────────
function judgeFromScore(score: number): Judge {
  if (score >= 75) return 'pass';
  if (score >= 45) return 'partial';
  return 'fail';
}

function fmtPct(v: number | null, digits = 1): string {
  if (v == null) return '—';
  return `${(v * 100).toFixed(digits)}%`;
}

function fmtBig(v: number | null): string {
  if (v == null) return '—';
  if (v >= 1e12) return `${(v / 1e12).toFixed(2)}T`;
  if (v >= 1e9) return `${(v / 1e9).toFixed(2)}B`;
  if (v >= 1e6) return `${(v / 1e6).toFixed(2)}M`;
  return v.toLocaleString('en-US');
}

function srcOf(sources: FinancialSources, key: keyof FinancialContext | string): DataSource {
  if (sources[key] === 'live') return 'live';
  if (sources[key] === 'estimated') return 'estimated';
  if (sources[key] === 'fixed') return 'fixed';
  return 'unavailable';
}

/**
 * Build inputsUsed + inputsSource + confidence from a list of (label, value, key) tuples.
 * - `value` is the raw value (number | null | string)
 * - `key` is the optional FinancialContext key — used to look up the data source
 */
function buildInputs(
  ctx: FinancialContext,
  sources: FinancialSources,
  pairs: Array<[label: string, value: unknown, key?: keyof FinancialContext | string]>,
): {
  inputsUsed: Record<string, string | number | null>;
  inputsSource: Record<string, DataSource>;
  confidence: { ratio: number; label: 'high' | 'mixed' | 'low' };
} {
  const inputsUsed: Record<string, string | number | null> = {};
  const inputsSource: Record<string, DataSource> = {};
  const sourceList: DataSource[] = [];
  for (const [label, value, key] of pairs) {
    let display: string | number | null;
    if (value == null) {
      display = '—';
    } else if (typeof value === 'number') {
      display = value;
    } else {
      display = String(value);
    }
    inputsUsed[label] = display;
    const src: DataSource = key ? srcOf(sources, key as string) : 'fixed';
    inputsSource[label] = src;
    sourceList.push(src);
  }
  const confidence = confidenceFromSources(sourceList);
  return { inputsUsed, inputsSource, confidence };
}

// ──────────────────────────────────────────────────────────────
// 1. JOHN C. BOGLE
// ──────────────────────────────────────────────────────────────
const Bogle: MasterInvestor = {
  id: 'bogle',
  name: 'John C. Bogle',
  nameLocal: '존 보글',
  born: 1929,
  died: 2019,
  nationality: 'USA',
  photoUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/8/85/John_C._Bogle.jpg/440px-John_C._Bogle.jpg',
  bio: 'Founder of Vanguard and father of index investing. Believed the market cannot be consistently beaten, so investors should own the whole market at the lowest cost.',
  philosophy: '시장 전체를 싸게 사고, 오래 보유하라.',
  formulaLabel: '기대수익률 (Expected Return)',
  formulaExpression: '기대수익률 = 배당수익률 + EPS 성장률 ± PER 변화',
  compute(ctx, sources): MasterResult {
    const divYield = ctx.dividendYield ?? 0;
    const growth = ctx.epsGrowth5y ?? ctx.earningsGrowthQuarterly ?? 0;
    const perChange = 0;
    const expected = divYield + growth + perChange;
    const score = Math.round(Math.min(100, Math.max(0, expected * 1000)));
    const built = buildInputs(ctx, sources, [
      ['배당수익률', ctx.dividendYield, 'dividendYield'],
      ['EPS 성장률 (5Y)', ctx.epsGrowth5y, 'epsGrowth5y'],
      ['PER 변화 (추정)', perChange],
    ]);
    // Override formatted values
    built.inputsUsed['배당수익률'] = fmtPct(ctx.dividendYield, 2);
    built.inputsUsed['EPS 성장률 (5Y)'] = fmtPct(ctx.epsGrowth5y);
    built.inputsUsed['PER 변화 (추정)'] = '0%';
    return {
      formulaResult: expected,
      formulaDisplay: fmtPct(expected),
      ...built,
      judge: judgeFromScore(score),
      score,
      comment: `장기 기대수익률이 약 ${fmtPct(expected, 1)} 수준. 보글의 관점에서 ${
        score >= 75 ? '매우 매력적인 시장 보상' : score >= 45 ? '평균 수준의 기대수익' : '시장 평균에도 미치지 못하는 기대수익'
      }.`,
    };
  },
};

// ──────────────────────────────────────────────────────────────
// 2. WARREN BUFFETT — DCF
// ──────────────────────────────────────────────────────────────
const Buffett: MasterInvestor = {
  id: 'buffett',
  name: 'Warren Buffett',
  nameLocal: '워런 버핏',
  born: 1930,
  nationality: 'USA',
  photoUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/5/51/Warren_Buffett_KU_Visit.jpg/440px-Warren_Buffett_KU_Visit.jpg',
  bio: "CEO of Berkshire Hathaway. The 'Oracle of Omaha' built his fortune through value investing and long-term holding of wonderful businesses.",
  philosophy: '훌륭한 기업을 합리적 가격에 사서 영원히 보유하라.',
  formulaLabel: '내재가치 (Simple DCF)',
  formulaExpression: 'IV = Σ FCF_t / (1+r)^t  +  TV / (1+r)^n',
  compute(ctx, sources): MasterResult {
    const fcf = ctx.freeCashflow;
    const mcap = ctx.marketCap;
    const years = 5;
    const growth = Math.max(0, Math.min(0.15, ctx.epsGrowth5y ?? ctx.revenueGrowthQuarterly ?? 0.05));
    const discount = 0.09;

    if (fcf == null || mcap == null || mcap === 0) {
      const built = buildInputs(ctx, sources, [
        ['FCF', ctx.freeCashflow, 'freeCashflow'],
        ['시가총액', ctx.marketCap, 'marketCap'],
        ['5Y 성장률 가정', growth],
        ['할인율', discount],
      ]);
      built.inputsUsed['FCF'] = fcf == null ? '—' : fmtBig(fcf);
      built.inputsUsed['시가총액'] = mcap == null ? '—' : fmtBig(mcap);
      built.inputsUsed['5Y 성장률 가정'] = fmtPct(growth);
      built.inputsUsed['할인율'] = fmtPct(discount);
      return {
        formulaResult: '—',
        formulaDisplay: '—',
        ...built,
        judge: 'fail',
        score: 0,
        comment: 'FCF 또는 시가총액 데이터를 가져올 수 없어 내재가치 산출 불가.',
      };
    }

    let pv = 0;
    let projectedFcf = fcf;
    for (let t = 1; t <= years; t++) {
      projectedFcf *= 1 + growth;
      pv += projectedFcf / Math.pow(1 + discount, t);
    }
    const terminalFcf = projectedFcf * 1.025;
    const terminalValue = terminalFcf / (discount - 0.025);
    const pvTerminal = terminalValue / Math.pow(1 + discount, years);
    const intrinsicValue = pv + pvTerminal;
    const margin = (intrinsicValue - mcap) / mcap;

    let score: number;
    if (margin >= 0.5) score = 95;
    else if (margin >= 0.2) score = 80;
    else if (margin >= 0) score = 60;
    else if (margin >= -0.2) score = 35;
    else score = 15;

    const built = buildInputs(ctx, sources, [
      ['FCF', ctx.freeCashflow, 'freeCashflow'],
      ['5Y 성장률 가정', growth],
      ['할인율', discount],
      ['시가총액', ctx.marketCap, 'marketCap'],
      ['내재 vs 시장', margin],
    ]);
    built.inputsUsed['FCF'] = fmtBig(fcf);
    built.inputsUsed['5Y 성장률 가정'] = fmtPct(growth);
    built.inputsUsed['할인율'] = fmtPct(discount);
    built.inputsUsed['시가총액'] = fmtBig(mcap);
    built.inputsUsed['내재 vs 시장'] = `${margin >= 0 ? '+' : ''}${fmtPct(margin)}`;

    return {
      formulaResult: intrinsicValue,
      formulaDisplay: fmtBig(intrinsicValue),
      ...built,
      judge: judgeFromScore(score),
      score,
      comment: `내재가치 ${fmtBig(intrinsicValue)} vs 시총 ${fmtBig(mcap)} — ${
        margin >= 0.2 ? '안전마진 충분. 버핏이 좋아할 만한 가격.' :
        margin >= 0 ? '내재가치와 비슷. 흥미로운 영역.' :
        margin >= -0.2 ? '내재가치보다 비쌈. 신중해야.' :
        '내재가치 대비 상당히 고평가. 다른 종목을 찾아볼 때.'
      }`,
    };
  },
};

// ──────────────────────────────────────────────────────────────
// 3. BENJAMIN GRAHAM
// ──────────────────────────────────────────────────────────────
const Graham: MasterInvestor = {
  id: 'graham',
  name: 'Benjamin Graham',
  nameLocal: '벤저민 그레이엄',
  born: 1894,
  died: 1976,
  nationality: 'UK / USA',
  photoUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/3d/Benjamin_graham.jpg/440px-Benjamin_graham.jpg',
  bio: '"Father of value investing" and Warren Buffett\'s teacher. Wrote Security Analysis and The Intelligent Investor.',
  philosophy: '안전마진(margin of safety)을 두고 싸게 사라.',
  formulaLabel: '그레이엄 내재가치 (Graham Number)',
  formulaExpression: 'IV = EPS × (8.5 + 2g)',
  compute(ctx, sources): MasterResult {
    const eps = ctx.eps;
    if (eps == null || eps <= 0) {
      const built = buildInputs(ctx, sources, [['EPS', ctx.eps, 'eps']]);
      built.inputsUsed['EPS'] = '—';
      return {
        formulaResult: '—',
        formulaDisplay: '—',
        ...built,
        judge: 'fail',
        score: 0,
        comment: 'EPS가 0 이하이거나 데이터 없음. 그레이엄 공식을 적용할 수 없음.',
      };
    }
    const g = (ctx.epsGrowth5y ?? ctx.earningsGrowthQuarterly ?? 0.05) * 100;
    const gClamped = Math.max(0, Math.min(g, 20));
    const iv = eps * (8.5 + 2 * gClamped);
    const currentPrice = ctx.currentPrice;
    let score = 0;
    if (currentPrice != null && currentPrice > 0) {
      const margin = (iv - currentPrice) / currentPrice;
      if (margin >= 0.5) score = 95;
      else if (margin >= 0.2) score = 80;
      else if (margin >= 0) score = 60;
      else if (margin >= -0.2) score = 35;
      else score = 15;
    }
    const built = buildInputs(ctx, sources, [
      ['EPS', ctx.eps, 'eps'],
      ['성장률 g', ctx.epsGrowth5y, 'epsGrowth5y'],
    ]);
    built.inputsUsed['EPS'] = `$${eps.toFixed(2)}`;
    built.inputsUsed['성장률 g'] = `${gClamped.toFixed(1)}%`;
    return {
      formulaResult: iv,
      formulaDisplay: `$${iv.toFixed(2)}`,
      ...built,
      judge: judgeFromScore(score),
      score,
      comment: `그레이엄 적정가 ≈ $${iv.toFixed(2)}. ${
        currentPrice ? `현재가 $${currentPrice.toFixed(2)} 대비 ${((iv - currentPrice) / currentPrice * 100).toFixed(0)}% ${iv > currentPrice ? '저평가' : '고평가'}.` : ''
      }`,
    };
  },
};

// ──────────────────────────────────────────────────────────────
// 4. PETER LYNCH — PEG
// ──────────────────────────────────────────────────────────────
const Lynch: MasterInvestor = {
  id: 'lynch',
  name: 'Peter Lynch',
  nameLocal: '피터 린치',
  born: 1944,
  nationality: 'USA',
  photoUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/9c/Peter_Lynch_2.jpg/440px-Peter_Lynch_2.jpg',
  bio: 'Fidelity Magellan fund manager. Averaged 29% annual return for 13 years by investing in growth-at-a-reasonable-price (GARP).',
  philosophy: 'PER이 성장률을 따라오면 싸다.',
  formulaLabel: 'PEG (성장률 대비 PER)',
  formulaExpression: 'PEG = PER ÷ EPS 성장률(%)',
  compute(ctx, sources): MasterResult {
    const per = ctx.per;
    const growth = ctx.epsGrowth5y ?? ctx.earningsGrowthQuarterly;
    if (per == null || growth == null || growth <= 0) {
      const built = buildInputs(ctx, sources, [
        ['PER', ctx.per, 'per'],
        ['성장률', ctx.epsGrowth5y, 'epsGrowth5y'],
      ]);
      return {
        formulaResult: '—',
        formulaDisplay: '—',
        ...built,
        judge: 'fail',
        score: 0,
        comment: 'PER 또는 성장률 데이터 부족.',
      };
    }
    const growthPct = growth * 100;
    const peg = per / growthPct;
    let score: number;
    if (peg < 0.5) score = 95;
    else if (peg < 1) score = 85;
    else if (peg < 1.5) score = 65;
    else if (peg < 2) score = 40;
    else score = 15;
    const built = buildInputs(ctx, sources, [
      ['PER', ctx.per, 'per'],
      ['성장률', ctx.epsGrowth5y, 'epsGrowth5y'],
    ]);
    built.inputsUsed['PER'] = per.toFixed(1);
    built.inputsUsed['성장률'] = `${growthPct.toFixed(1)}%`;
    return {
      formulaResult: peg,
      formulaDisplay: peg.toFixed(2),
      ...built,
      judge: judgeFromScore(score),
      score,
      comment: `PEG ${peg.toFixed(2)} — ${
        peg < 1 ? '린치의 기준(<1) 충족. GARP 후보.' :
        peg < 2 ? '적정 구간. 신중히 접근.' :
        '고평가. 성장률이 PER을 정당화하지 못함.'
      }`,
    };
  },
};

// ──────────────────────────────────────────────────────────────
// 5. CHARLIE MUNGER — ROIC
// ──────────────────────────────────────────────────────────────
const Munger: MasterInvestor = {
  id: 'munger',
  name: 'Charlie Munger',
  nameLocal: '찰리 멍거',
  born: 1924,
  died: 2023,
  nationality: 'USA',
  photoUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/9/96/Charles_T._Munger_%28cropped%29.jpg/440px-Charles_T._Munger_%28cropped%29.jpg',
  bio: 'Vice chairman of Berkshire Hathaway. Famous for "circle of competence" and focusing only on great businesses at fair prices.',
  philosophy: '훌륭한 기업을 적정 가격에 사서 오래 보유하라.',
  formulaLabel: '투하자본수익률 (ROIC)',
  formulaExpression: 'ROIC = NOPAT ÷ 투자자본',
  compute(ctx, sources): MasterResult {
    const roic = ctx.roic;
    if (roic == null) {
      const built = buildInputs(ctx, sources, [['ROIC', ctx.roic, 'roic']]);
      return {
        formulaResult: '—',
        formulaDisplay: '—',
        ...built,
        judge: 'fail',
        score: 0,
        comment: 'ROIC 데이터 없음. 재무제표를 직접 봐야 함.',
      };
    }
    let score: number;
    if (roic >= 0.25) score = 95;
    else if (roic >= 0.15) score = 80;
    else if (roic >= 0.10) score = 60;
    else if (roic >= 0.05) score = 35;
    else score = 10;
    const built = buildInputs(ctx, sources, [['ROIC', ctx.roic, 'roic']]);
    built.inputsUsed['ROIC'] = fmtPct(roic);
    return {
      formulaResult: roic,
      formulaDisplay: fmtPct(roic),
      ...built,
      judge: judgeFromScore(score),
      score,
      comment: `ROIC ${fmtPct(roic)} — ${
        roic >= 0.20 ? '멍거가 말하는 "훌륭한 기업"의 기준(20%+) 충족.' :
        roic >= 0.10 ? '평균 이상. 자산을 효율적으로 사용 중.' :
        '자본 효율성 낮음. 가격 결정력이나 moat 약화 신호.'
      }`,
    };
  },
};

// ──────────────────────────────────────────────────────────────
// 6. JOEL GREENBLATT
// ──────────────────────────────────────────────────────────────
const Greenblatt: MasterInvestor = {
  id: 'greenblatt',
  name: 'Joel Greenblatt',
  nameLocal: '조엘 그린블랫',
  born: 1957,
  nationality: 'USA',
  photoUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/0/04/Joel_Greenblatt_at_Bloomberg_Headquarters.jpg/440px-Joel_Greenblatt_at_Bloomberg_Headquarters.jpg',
  bio: 'Hedge fund manager and author of The Little Book That Beats the Market. Created the Magic Formula for systematic value investing.',
  philosophy: '싸고 좋은 기업을 자동으로 매수하라.',
  formulaLabel: '매직 포뮬러 (EY + ROC)',
  formulaExpression: 'EY = EBIT/EV,  ROC = EBIT/(WC + Net PP&E)',
  compute(ctx, sources): MasterResult {
    const ebitda = ctx.ebitda;
    const ev = ctx.enterpriseValue;
    const equity = ctx.totalEquity;
    const debt = ctx.totalDebt;
    if (ebitda == null || ev == null || ev === 0) {
      const built = buildInputs(ctx, sources, [
        ['EBIT', ctx.ebitda, 'ebitda'],
        ['EV', ctx.enterpriseValue, 'enterpriseValue'],
      ]);
      return {
        formulaResult: '—',
        formulaDisplay: '—',
        ...built,
        judge: 'fail',
        score: 0,
        comment: 'EBIT 또는 EV 데이터 부족.',
      };
    }
    const ebit = ebitda * 0.75;
    const ey = ebit / ev;
    const ic = (equity ?? 0) + (debt ?? 0);
    const roc = ic > 0 ? ebit / ic : null;
    if (roc == null) {
      const built = buildInputs(ctx, sources, [
        ['EY', ey],
        ['ROC', null],
      ]);
      built.inputsUsed['EY'] = fmtPct(ey);
      built.inputsUsed['ROC'] = '—';
      built.confidence = confidenceFromSources([srcOf(sources, 'ebitda'), 'fixed', srcOf(sources, 'enterpriseValue')]);
      return {
        formulaResult: '—',
        formulaDisplay: '—',
        ...built,
        judge: 'partial',
        score: 40,
        comment: `Earnings Yield ${fmtPct(ey)} — 추정 가능. ROC는 자기자본 데이터 부족.`,
      };
    }
    const eyScore = ey >= 0.10 ? 90 : ey >= 0.06 ? 70 : ey >= 0.03 ? 50 : 25;
    const rocScore = roc >= 0.30 ? 90 : roc >= 0.20 ? 70 : roc >= 0.10 ? 50 : 25;
    const score = Math.round((eyScore + rocScore) / 2);
    const built = buildInputs(ctx, sources, [
      ['EY', ey, 'ebitda'],
      ['ROC', roc, 'ebitda'],
    ]);
    built.inputsUsed['EY'] = fmtPct(ey);
    built.inputsUsed['ROC'] = fmtPct(roc);
    return {
      formulaResult: `EY ${fmtPct(ey)} · ROC ${fmtPct(roc)}`,
      formulaDisplay: `EY ${fmtPct(ey)} · ROC ${fmtPct(roc)}`,
      ...built,
      judge: judgeFromScore(score),
      score,
      comment: `EY ${fmtPct(ey)} + ROC ${fmtPct(roc)} — ${
        score >= 75 ? '매직 포뮬러 상위권. 자동 매수 후보.' :
        score >= 45 ? '평균. 정밀 분석 필요.' :
        '매직 포뮬러 기준 미달.'
      }`,
    };
  },
};

// ──────────────────────────────────────────────────────────────
// 7. PHILIP FISHER
// ──────────────────────────────────────────────────────────────
const Fisher: MasterInvestor = {
  id: 'fisher',
  name: 'Philip Fisher',
  nameLocal: '필립 피셔',
  born: 1907,
  died: 2004,
  nationality: 'USA',
  photoUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/0/0e/Philip_Fisher_portrait.jpg/440px-Philip_Fisher_portrait.jpg',
  bio: "Pioneer of growth investing. Studied companies' long-term prospects through 'scuttlebutt' — talking to customers, suppliers, and competitors.",
  philosophy: '훌륭한 경영진의 훌륭한 기업을 오래 보유하라.',
  formulaLabel: '매출 성장 + 이익률',
  formulaExpression: 'Rev CAGR + Operating Margin',
  compute(ctx, sources): MasterResult {
    const growth = ctx.revenueGrowthQuarterly;
    const opMargin = ctx.operatingMargin;
    if (growth == null && opMargin == null) {
      const built = buildInputs(ctx, sources, [
        ['매출 성장률(Q)', ctx.revenueGrowthQuarterly, 'revenueGrowthQuarterly'],
        ['영업이익률', ctx.operatingMargin, 'operatingMargin'],
      ]);
      return {
        formulaResult: '—',
        formulaDisplay: '—',
        ...built,
        judge: 'fail',
        score: 0,
        comment: '매출 성장률과 이익률 데이터 부족.',
      };
    }
    const gScore = growth == null ? 0 : growth >= 0.20 ? 90 : growth >= 0.10 ? 70 : growth >= 0.05 ? 50 : 25;
    const mScore = opMargin == null ? 0 : opMargin >= 0.30 ? 90 : opMargin >= 0.20 ? 70 : opMargin >= 0.10 ? 50 : 25;
    const score = Math.round((gScore + mScore) / 2);
    const built = buildInputs(ctx, sources, [
      ['매출 성장률(Q)', ctx.revenueGrowthQuarterly, 'revenueGrowthQuarterly'],
      ['영업이익률', ctx.operatingMargin, 'operatingMargin'],
    ]);
    built.inputsUsed['매출 성장률(Q)'] = growth != null ? fmtPct(growth) : '—';
    built.inputsUsed['영업이익률'] = opMargin != null ? fmtPct(opMargin) : '—';
    return {
      formulaResult: `${growth != null ? fmtPct(growth) : '—'} / ${opMargin != null ? fmtPct(opMargin) : '—'}`,
      formulaDisplay: `${growth != null ? fmtPct(growth) : '—'} / ${opMargin != null ? fmtPct(opMargin) : '—'}`,
      ...built,
      judge: judgeFromScore(score),
      score,
      comment: `피셔의 "훌륭한 기업" 기준: ${score >= 75 ? '충족. 강력한 성장 + 수익성.' : score >= 45 ? '부분 충족. 일부만 강점.' : '미달.'}`,
    };
  },
};

// ──────────────────────────────────────────────────────────────
// 8. HOWARD MARKS — Sharpe
// ──────────────────────────────────────────────────────────────
const Marks: MasterInvestor = {
  id: 'marks',
  name: 'Howard Marks',
  nameLocal: '하워드 막스',
  born: 1946,
  nationality: 'USA',
  photoUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/4/45/Howard_Marks_Oaktree.jpg/440px-Howard_Marks_Oaktree.jpg',
  bio: 'Co-chairman of Oaktree Capital. Author of The Most Important Thing. Known for understanding market cycles and risk.',
  philosophy: '위험을 이해하고, 위험 대비 기대수익이 높은 자리에 베팅하라.',
  formulaLabel: '샤프 비율 (Sharpe Ratio)',
  formulaExpression: 'Sharpe = (Return − RiskFree) / Std',
  compute(ctx, sources): MasterResult {
    const ret = ctx.oneYearReturn;
    const vol = ctx.volatility;
    if (ret == null || vol == null || vol === 0) {
      const built = buildInputs(ctx, sources, [
        ['1Y 수익률', ctx.oneYearReturn, 'oneYearReturn'],
        ['변동성', ctx.volatility, 'volatility'],
      ]);
      return {
        formulaResult: '—',
        formulaDisplay: '—',
        ...built,
        judge: 'fail',
        score: 0,
        comment: '수익률 또는 변동성 데이터 부족.',
      };
    }
    const riskFree = 0.045;
    const sharpe = (ret - riskFree) / vol;
    let score: number;
    if (sharpe >= 1.5) score = 95;
    else if (sharpe >= 1.0) score = 80;
    else if (sharpe >= 0.5) score = 60;
    else if (sharpe >= 0) score = 35;
    else score = 10;
    const built = buildInputs(ctx, sources, [
      ['1Y 수익률', ctx.oneYearReturn, 'oneYearReturn'],
      ['변동성', ctx.volatility, 'volatility'],
      ['무위험수익률', riskFree],
    ]);
    built.inputsUsed['1Y 수익률'] = fmtPct(ret);
    built.inputsUsed['변동성'] = fmtPct(vol);
    built.inputsUsed['무위험수익률'] = fmtPct(riskFree);
    return {
      formulaResult: sharpe,
      formulaDisplay: sharpe.toFixed(2),
      ...built,
      judge: judgeFromScore(score),
      score,
      comment: `샤프 ${sharpe.toFixed(2)} — ${
        sharpe >= 1 ? '위험 대비 보상이 매우 좋음. 막스가 좋아할 종목.' :
        sharpe >= 0.5 ? '위험 대비 보상 적정.' :
        sharpe >= 0 ? '위험 대비 보상 부족. 보수적 접근.' :
        '리스크 감수 대비 손실. 회피 권장.'
      }`,
    };
  },
};

// ──────────────────────────────────────────────────────────────
// 9. RAY DALIO
// ──────────────────────────────────────────────────────────────
const Dalio: MasterInvestor = {
  id: 'dalio',
  name: 'Ray Dalio',
  nameLocal: '레이 달리오',
  born: 1949,
  nationality: 'USA',
  photoUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/2/24/Ray_Dalio_2017.jpg/440px-Ray_Dalio_2017.jpg',
  bio: 'Founder of Bridgewater Associates. Creator of All Weather portfolio. Pioneer of risk parity investing.',
  philosophy: '자산을 변동성 역수로 배분해 위험을 평탄화하라.',
  formulaLabel: '리스크 패리티 (Risk Parity Weight)',
  formulaExpression: 'Weight = 1 / Volatility',
  compute(ctx, sources): MasterResult {
    const vol = ctx.volatility;
    if (vol == null || vol === 0) {
      const built = buildInputs(ctx, sources, [['변동성', ctx.volatility, 'volatility']]);
      return {
        formulaResult: '—',
        formulaDisplay: '—',
        ...built,
        judge: 'fail',
        score: 0,
        comment: '변동성 데이터 없음.',
      };
    }
    const weight = 0.20 / vol;
    let score: number;
    if (vol <= 0.15) score = 90;
    else if (vol <= 0.25) score = 70;
    else if (vol <= 0.40) score = 45;
    else score = 20;
    const built = buildInputs(ctx, sources, [['변동성', ctx.volatility, 'volatility']]);
    built.inputsUsed['변동성'] = fmtPct(vol);
    return {
      formulaResult: weight,
      formulaDisplay: `${weight.toFixed(2)}x (vs 표준 1.0x)`,
      ...built,
      judge: judgeFromScore(score),
      score,
      comment: `연환산 변동성 ${fmtPct(vol)} — ${
        vol <= 0.20 ? '저변동성. 리스크 패리티 포트폴리오에서 비중 확대 가능.' :
        vol <= 0.40 ? '중변동성. 표준 비중.' :
        '고변동성. 포트폴리오에서 비중 축소 필요.'
      }`,
    };
  },
};

// ──────────────────────────────────────────────────────────────
// 10. JIM SIMONS — Quant TOP 5
// ──────────────────────────────────────────────────────────────
const Simons: MasterInvestor = {
  id: 'simons',
  name: 'Jim Simons',
  nameLocal: '짐 사이먼스',
  born: 1938,
  died: 2024,
  nationality: 'USA',
  photoUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/2/22/JimSimons2005.jpg/440px-JimSimons2005.jpg',
  bio: 'Founder of Renaissance Technologies and the Medallion Fund. Mathematician who built the most successful quant fund in history.',
  philosophy: '수백 개 팩터의 통계적 패턴을 찾아 자동으로 거래하라.',
  formulaLabel: '퀀트 TOP 5 종합',
  formulaExpression: 'PEG + ROE + ROIC + DCF + FCF Yield',
  compute(ctx, sources): MasterResult {
    const checks: Array<{ name: string; pass: boolean; value: string; source: DataSource }> = [];
    const per = ctx.per;
    const growth = ctx.epsGrowth5y ?? ctx.earningsGrowthQuarterly;
    if (per != null && growth != null && growth > 0) {
      const peg = per / (growth * 100);
      checks.push({ name: 'PEG < 1', pass: peg < 1, value: `PEG ${peg.toFixed(2)}`, source: srcOf(sources, 'per') });
    } else {
      checks.push({ name: 'PEG < 1', pass: false, value: '—', source: 'unavailable' });
    }
    if (ctx.roe != null) {
      checks.push({ name: 'ROE > 15%', pass: ctx.roe >= 0.15, value: fmtPct(ctx.roe), source: srcOf(sources, 'roe') });
    } else {
      checks.push({ name: 'ROE > 15%', pass: false, value: '—', source: 'unavailable' });
    }
    if (ctx.roic != null) {
      checks.push({ name: 'ROIC > 15%', pass: ctx.roic >= 0.15, value: fmtPct(ctx.roic), source: srcOf(sources, 'roic') });
    } else {
      checks.push({ name: 'ROIC > 15%', pass: false, value: '—', source: 'unavailable' });
    }
    if (ctx.freeCashflow != null && ctx.marketCap != null && ctx.marketCap > 0) {
      const fcf = ctx.freeCashflow;
      const mcap = ctx.marketCap;
      const growthRate = Math.max(0, Math.min(0.15, ctx.epsGrowth5y ?? ctx.revenueGrowthQuarterly ?? 0.05));
      const discount = 0.09;
      let pv = 0;
      let pf = fcf;
      for (let t = 1; t <= 5; t++) {
        pf *= 1 + growthRate;
        pv += pf / Math.pow(1 + discount, t);
      }
      const terminalFcf = pf * 1.025;
      const tv = terminalFcf / (discount - 0.025);
      const iv = pv + tv / Math.pow(1 + discount, 5);
      checks.push({
        name: 'DCF 내재 > 시가총액',
        pass: iv > mcap,
        value: `${((iv - mcap) / mcap * 100).toFixed(0)}%`,
        source: srcOf(sources, 'freeCashflow'),
      });
    } else {
      checks.push({ name: 'DCF 내재 > 시가총액', pass: false, value: '—', source: 'unavailable' });
    }
    if (ctx.freeCashflow != null && ctx.marketCap != null && ctx.marketCap > 0) {
      const fcfYield = ctx.freeCashflow / ctx.marketCap;
      checks.push({
        name: 'FCF Yield > 4%',
        pass: fcfYield >= 0.04,
        value: fmtPct(fcfYield),
        source: srcOf(sources, 'freeCashflow'),
      });
    } else {
      checks.push({ name: 'FCF Yield > 4%', pass: false, value: '—', source: 'unavailable' });
    }

    const passCount = checks.filter((c) => c.pass).length;
    const score = Math.round((passCount / checks.length) * 100);
    const inputsUsed: Record<string, string | number | null> = {};
    const inputsSource: Record<string, DataSource> = {};
    for (const c of checks) {
      inputsUsed[c.name] = c.value;
      inputsSource[c.name] = c.source;
    }
    return {
      formulaResult: `${passCount} / ${checks.length}`,
      formulaDisplay: `${passCount} / ${checks.length} 통과`,
      inputsUsed,
      inputsSource,
      confidence: confidenceFromSources(Object.values(inputsSource)),
      judge: judgeFromScore(score),
      score,
      comment: `퀀트 TOP 5 중 ${passCount}개 통과. ${
        score >= 80 ? '사이먼스의 "패턴" 기준 다수 충족.' :
        score >= 60 ? '복합 조건 부분 충족.' :
        '퀀트 스크린 통과 못함.'
      }`,
    };
  },
};

// ──────────────────────────────────────────────────────────────
// Registry
// ──────────────────────────────────────────────────────────────
export const MASTERS: MasterInvestor[] = [
  Bogle, Buffett, Graham, Lynch, Munger, Greenblatt, Fisher, Marks, Dalio, Simons,
];

export function computeAllMasters(
  ctx: FinancialContext,
  sources: FinancialSources = {},
): MasterResult[] {
  return MASTERS.map((m) => m.compute(ctx, sources));
}

export function aggregateMasterScore(results: MasterResult[]): number {
  if (results.length === 0) return 0;
  return Math.round(results.reduce((a, r) => a + r.score, 0) / results.length);
}

export function toMasterChecks(
  results: MasterResult[],
): import('@/types/stock').MasterCheck[] {
  return results.map((r, i) => {
    const m = MASTERS[i];
    return {
      id: m.id,
      name: m.name,
      nameLocal: m.nameLocal,
      born: m.born,
      died: m.died,
      nationality: m.nationality,
      photoUrl: m.photoUrl,
      bio: m.bio,
      philosophy: m.philosophy,
      formulaLabel: m.formulaLabel,
      formulaExpression: m.formulaExpression,
      formulaResult: r.formulaResult,
      formulaDisplay: r.formulaDisplay,
      inputsUsed: r.inputsUsed,
      inputsSource: r.inputsSource,
      confidence: r.confidence,
      judge: r.judge,
      score: r.score,
      comment: r.comment,
    };
  });
}
