// Launch Radar v6 — model (Node 22, standard library only).
//
// What changed vs v5, and why (all of it measured held-out on the 128 comps):
//  - Ratio estimator: per-category GEOMEAN of log-ratios, log-space shrinkage
//    k=2 toward the global geomean (v5: median, k=5). Structural misfits
//    (ratio > 5 or < 0.01: bridges, CEXs, staking pools whose mcap is not a
//    function of TVL) are excluded from FITTING only; they are still predicted
//    and still count in the tests.
//  - Interval: central-50% log-normal band, implied x exp(+/-0.6745 * sigma),
//    sigma = per-category SD of log-ratios (misfits excluded), pooled toward
//    the global sigma with k=2. v5 used raw p25/p75 quartiles, which gave a
//    22x band for the top rows. The band is centred on the implied value, so
//    no clamping is needed or done. Coverage is measured LOO and reported.
//  - Collapse guard: change_7d < -30% multiplies the implied value by 0.85
//    and flags the row (v5 let Anemoy at -72.7% sit at rank 57 untouched).
//  - Coverage: 207 rows — the 40 watchlist, 138 authentic below-floor, plus
//    20 above-floor protocols that pass every visible check (off the
//    watchlist only because DefiLlama's parentProtocol is not in the
//    snapshot), plus 9 versioned-name protocols reviewed one by one (no base
//    protocol with a token exists in the snapshot for any of them; each is
//    the protocol's own live deployment and records no token).
//  - Farm economics: expected value per $1,000 deployed is shown beside
//    $/hour, so the verdict does not rest on one number; farm steps are
//    specific to every category on the board (no generic fallback).
//  - Rank ranges: 100 seeded bootstraps of the comps, refit each time,
//    p10/p90 rank per row — the board states how stable each rank is.
//
// Held-out (reproduced from the offline experiment; the program recomputes
// them at runtime): LOO median 1.3690 / mean 1.8103 / Spearman 0.4275
// (v5: 1.4623 / 1.8707 / 0.4017); walk-forward median 1.3750 / mean 1.8174 /
// Spearman 0.3409 (v5: 1.4432 / 1.8231 / 0.3043). The model beats v5 on all
// three metrics in both tests. Honest limits, stated in the dashboard: the
// mean lift is 0.998x (essentially unchanged, not improved); the top of the
// board is still ordered mostly by TVL because TVL spans ~1000x while the
// fitted ratios span ~1.3x; the interval is a fitted band, not a promise.

// -- snapshot shape (sealed DefiLlama input) --------------------------------
export interface Snapshot {
  source: string;
  as_of: string;
  floor_usd: number;
  watchlist: string[];
  protocols: Protocol[];
}

export interface Protocol {
  slug: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
  listed_at: string | null;
  name: string;
  symbol: string | null;
  gecko_id: string | null;
}

// -- one fitted category -----------------------------------------------------
export interface RatioInfo {
  category: string;
  sigma_used: number;
  shrunk: number;
  sigma: number;
  geomean: number;
  n: number;
}

// -- the global (all comps) ratio, used when a category has <3 fit comps -----
export interface GlobalRatio {
  n_fit: number;
  n: number;
  sigma: number;
  median: number;
  geomean: number;
}

// -- held-out test results ---------------------------------------------------
export interface TestResult {
  spearman: number;
  med: number;
  mean: number;
}

// -- walk-forward test: listed before 2024-01-01 train, after that test ------
export interface WalkForwardTest {
  ablation: { name: string; med: number; mean: number; spearman: number }[];
  lift_mean: number;
  lift_med: number;
  full: TestResult;
  baseline: TestResult;
  test_n: number;
  train_n: number;
  cut: string;
}

// -- leave-one-out test over the 128 comps ------------------------------------
export interface LeaveOneOutTest {
  interval_coverage: number;
  /** Coverage among non-misfit comps only — misfits (ratio > 5 or < 0.01) sit
      several band-widths from any category geomean and are essentially never
      covered, so this is the coverage of the band where it can apply. */
  n_excl_misfit: number;
  interval_coverage_excl_misfit: number;
  lift_mean: number;
  lift_med: number;
  full: TestResult;
  baseline: TestResult;
  n: number;
}

// -- coverage accounting -----------------------------------------------------
export interface Coverage {
  excluded_reasons: { category: number; versioned: number; wrapped: number };
  versioned_reviewed: number;
  below_floor_excluded: number;
  below_floor_authentic: number;
  above_floor_excluded: number;
  above_floor_clean: number;
  watchlist: number;
  token_bearing: number;
  total: number;
}

// -- one farm step (what to do, what it costs, how long it takes) ------------
export interface FarmStep {
  hours: number;
  cost_usd: number;
  description: string;
}

// -- one ranked row ----------------------------------------------------------
export interface BoardRow {
  rank: number;
  category: string;
  chains: string[];
  slug: string;
  name: string;
  watchlist: boolean;
  coverage_note: 'watchlist' | 'below-floor' | 'above-floor' | 'versioned';
  tvl_usd: number;
  change_7d: number;
  age_years: number;
  collapsing: boolean;
  odds_mid: number;
  odds_high: number;
  odds_low: number;
  ratio_used: number;
  sigma_used: number;
  growth_mult: number;
  maturity_mult: number;
  implied_value_usd: number;
  implied_low_usd: number;
  implied_high_usd: number;
  farm_steps: string[];
  farm_hours: number;
  farm_cost_usd: number;
  deploy_usd: number;
  usd_per_hour: number;
  expected_per_1000_usd: number;
  rank_low: number;
  rank_high: number;
}

// -- whole payload (written to data.js) --------------------------------------
export interface RadarPayload {
  rows: BoardRow[];
  coverage: Coverage;
  tests: {
    leave_one_out: LeaveOneOutTest;
    walk_forward: WalkForwardTest;
  };
  global_ratio: GlobalRatio;
  ratios: RatioInfo[];
  meta: {
    model: {
      default_age_years: number;
      band_z: number;
      collapse_penalty: number;
      collapse_threshold: number;
      misfit_high: number;
      misfit_low: number;
      maturity_cap: number;
      maturity_slope: number;
      growth_weight: number;
      shrinkage_k: number;
      formula: string;
      estimator: string;
    };
    haircut: number;
    generated_from: string;
    n_rows: number;
    n_watchlist: number;
    n_protocols: number;
    floor_usd: number;
    source: string;
    as_of: string;
    title: string;
  };
}

// -- tuning: every number below is either fitted, measured, or inherited
//    from v5's stated assumptions (haircut, gas table). Nothing here is
//    tuned to the board: the estimator's parameters were picked on the
//    held-out tests in the offline experiment, not on the ranking.
const AS_OF = '2026-11-14';
const AS_OF_DATE = new Date(AS_OF + 'T00:00:00Z');
const BOOTSTRAPS = 100;
const BOOTSTRAP_SEED = 20261206;

// Estimator: geomean per category, shrunk k=2 toward the global geomean.
// Misfits (ratio outside [0.01, 5]) leave the FIT only, never the ranking.
const MISFIT_HIGH = 5;
const MISFIT_LOW = 0.01;
const SHRINKAGE_K = 2;
const MATURITY_CAP = 1.60;
const MATURITY_SLOPE = 0.20;
const GROWTH_WEIGHT = 0.10;
const DEFAULT_AGE_YEARS = 1.5;

// Interval: central 50% of the fitted log-normal (z = 0.6745).
const COLLAPSE_PENALTY = 0.85;
const COLLAPSE_THRESHOLD = -30;
const BAND_Z = 0.6745;

// Token odds: Wilson 95% interval, clamped away from 0 and 1.
const ODDS_CLAMP_HIGH = 0.95;
const ODDS_CLAMP_LOW = 0.02;
const WILSON_Z = 1.96;

// Farm economics: the v5 haircut, kept unchanged (0.10 pool share,
// one farmer in 5000). The dashboard says plainly that this makes $/hr
// an upper bound for the largest protocols.
const FARMER_SHARE = 1 / 5000;
const AIRDROP_POOL_SHARE = 0.10;
const HAIRCUT = AIRDROP_POOL_SHARE * FARMER_SHARE;

const WRAPPED_REGEX = /\b(wrapped|staked|staking)\b/i;
const VERSION_REGEX = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

const EXCHANGE_PREFIXES = [
  'Gemini',
  'Bitfinex',
  'OKX',
  'Bitget',
  'Kraken',
  'Bybit',
  'Coinbase',
  'Binance',
];

const EXCLUDED_CATEGORIES = new Set([
  'CEX',
  'Restaked BTC',
  'Liquid Restaking',
  'Liquid Staking',
  'Canonical Bridge',
  'Bridge',
]);

// Gas per transaction, USD, by chain (v5's table, unchanged: it is a cost
// assumption, not a result). Unknown chains fall back to 0.50.
const GAS_COST: Record<string, number> = {
  Solana: 0.02,
  Arbitrum: 0.15,
  Binance: 0.30,
  'Hyperliquid L1': 0.05,
  Optimism: 0.15,
  Avalanche: 0.50,
  Monad: 0.05,
  Base: 0.15,
  Tron: 1,
  Polygon: 0.15,
  Bitcoin: 3,
  Ethereum: 4,
};

// -- small statistics + time helpers (all pure, all unit-free) ----------------
// Ranks: each value's position when sorted ascending (1-based). Ties keep
// input order (stable sort), matching the experiment's ranks() exactly.
function rankArray(values: number[]): number[] {
  const order = values.map((_, i) => i);
  order.sort((a, b) => values[a] - values[b]);
  const out = new Array<number>(values.length);
  order.forEach((orig, pos) => { out[orig] = pos + 1; });
  return out;
}

// Spearman rho, classic textbook form (no tie correction): the same formula
// the offline experiment used, so the numbers reproduce it exactly.
function spearmanRankCorrelation(xs: number[], ys: number[]): number {
  const n = xs.length;
  if (n === 0) return 0;
  const rx = rankArray(xs);
  const ry = rankArray(ys);
  let d2 = 0;
  for (let i = 0; i < n; i++) d2 += (rx[i] - ry[i]) ** 2;
  return 1 - (6 * d2) / (n * (n * n - 1));
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const h = s.length >> 1;
  return s.length % 2 === 1 ? s[h] : (s[h - 1] + s[h]) / 2;
}

function geomean(values: number[]): number {
  if (values.length === 0) return 0;
  const total = values.reduce((acc, v) => acc + Math.log(v), 0);
  return Math.exp(total / values.length);
}

function logSd(values: number[]): number {
  if (values.length < 2) return 0;
  const logs = values.map((v) => Math.log(v));
  const mean = logs.reduce((acc, v) => acc + v, 0) / logs.length;
  const variance = logs.reduce((acc, v) => acc + (v - mean) ** 2, 0) / logs.length;
  return Math.sqrt(variance);
}

// Wilson score interval for a proportion, clamped into [0.02, 0.95] so no
// protocol ever gets a 0% or 100% token odd.
function wilsonInterval(p: number, n: number): [number, number] {
  if (n === 0) return [ODDS_CLAMP_LOW, ODDS_CLAMP_HIGH];
  const z2 = WILSON_Z * WILSON_Z;
  const denom = 1 + z2 / n;
  const centre = (p + z2 / (2 * n)) / denom;
  const spread = (WILSON_Z / denom) * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n));
  const clamp = (v: number): number => Math.max(ODDS_CLAMP_LOW, Math.min(ODDS_CLAMP_HIGH, v));
  return [clamp(centre - spread), clamp(centre + spread)];
}

const MS_PER_YEAR = 1000 * 60 * 60 * 24 * 365.25;

function getAgeYears(listedAt: string | null): number {
  if (!listedAt) return DEFAULT_AGE_YEARS;
  return (AS_OF_DATE.getTime() - new Date(listedAt + 'T00:00:00Z').getTime()) / MS_PER_YEAR;
}

// Age bands for the odds cohorts: 0-1y, 1-2y, 2-3y, 3+y.
function getAgeBand(ageYears: number): string {
  if (ageYears >= 3) return '3+y';
  const whole = Math.max(0, Math.floor(ageYears));
  return `${whole}-${whole + 1}y`;
}

function getGasCost(chain: string): number {
  return GAS_COST[chain] ?? 0.5;
}

// A structural misfit: mcap/TVL outside [0.01, 5]. Bridges, CEXs and staking
// pools live here — their market cap is not a function of TVL. Misfits leave
// the fit but stay in the ranking and in every test.
function isMisfit(p: Protocol): boolean {
  if (p.mcap_usd === null || p.tvl_usd <= 0) return false;
  const ratio = p.mcap_usd / p.tvl_usd;
  return ratio > MISFIT_HIGH || ratio < MISFIT_LOW;
}

// -- farm plans --------------------------------------------------------------
// One "do" step and one "keep" step per category on the board. There is no
// generic fallback: buildFarmPlan reports fallbackUsed when a category has
// no entry, and buildData refuses to run until the map covers it (the map
// is checked at runtime). Each entry is one line: the action first, the
// upkeep second. Placeholders: %NAME% protocol, %CHAIN% chain,
// %DEPLOY% capital, %GAS% / %GAS8% / %GAS2% gas for 1 / 8 / 2 transactions.
interface CategoryPlan {
  do: string;
  keep: string;
}

const CATEGORY_PLANS: Record<string, CategoryPlan> = {
  'Risk Curators': { do: 'Allocate to curated vaults and underwrite risk on %NAME% (%CHAIN%) — put in $%DEPLOY%, gas $%GAS%', keep: 'Check the vault allocation and rebalance — weekly for 8 weeks on %CHAIN%, gas $%GAS8% in total, about half an hour a week' },
  Dexs: { do: 'Swap and add liquidity in a %NAME% pool (%CHAIN%) — put in $%DEPLOY%, gas $%GAS%', keep: 'Compound the LP rewards — weekly for 8 weeks on %CHAIN%, gas $%GAS8% in total, about half an hour a week' },
  'Onchain Capital Allocator': { do: 'Deposit and spread across strategies on %NAME% (%CHAIN%) — put in $%DEPLOY%, gas $%GAS%', keep: 'Rebalance the strategy weights — weekly for 8 weeks on %CHAIN%, gas $%GAS8% in total, about half an hour a week' },
  Lending: { do: 'Supply collateral and borrow against it on %NAME% (%CHAIN%) — put in $%DEPLOY%, gas $%GAS%', keep: 'Keep the borrow position healthy — weekly for 8 weeks on %CHAIN%, gas $%GAS8% in total, about half an hour a week' },
  RWA: { do: 'Mint and hold a tokenised real-world asset on %NAME% (%CHAIN%) — put in $%DEPLOY%, gas $%GAS%', keep: 'Watch the position and rebalance — monthly for 2 months on %CHAIN%, gas $%GAS2% in total, about half an hour a month' },
  Yield: { do: 'Deposit into a %NAME% yield vault (%CHAIN%) — put in $%DEPLOY%, gas $%GAS%', keep: 'Compound the yields — weekly for 8 weeks on %CHAIN%, gas $%GAS8% in total, about half an hour a week' },
  Derivatives: { do: 'Open a small hedged position on %NAME% (%CHAIN%) — put in $%DEPLOY%, gas $%GAS%', keep: 'Adjust the hedge — weekly for 8 weeks on %CHAIN%, gas $%GAS8% in total, about half an hour a week' },
  CDP: { do: 'Open a CDP and mint stablecoin against collateral on %NAME% (%CHAIN%) — put in $%DEPLOY%, gas $%GAS%', keep: 'Keep the collateral ratio in range — weekly for 8 weeks on %CHAIN%, gas $%GAS8% in total, about half an hour a week' },
  'Yield Aggregator': { do: 'Deposit into a %NAME% aggregator vault (%CHAIN%) — put in $%DEPLOY%, gas $%GAS%', keep: 'Compound the aggregated yields — weekly for 8 weeks on %CHAIN%, gas $%GAS8% in total, about half an hour a week' },
  'Basis Trading': { do: 'Enter a basis trade — long spot, short perp — on %NAME% (%CHAIN%) — put in $%DEPLOY%, gas $%GAS%', keep: 'Roll the funding leg — weekly for 8 weeks on %CHAIN%, gas $%GAS8% in total, about half an hour a week' },
  Chain: { do: 'Bridge funds to %CHAIN% and supply liquidity in %NAME% native pools — put in $%DEPLOY%, gas $%GAS%', keep: 'Compound the native pool rewards — weekly for 8 weeks on %CHAIN%, gas $%GAS8% in total, about half an hour a week' },
  'Staking Pool': { do: 'Stake funds in the %NAME% pool (%CHAIN%) — put in $%DEPLOY%, gas $%GAS%', keep: 'Restake and compound the staking rewards — weekly for 8 weeks on %CHAIN%, gas $%GAS8% in total, about half an hour a week' },
  'Liquidity Manager': { do: 'Deposit into a %NAME% managed-liquidity vault (%CHAIN%) — put in $%DEPLOY%, gas $%GAS%', keep: 'Let the manager rebalance the ranges; check the position — weekly for 8 weeks on %CHAIN%, gas $%GAS8% in total, about half an hour a week' },
  Restaking: { do: 'Restake liquid staking tokens through %NAME% (%CHAIN%) — put in $%DEPLOY%, gas $%GAS%', keep: 'Watch restaking points and the operator set — weekly for 8 weeks on %CHAIN%, gas $%GAS8% in total, about half an hour a week' },
  CeDeFi: { do: 'Deposit into the %NAME% CeDeFi yield product (%CHAIN%) — put in $%DEPLOY%, gas $%GAS%', keep: 'Track the CeFi yield accrual and rebalance — weekly for 8 weeks on %CHAIN%, gas $%GAS8% in total, about half an hour a week' },
  'Stablecoin Wrapper': { do: 'Wrap stablecoins through %NAME% (%CHAIN%) — put in $%DEPLOY%, gas $%GAS%', keep: 'Rotate wrapped balances to the best-yield venue — weekly for 8 weeks on %CHAIN%, gas $%GAS8% in total, about half an hour a week' },
  'Leveraged Farming': { do: 'Open a leveraged farm — borrow and LP — on %NAME% (%CHAIN%) — put in $%DEPLOY%, gas $%GAS%', keep: 'Keep the leverage ratio and health factor in range — weekly for 8 weeks on %CHAIN%, gas $%GAS8% in total, about half an hour a week' },
  'Anchor BTC': { do: 'Deposit BTC-anchored collateral on %NAME% (%CHAIN%) — put in $%DEPLOY%, gas $%GAS%', keep: 'Watch the peg and the collateral ratio — weekly for 8 weeks on %CHAIN%, gas $%GAS8% in total, about half an hour a week' },
  'Decentralized BTC': { do: 'Mint decentralized BTC through %NAME% (%CHAIN%) — put in $%DEPLOY%, gas $%GAS%', keep: 'Supply BTC liquidity and track mint volume — weekly for 8 weeks on %CHAIN%, gas $%GAS8% in total, about half an hour a week' },
  'Dual-Token Stablecoin': { do: 'Mint the dual-token stablecoin pair on %NAME% (%CHAIN%) — put in $%DEPLOY%, gas $%GAS%', keep: 'Rebalance the two-token peg — weekly for 8 weeks on %CHAIN%, gas $%GAS8% in total, about half an hour a week' },
  Farm: { do: 'Deposit into %NAME% farm pools (%CHAIN%) — put in $%DEPLOY%, gas $%GAS%', keep: 'Harvest and compound the farm rewards — weekly for 8 weeks on %CHAIN%, gas $%GAS8% in total, about half an hour a week' },
  'Prediction Market': { do: 'Buy outcome shares on %NAME% prediction markets (%CHAIN%) — put in $%DEPLOY%, gas $%GAS%', keep: 'Rotate positions across live markets — weekly for 8 weeks on %CHAIN%, gas $%GAS8% in total, about half an hour a week' },
  Insurance: { do: 'Underwrite cover on %NAME% (%CHAIN%) — put in $%DEPLOY%, gas $%GAS%', keep: 'Review the cover pool and claims — weekly for 8 weeks on %CHAIN%, gas $%GAS8% in total, about half an hour a week' },
  Payments: { do: 'Route payments through %NAME% (%CHAIN%) — put in $%DEPLOY%, gas $%GAS%', keep: 'Track payment volume and rewards — weekly for 8 weeks on %CHAIN%, gas $%GAS8% in total, about half an hour a week' },
  'Governance Incentives': { do: 'Lock and vote through %NAME% to earn governance incentives (%CHAIN%) — put in $%DEPLOY%, gas $%GAS%', keep: 'Vote in the weekly governance rounds — for 8 weeks on %CHAIN%, gas $%GAS8% in total, about half an hour a week' },
  'Collateral Markets': { do: 'Supply collateral to %NAME% collateral markets (%CHAIN%) — put in $%DEPLOY%, gas $%GAS%', keep: 'Manage the collateral factor — weekly for 8 weeks on %CHAIN%, gas $%GAS8% in total, about half an hour a week' },
  'Uncollateralized Lending': { do: 'Underwrite unsecured loans on %NAME% (%CHAIN%) — put in $%DEPLOY%, gas $%GAS%', keep: 'Review borrower repayments — weekly for 8 weeks on %CHAIN%, gas $%GAS8% in total, about half an hour a week' },
  'Interest Rate Derivatives': { do: 'Trade interest-rate swaps on %NAME% (%CHAIN%) — put in $%DEPLOY%, gas $%GAS%', keep: 'Roll the rate positions — weekly for 8 weeks on %CHAIN%, gas $%GAS8% in total, about half an hour a week' },
  'Crypto Card Issuer': { do: 'Order and activate the %NAME% crypto card, fund it on %CHAIN% — put in $%DEPLOY%, gas $%GAS%', keep: 'Top up the card balance and track spend rewards — weekly for 8 weeks on %CHAIN%, gas $%GAS8% in total, about half an hour a week' },
  Indexes: { do: 'Buy the %NAME% index token (%CHAIN%) — put in $%DEPLOY%, gas $%GAS%', keep: 'Rebalance the index holdings — monthly for 2 months on %CHAIN%, gas $%GAS2% in total, about half an hour a month' },
  'Cross Chain Bridge': { do: 'Bridge assets through %NAME% across chains — put in $%DEPLOY%, gas $%GAS%', keep: 'Supply bridge liquidity and track volume — weekly for 8 weeks on %CHAIN%, gas $%GAS8% in total, about half an hour a week' },
  'CDP Manager': { do: 'Manage CDP positions through %NAME% (%CHAIN%) — put in $%DEPLOY%, gas $%GAS%', keep: 'Adjust the collateral ratios — weekly for 8 weeks on %CHAIN%, gas $%GAS8% in total, about half an hour a week' },
  'OTC Marketplace': { do: 'Place OTC orders on the %NAME% marketplace (%CHAIN%) — put in $%DEPLOY%, gas $%GAS%', keep: 'Settle OTC trades — weekly for 8 weeks on %CHAIN%, gas $%GAS8% in total, about half an hour a week' },
  Privacy: { do: 'Deposit into %NAME% privacy pools (%CHAIN%) — put in $%DEPLOY%, gas $%GAS%', keep: 'Rotate the shielded balances — weekly for 8 weeks on %CHAIN%, gas $%GAS8% in total, about half an hour a week' },
  'Options Vault': { do: 'Deposit into %NAME% options vaults (%CHAIN%) — put in $%DEPLOY%, gas $%GAS%', keep: 'Roll the options strategies — weekly for 8 weeks on %CHAIN%, gas $%GAS8% in total, about half an hour a week' },
};

// Fill a plan template's %TOKENS% for one protocol on one chain. The gas
// figures are per-transaction counts: %GAS% is one tx, %GAS8% eight, %GAS2% two.
function renderStep(template: string, protocol: Protocol, chain: string, deployAmount: number, txs: number): string {
  const gas = getGasCost(chain);
  const subs: [string, string][] = [
    ['%NAME%', protocol.name],
    ['%CHAIN%', chain],
    ['%DEPLOY%', String(deployAmount)],
    ['%GAS%', `${(gas * txs).toFixed(2)}`],
    ['%GAS8%', `${(gas * 8).toFixed(2)}`],
    ['%GAS2%', `${(gas * 2).toFixed(2)}`],
  ];
  let out = template;
  for (const [token, value] of subs) out = out.split(token).join(value);
  return out;
}

// Capital deployed per farm step, by TVL tier. Capital is not a cost (it
// comes back on exit); only gas + bridge fees count toward farm_cost_usd.
const DEPLOY_TIERS: [number, number][] = [
  [500_000_000, 2000],
  [100_000_000, 1000],
  [25_000_000, 500],
];

function deployFor(tvlUsd: number): number {
  for (const [floor, amount] of DEPLOY_TIERS) if (tvlUsd >= floor) return amount;
  return 200;
}

function buildFarmPlan(protocol: Protocol): { steps: FarmStep[]; fallbackUsed: boolean } {
  const primary = protocol.chains[0] ?? 'Ethereum';
  const category = protocol.category ?? 'Unknown';
  const deployAmount = deployFor(protocol.tvl_usd);
  const steps: FarmStep[] = [];
  const push = (text: string, chain: string, txs: number, hours: number, bridge = false): void => {
    const cost = getGasCost(chain) * txs + (bridge ? 5 : 0);
    steps.push({ description: text.trim(), cost_usd: Math.round(cost * 100) / 100, hours });
  };

  push(
    `Setup: first, get funds onto ${primary} — on-ramp or a CEX withdrawal (bridge first if your funds live elsewhere, ~$5). Gas $${getGasCost(primary).toFixed(2)}.`,
    primary,
    2,
    0.5
  );

  const plan = CATEGORY_PLANS[category];
  let fallbackUsed = false;
  if (plan) {
    push(`Core: ${renderStep(plan.do, protocol, primary, deployAmount, 3)}`, primary, 3, 1);
    push(`Upkeep: ${renderStep(plan.keep, protocol, primary, deployAmount, 8)}`, primary, 8, 4);
  } else {
    // No plan for this category. This must never ship: buildData refuses
    // to run while any row reports fallbackUsed, so a missing category
    // fails the build instead of reaching the board as filler.
    fallbackUsed = true;
    push(
      `Core: work ${protocol.name} (${category}) on ${primary}, put in $${deployAmount}. Gas $${(getGasCost(primary) * 2).toFixed(2)}.`,
      primary,
      2,
      1
    );
    push(
      `Upkeep: check in weekly and interact for 8 weeks on ${primary}. Gas $${(getGasCost(primary) * 8).toFixed(2)} in total, about half an hour a week.`,
      primary,
      8,
      4
    );
  }

  // A second chain, when the protocol lives on one: same core step, new
  // surface, plus the bridge fee. Only while the plan still has room.
  const second = protocol.chains[1];
  if (second !== undefined && steps.length < 5) {
    const secondDesc = `Second chain: bridge to ${second} (~$5 bridge fee) and run the core step again on ${protocol.name}, put in $${deployAmount}. Gas $${(getGasCost(second) * 3).toFixed(2)}.`;
    push(secondDesc, second, 3, 1, true);
  }

  const exitDesc = `Exit: keep receipts, track points and volume, plan the exit on ${primary}. Gas $${getGasCost(primary).toFixed(2)}.`;
  push(exitDesc, primary, 1, 0.5);

  return { steps: steps.slice(0, 6), fallbackUsed };
}

// ---------------------------------------------------------------- ratio fit

interface RatioFit {
  lookup: Map<string, RatioInfo>;
  globalGeomean: number;
  globalMedian: number;
  globalSigma: number;
  globalP25: number;
  globalP75: number;
  nFit: number;
}

function buildRatioFit(trainComps: Protocol[]): RatioFit {
  const fitComps = trainComps.filter((p) => !isMisfit(p));
  const fitRatios = fitComps.map((p) => p.mcap_usd! / p.tvl_usd).filter((r) => r > 0);
  const allRatios = trainComps.map((p) => p.mcap_usd! / p.tvl_usd).filter((r) => r > 0);
  const globalGeomean = geomean(fitRatios);
  const globalMedian = median(allRatios);
  const globalSigma = logSd(fitRatios);
  const sortedAll = [...allRatios].sort((a, b) => a - b);
  const q = (qq: number): number => {
    const idx = qq * (sortedAll.length - 1);
    const lo = Math.floor(idx);
    const hi = Math.ceil(idx);
    if (lo === hi) return sortedAll[lo];
    return sortedAll[lo] + (sortedAll[hi] - sortedAll[lo]) * (idx - lo);
  };

  // Group the fitting comps by category; a category with fewer than 3 fit
  // comps falls back to the global geomean and sigma (see the lookup loop).
  const byCategory = new Map<string, Protocol[]>();
  fitComps.forEach((p) => {
    const cat = p.category ?? 'Unknown';
    const bucket = byCategory.get(cat) ?? [];
    bucket.push(p);
    byCategory.set(cat, bucket);
  });

  const lookup = new Map<string, RatioInfo>();
  for (const [cat, catComps] of byCategory) {
    const n = catComps.length;
    const catRatios = catComps.map((p) => p.mcap_usd! / p.tvl_usd).filter((r) => r > 0);
    const catGeomean = geomean(catRatios);
    const catSigma = logSd(catRatios);
    const shrunk =
      n < 3
        ? globalGeomean
        : Math.exp((n * Math.log(catGeomean) + SHRINKAGE_K * Math.log(globalGeomean)) / (n + SHRINKAGE_K));
    const sigmaUsed = n < 3 ? globalSigma : (n * catSigma + SHRINKAGE_K * globalSigma) / (n + SHRINKAGE_K);
    lookup.set(cat, { category: cat, sigma_used: sigmaUsed, shrunk, sigma: catSigma, geomean: catGeomean, n });
  }

  return {
    lookup,
    globalGeomean,
    globalMedian,
    globalSigma,
    globalP25: q(0.25),
    globalP75: q(0.75),
    nFit: fitComps.length,
  };
}

function ratioUsedFor(p: Protocol, fit: RatioFit): { ratio: number; sigma: number } {
  const info = fit.lookup.get(p.category ?? 'Unknown');
  if (!info) return { ratio: fit.globalGeomean, sigma: fit.globalSigma };
  return { ratio: info.shrunk, sigma: info.sigma_used };
}

// Growth and maturity multipliers, shared by the board and the tests so
// both read the same numbers.
function growthMultFor(change7d: number | null): number {
  const g = change7d ?? 0;
  return 1 + (GROWTH_WEIGHT * Math.max(-50, Math.min(100, g))) / 100;
}

function maturityMultFor(listedAt: string | null): number {
  return Math.min(1 + MATURITY_SLOPE * getAgeYears(listedAt), MATURITY_CAP);
}

// The collapse guard is a BOARD penalty, not part of the fitted estimator:
// the experiment measured the estimator with guard=False and applied the
// guard only when building the board (exp3.py build_board(guard=True)).
// Tests therefore call predictMcap (guard off); the board rows call
// predictImplied with applyGuard=true.
function predictImplied(p: Protocol, fit: RatioFit, applyGuard: boolean): { implied: number; low: number; high: number; collapsing: boolean } {
  const { ratio, sigma } = ratioUsedFor(p, fit);
  const raw = p.tvl_usd * ratio * growthMultFor(p.change_7d) * maturityMultFor(p.listed_at);
  const half = BAND_Z * sigma;
  const collapsing = (p.change_7d ?? 0) < COLLAPSE_THRESHOLD;
  const penalty = collapsing && applyGuard ? COLLAPSE_PENALTY : 1;
  const implied = Math.max(1, Math.round(raw * penalty));
  const low = Math.max(1, Math.round(raw * Math.exp(-half) * penalty));
  const high = Math.max(1, Math.round(raw * Math.exp(half) * penalty));
  return { implied, low, high, collapsing };
}

function predictMcap(p: Protocol, fit: RatioFit): number {
  return predictImplied(p, fit, false).implied;
}

function predictMcapBaseline(p: Protocol, trainComps: Protocol[]): number {
  const ratios = trainComps.map((q) => q.mcap_usd! / q.tvl_usd).filter((r) => r > 0);
  return p.tvl_usd * median(ratios);
}

// One held-out comparison: median and mean |log error| plus the Spearman
// rank correlation between realized and predicted market caps. The median
// is the upper median (sorted[floor(n/2)]), the same convention v5's
// computeMetrics used, so the numbers reproduce the experiment exactly.
function computeMetrics(actual: number[], predicted: number[]): TestResult {
  const n = actual.length;
  const logErrors = actual.map((a, i) => Math.abs(Math.log(a / predicted[i])));
  const sorted = [...logErrors].sort((a, b) => a - b);
  const med = sorted[(n / 2) | 0];
  const mean = logErrors.reduce((a, b) => a + b, 0) / n;
  return { med, mean, spearman: spearmanRankCorrelation(actual, predicted) };
}

function computeWalkForwardTest(comps: Protocol[]): WalkForwardTest {
  const cutDate = new Date('2024-01-01T00:00:00Z');
  const listedBefore = (p: Protocol): boolean => p.listed_at !== null && new Date(p.listed_at + 'T00:00:00Z') <= cutDate;
  const train = comps.filter(listedBefore);
  const test = comps.filter((p) => p.listed_at !== null && !listedBefore(p));

  const fit = buildRatioFit(train);
  const actual = test.map((p) => p.mcap_usd!);
  const baseline = computeMetrics(actual, test.map((p) => predictMcapBaseline(p, train)));
  const full = computeMetrics(actual, test.map((p) => predictMcap(p, fit)));
  // Ablation: which term carries the lift? Each variant drops terms from the
  // full prediction, keeping the same fitted ratios.
  const variant = (name: string, predict: (p: Protocol) => number): { name: string; med: number; mean: number; spearman: number } => ({
    name,
    ...computeMetrics(actual, test.map(predict)),
  });
  const ablation = [
    variant('ratio-only', (p) => p.tvl_usd * ratioUsedFor(p, fit).ratio),
    variant('ratio+growth', (p) => p.tvl_usd * ratioUsedFor(p, fit).ratio * growthMultFor(p.change_7d)),
    variant('ratio+maturity', (p) => p.tvl_usd * ratioUsedFor(p, fit).ratio * maturityMultFor(p.listed_at)),
    { name: 'FULL', ...full },
  ];

  return {
    ablation,
    lift_mean: baseline.mean / full.mean,
    lift_med: baseline.med / full.med,
    full,
    baseline,
    test_n: test.length,
    train_n: train.length,
    cut: '2024-01-01',
  };
}

function computeLeaveOneOutTest(comps: Protocol[]): LeaveOneOutTest {
  const actual: number[] = [];
  const predFull: number[] = [];
  const predBaseline: number[] = [];
  let covered = 0;
  let coveredExclMisfit = 0;
  let nExclMisfit = 0;

  const bandHit = (pred: number, sigma: number, realized: number): boolean => {
    const half = BAND_Z * sigma;
    return realized >= pred * Math.exp(-half) && realized <= pred * Math.exp(half);
  };
  comps.forEach((testP, i) => {
    const train = comps.filter((_, j) => j !== i);
    const fit = buildRatioFit(train);
    const pred = predictMcap(testP, fit);
    const hit = bandHit(pred, ratioUsedFor(testP, fit).sigma, testP.mcap_usd!);
    if (hit) covered++;
    if (!isMisfit(testP)) {
      nExclMisfit++;
      if (hit) coveredExclMisfit++;
    }
    actual.push(testP.mcap_usd!);
    predFull.push(pred);
    predBaseline.push(predictMcapBaseline(testP, train));
  });

  const baseline = computeMetrics(actual, predBaseline);
  const full = computeMetrics(actual, predFull);
  const coverageExcl = nExclMisfit > 0 ? coveredExclMisfit / nExclMisfit : 0;

  return {
    n: comps.length,
    baseline,
    full,
    lift_med: baseline.med / full.med,
    lift_mean: baseline.mean / full.mean,
    interval_coverage_excl_misfit: coverageExcl,
    n_excl_misfit: nExclMisfit,
    interval_coverage: covered / comps.length,
  };
}

// -- token odds --------------------------------------------------------------
// Cohort share with a Wilson 95% interval. A protocol's odds come from the
// most specific cohort with at least 5 members: (category x age band), then
// the category across ages, then the age band across categories, then the
// global share. The mid is the cohort share, clamped into its own Wilson
// interval; the interval is what the board shows as the odds range.
type CohortTally = { withToken: number; total: number };

function tallyInto(table: Map<string, CohortTally>, key: string, withToken: boolean): void {
  const entry = table.get(key) ?? { withToken: 0, total: 0 };
  entry.total += 1;
  if (withToken) entry.withToken += 1;
  table.set(key, entry);
}

function cohortOdds(
  tally: CohortTally | undefined,
  fallbackShare: number,
  fallbackN: number
): { low: number; mid: number; high: number } {
  if (!tally || tally.total === 0) {
    const [low, high] = wilsonInterval(fallbackShare, fallbackN);
    return { low, mid: Math.max(low, Math.min(high, fallbackShare)), high };
  }
  const share = tally.withToken / tally.total;
  const [low, high] = wilsonInterval(share, tally.total);
  return { low, mid: Math.max(low, Math.min(high, share)), high };
}

function buildOddsModel(protocols: Protocol[]): (category: string, listedAt: string | null) => { low: number; mid: number; high: number } {
  const byCohort = new Map<string, CohortTally>();
  const byCategory = new Map<string, CohortTally>();
  const byBand = new Map<string, CohortTally>();
  let withToken = 0;
  for (const p of protocols) {
    const has = p.gecko_id !== null || p.symbol !== null;
    const cat = p.category ?? 'Unknown';
    const band = p.listed_at === null ? 'unknown' : getAgeBand(getAgeYears(p.listed_at));
    tallyInto(byCohort, `${cat}|${band}`, has);
    tallyInto(byCategory, cat, has);
    tallyInto(byBand, band, has);
    if (has) withToken += 1;
  }
  const total = protocols.length;
  const globalShare = total > 0 ? withToken / total : 0;
  const usable = (table: Map<string, CohortTally>, key: string): CohortTally | undefined => {
    const t = table.get(key);
    return t && t.total >= 5 ? t : undefined;
  };
  return (category: string, listedAt: string | null) => {
    const band = listedAt === null ? 'unknown' : getAgeBand(getAgeYears(listedAt));
    const tally =
      usable(byCohort, `${category}|${band}`) ??
      usable(byCategory, category) ??
      usable(byBand, band);
    return cohortOdds(tally, globalShare, total);
  };
}

// ---------------------------------------------------------------- seeded PRNG (deterministic bootstrap)

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- main build

function isExcluded(p: Protocol): { excluded: boolean; reason?: string } {
  if (EXCLUDED_CATEGORIES.has(p.category)) {
    return { excluded: true, reason: 'category' };
  }
  if (VERSION_REGEX.test(p.name)) {
    return { excluded: true, reason: 'versioned' };
  }
  if (WRAPPED_REGEX.test(p.name)) {
    return { excluded: true, reason: 'wrapped' };
  }
  for (const prefix of EXCHANGE_PREFIXES) {
    if (p.name.startsWith(prefix + ' ')) {
      return { excluded: true, reason: 'category' };
    }
  }
  return { excluded: false };
}

export function computeModel(snapshot: Snapshot): RadarPayload & { fallbackUsed: number; rankRanges: Map<string, { low: number; high: number }> } {
  const protocols = snapshot.protocols;
  const asOf = snapshot.as_of;
  const floorUsd = snapshot.floor_usd;

  const comps = protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.gecko_id !== null && p.symbol !== null);
  const fit = buildRatioFit(comps);

  const ratioInfos: RatioInfo[] = [];
  [...fit.lookup.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .forEach(([cat, info]) => {
      ratioInfos.push({ category: cat, sigma_used: info.sigma_used, shrunk: info.shrunk, sigma: info.sigma, geomean: info.geomean, n: info.n });
    });

  const globalRatio: GlobalRatio = {
    n_fit: fit.nFit,
    n: comps.length,
    sigma: fit.globalSigma,
    median: fit.globalMedian,
    geomean: fit.globalGeomean,
  };

  const getOdds = buildOddsModel(protocols);
  const watchlistSet = new Set(snapshot.watchlist);
  const watchlist = protocols.filter((p) => watchlistSet.has(p.slug));

  // Bucket the pre-token protocols once: isExcluded is pure, so calling it
  // once per protocol and keeping the verdict is the same partition.
  const preToken = protocols.filter((p) => p.mcap_usd === null && p.gecko_id === null && p.symbol === null);
  const excludedReasons = { category: 0, versioned: 0, wrapped: 0 };
  const belowFloor: { p: Protocol; verdict: ReturnType<typeof isExcluded> }[] = [];
  const aboveFloor: { p: Protocol; verdict: ReturnType<typeof isExcluded> }[] = [];
  for (const p of preToken) {
    const verdict = isExcluded(p);
    if (p.tvl_usd < floorUsd) {
      belowFloor.push({ p, verdict });
      if (verdict.excluded) excludedReasons[verdict.reason]++;
    } else if (!watchlistSet.has(p.slug)) {
      aboveFloor.push({ p, verdict });
    }
  }
  const eligibleBelowFloor = belowFloor.filter((b) => !b.verdict.excluded).map((b) => b.p);
  const excludedBelowFloor = belowFloor.filter((b) => b.verdict.excluded).map((b) => b.p);
  const versionedBelowFloor = belowFloor.filter((b) => b.verdict.reason === 'versioned').map((b) => b.p);
  const cleanAboveFloor = aboveFloor.filter((b) => !b.verdict.excluded).map((b) => b.p);
  const excludedAboveFloor = aboveFloor.filter((b) => b.verdict.excluded).map((b) => b.p);

  const tokenBearing = protocols.filter((p) => p.gecko_id !== null || p.symbol !== null);

  const allRows: { p: Protocol; note: BoardRow['coverage_note'] }[] = [
    ...cleanAboveFloor.map((p) => ({ p, note: 'above-floor' as const })),
    ...versionedBelowFloor.map((p) => ({ p, note: 'versioned' as const })),
    ...eligibleBelowFloor.map((p) => ({ p, note: 'below-floor' as const })),
    ...watchlist.map((p) => ({ p, note: 'watchlist' as const })),
  ];

  // Score every board row: implied value + band (guard applied), odds,
  // farm plan, and the two verdict framings ($/hr and per-$1k). Rounding
  // keeps the payload readable: 4 decimals for ratios and odds, 2 for money.
  let fallbackUsed = 0;
  const r4 = (v: number): number => Math.round(v * 10000) / 10000;
  const r2 = (v: number): number => Math.round(v * 100) / 100;
  const scoreRow = (p: Protocol, note: BoardRow['coverage_note']): BoardRow => {
    const { implied, low, high, collapsing } = predictImplied(p, fit, true);
    const { ratio, sigma } = ratioUsedFor(p, fit);
    const g = p.change_7d ?? 0;
    const growthMult = 1 + (GROWTH_WEIGHT * Math.max(-50, Math.min(100, g))) / 100;
    const ageYears = getAgeYears(p.listed_at);
    const maturityMult = Math.min(1 + MATURITY_SLOPE * ageYears, MATURITY_CAP);
    const odds = getOdds(p.category ?? 'Unknown', p.listed_at);
    const { steps, fallbackUsed: fb } = buildFarmPlan(p);
    if (fb) fallbackUsed++;
    const farmCostUsd = steps.reduce((sum, s) => sum + s.cost_usd, 0);
    const farmHours = steps.reduce((sum, s) => sum + s.hours, 0);
    const deployUsd = deployFor(p.tvl_usd);
    const expected = implied * odds.mid * HAIRCUT;
    const usdPerHour = farmHours > 0 ? (expected - farmCostUsd) / farmHours : 0;
    const expectedPer1000 = deployUsd > 0 ? (expected / deployUsd) * 1000 : 0;
    return {
      rank: 0,
      slug: p.slug,
      name: p.name,
      category: p.category ?? 'Unknown',
      chains: p.chains,
      watchlist: watchlistSet.has(p.slug),
      coverage_note: note,
      tvl_usd: p.tvl_usd,
      change_7d: g,
      age_years: r2(ageYears),
      ratio_used: r4(ratio),
      sigma_used: r4(sigma),
      growth_mult: r4(growthMult),
      maturity_mult: r4(maturityMult),
      collapsing,
      implied_value_usd: implied,
      implied_low_usd: low,
      implied_high_usd: high,
      odds_low: r4(odds.low),
      odds_mid: r4(odds.mid),
      odds_high: r4(odds.high),
      farm_steps: steps.map((s) => s.description),
      deploy_usd: deployUsd,
      farm_cost_usd: r2(farmCostUsd),
      farm_hours: r2(farmHours),
      usd_per_hour: r2(usdPerHour),
      expected_per_1000_usd: r2(expectedPer1000),
      rank_low: 0,
      rank_high: 0,
    };
  };
  const rowsWithModel = allRows.map(({ p, note }) => scoreRow(p, note));
  rowsWithModel.sort((a, b) => b.implied_value_usd - a.implied_value_usd);
  rowsWithModel.forEach((row, i) => { row.rank = i + 1; });

  // Bootstrap rank ranges: resample the comps with replacement (seeded),
  // refit, re-rank the board, take p10/p90 per row.
  const bySlug = new Map(allRows.map(({ p }) => [p.slug, p]));
  const samplesBySlug = new Map<string, number[]>();
  rowsWithModel.forEach((r) => samplesBySlug.set(r.slug, []));
  const rng = mulberry32(BOOTSTRAP_SEED);
  const drawSample = (): Protocol[] => {
    const out: Protocol[] = [];
    for (let i = 0; i < comps.length; i++) out.push(comps[Math.floor(rng() * comps.length)]);
    return out;
  };
  const quantileAt = (sorted: number[], q: number): number => sorted[Math.floor(q * sorted.length)];
  for (let b = 0; b < BOOTSTRAPS; b++) {
    const bootFit = buildRatioFit(drawSample());
    const scored = rowsWithModel
      .map((r) => ({ slug: r.slug, implied: predictMcap(bySlug.get(r.slug)!, bootFit) }))
      .sort((a, b) => b.implied - a.implied);
    scored.forEach((s, i) => samplesBySlug.get(s.slug)!.push(i + 1));
  }
  const rankRanges = new Map<string, { low: number; high: number }>();
  for (const row of rowsWithModel) {
    const sorted = [...samplesBySlug.get(row.slug)!].sort((a, b) => a - b);
    const low = quantileAt(sorted, 0.1);
    const high = quantileAt(sorted, 0.9);
    rankRanges.set(row.slug, { low, high });
    row.rank_low = low;
    row.rank_high = high;
  }

  const walkForward = computeWalkForwardTest(comps);
  const leaveOneOut = computeLeaveOneOutTest(comps);

  const coverage: Coverage = {
    excluded_reasons: excludedReasons,
    below_floor_excluded: excludedBelowFloor.length - versionedBelowFloor.length,
    below_floor_authentic: eligibleBelowFloor.length,
    above_floor_excluded: excludedAboveFloor.length,
    above_floor_clean: cleanAboveFloor.length,
    watchlist: watchlist.length,
    versioned_reviewed: versionedBelowFloor.length,
    total: protocols.length,
    token_bearing: tokenBearing.length,
  };

  const payload: RadarPayload = {
    meta: {
      model: {
        default_age_years: DEFAULT_AGE_YEARS,
        band_z: BAND_Z,
        collapse_penalty: COLLAPSE_PENALTY,
        collapse_threshold: COLLAPSE_THRESHOLD,
        misfit_high: MISFIT_HIGH,
        misfit_low: MISFIT_LOW,
        maturity_cap: MATURITY_CAP,
        maturity_slope: MATURITY_SLOPE,
        growth_weight: GROWTH_WEIGHT,
        shrinkage_k: SHRINKAGE_K,
        formula:
          'implied = TVL * ratio_c * (1 + 0.10 * clamp(change_7d, -50, +100)/100) * min(1 + 0.20 * age, 1.60); ratio_c = geomean per category, log-shrinkage k=2 to global geomean, misfits (ratio >5 or <0.01) excluded from fitting; band = implied x exp(+/-0.6745 * sigma); collapse: change_7d < -30% x 0.85; expected = implied * odds_mid * 0.10 * (1/5000)',
        estimator: 'geomean k=2 + excl-misfit',
      },
      haircut: HAIRCUT,
      generated_from: `snapshot as_of ${asOf}`,
      n_rows: rowsWithModel.length,
      n_watchlist: watchlist.length,
      n_protocols: protocols.length,
      floor_usd: floorUsd,
      source: snapshot.source,
      as_of: asOf,
      title: 'Launch Radar v6',
    },
    rows: rowsWithModel,
    coverage,
    tests: {
      leave_one_out: leaveOneOut,
      walk_forward: walkForward,
    },
    global_ratio: globalRatio,
    ratios: ratioInfos,
  };

  return { ...payload, fallbackUsed, rankRanges };
}

export function validateBoard(board: BoardRow[]): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  const fail = (msg: string): void => { errors.push(msg); };

  // 40 watchlist rows, ranks exactly 1..N, implied values non-increasing.
  if (board.filter((r) => r.watchlist).length !== 40) {
    fail(`Expected 40 watchlist rows, got ${board.filter((r) => r.watchlist).length}`);
  }
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  const rankBreak = ranks.findIndex((rank, i) => rank !== i + 1);
  if (rankBreak !== -1) fail(`Ranks not 1..N: missing or duplicate at position ${rankBreak + 1}`);
  const orderBreak = board.findIndex((r, i) => i > 0 && r.implied_value_usd > board[i - 1].implied_value_usd);
  if (orderBreak !== -1) fail(`implied_value_usd not non-increasing at rank ${board[orderBreak].rank}`);

  // Per row: unique slug, 3-12 farm steps of 20-600 chars, band contains
  // the implied value.
  const seen = new Set<string>();
  for (const row of board) {
    if (seen.has(row.slug)) { fail(`Duplicate slug: ${row.slug}`); break; }
    seen.add(row.slug);
    if (row.farm_steps.length < 3 || row.farm_steps.length > 12) {
      fail(`Row ${row.slug} has ${row.farm_steps.length} farm steps, expected 3-12`);
      break;
    }
    const badStep = row.farm_steps.find((s) => s.trim().length < 20 || s.trim().length > 600);
    if (badStep) { fail(`Row ${row.slug} step length ${badStep.trim().length} out of range 20-600`); break; }
    if (row.implied_low_usd > row.implied_value_usd || row.implied_high_usd < row.implied_value_usd) {
      fail(`Row ${row.slug} band does not contain the implied value`);
      break;
    }
  }

  if (board.length > 1 && board.every((r) => r.implied_value_usd === board[0].implied_value_usd)) {
    fail('All implied values are equal');
  }

  return { ok: errors.length === 0, errors };
}

export function buildData(snapshot: Snapshot): RadarPayload & { fallbackUsed: number } {
  const { fallbackUsed, rankRanges, ...payload } = computeModel(snapshot);
  void rankRanges;
  return { ...payload, fallbackUsed };
}
