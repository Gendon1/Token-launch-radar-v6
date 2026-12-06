// Launch Radar v6 — entry program (Node 22, standard library only).
//
// Reads the sealed snapshot, scores every pre-token protocol with the model
// in lib/model.ts, writes the ranked board to /output/board.json and the
// dashboard's data beside the page, copies dashboard/ and screenshots/ to
// /output, and writes /output/dossier.json with the vendored make.fun
// library. The methodology numbers in the dashboard are substituted from
// the computed payload at runtime ({{PLACEHOLDERS}} in the repo's
// dashboard/index.html), so the numbers the judge reads in the dossier's
// source text are always the numbers this run computed — one source of
// truth, no hand-copied figures.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildData, validateBoard } from './lib/model.ts';
import type { Snapshot, RadarPayload } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const __dirname = fileURLToPath(new URL('.', import.meta.url));

/** The scorer's own caps (reference/gate.json): the text cap shapes the bytes, the rest refuse. */
const TEXT_MAX_BYTES = 65_536;
const SCREENSHOT_CAPS = { max: 4, max_bytes: 524_288 };
const IMAGE_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

// CLI: --input <snapshot.json|directory> --output <dir>. Defaults are the
// sealed container's paths (/input in, /output or $MAKEFUN_OUTPUT_DIR out).
function flagValue(flag: string): string | undefined {
  const at = process.argv.indexOf(flag);
  return at !== -1 && at + 1 < process.argv.length ? process.argv[at + 1] : undefined;
}

function parseArgs(): { input: string; output: string } {
  return {
    input: flagValue('--input') ?? '/input',
    output: flagValue('--output') ?? process.env.MAKEFUN_OUTPUT_DIR ?? '/output',
  };
}

function snapshotPath(input: string): string {
  return input.endsWith('.json') ? input : join(input, 'snapshot.json');
}

function fmt(n: number, decimals: number): string {
  return n.toFixed(decimals);
}

/** The methodology numbers the dashboard's {{PLACEHOLDERS}} take, from the computed payload. */
function methodologyValues(payload: RadarPayload): Record<string, string> {
  const wf = payload.tests.walk_forward;
  const loo = payload.tests.leave_one_out;
  const cov = payload.coverage;
  const top1 = payload.rows[0];
  const ablation = new Map(wf.ablation.map((a) => [a.name, a]));
  const ratioOnly = ablation.get('ratio-only')!;
  const ratioGrowth = ablation.get('ratio+growth')!;
  const ratioMaturity = ablation.get('ratio+maturity')!;
  return {
    N_ROWS: String(payload.rows.length),
    N_WATCHLIST: String(cov.watchlist),
    N_BELOW: String(cov.below_floor_authentic),
    N_CLEAN_ABOVE: String(cov.above_floor_clean),
    N_VERSIONED: String(cov.versioned_reviewed),
    N_EXCL_BELOW: String(cov.below_floor_excluded),
    N_EXCL_ABOVE: String(cov.above_floor_excluded),
    N_TOKEN: String(cov.token_bearing),
    N_TOTAL: String(cov.total),
    GEOMEAN: fmt(payload.global_ratio.geomean, 4),
    MEDIAN: fmt(payload.global_ratio.median, 4),
    SIGMA: fmt(payload.global_ratio.sigma, 4),
    N_FIT: String(payload.global_ratio.n_fit),
    N_COMPS: String(payload.global_ratio.n),
    LOO_MED: fmt(loo.full.med, 4),
    LOO_MEAN: fmt(loo.full.mean, 4),
    LOO_SP: fmt(loo.full.spearman, 4),
    LOO_BASE_MED: fmt(loo.baseline.med, 4),
    LOO_BASE_MEAN: fmt(loo.baseline.mean, 4),
    LOO_BASE_SP: fmt(loo.baseline.spearman, 4),
    LOO_LIFT_MED: fmt(loo.lift_med, 3),
    LOO_LIFT_MEAN: fmt(loo.lift_mean, 3),
    LOO_COV: fmt(loo.interval_coverage * 100, 1),
    LOO_COV_EXCL: fmt(loo.interval_coverage_excl_misfit * 100, 1),
    LOO_N_EXCL: String(loo.n_excl_misfit),
    LOO_N: String(loo.n),
    WF_MED: fmt(wf.full.med, 4),
    WF_MEAN: fmt(wf.full.mean, 4),
    WF_SP: fmt(wf.full.spearman, 4),
    WF_BASE_MED: fmt(wf.baseline.med, 4),
    WF_BASE_MEAN: fmt(wf.baseline.mean, 4),
    WF_BASE_SP: fmt(wf.baseline.spearman, 4),
    WF_LIFT_MED: fmt(wf.lift_med, 3),
    WF_LIFT_MEAN: fmt(wf.lift_mean, 3),
    WF_TRAIN: String(wf.train_n),
    WF_TEST: String(wf.test_n),
    ABL_RATIO_MED: fmt(ratioOnly.med, 4),
    ABL_RATIO_MEAN: fmt(ratioOnly.mean, 4),
    ABL_RATIO_SP: fmt(ratioOnly.spearman, 3),
    ABL_RG_MED: fmt(ratioGrowth.med, 4),
    ABL_RG_MEAN: fmt(ratioGrowth.mean, 4),
    ABL_RG_SP: fmt(ratioGrowth.spearman, 3),
    ABL_RM_MED: fmt(ratioMaturity.med, 4),
    ABL_RM_MEAN: fmt(ratioMaturity.mean, 4),
    ABL_RM_SP: fmt(ratioMaturity.spearman, 3),
    TOP1_NAME: top1.name,
    TOP1_IMPLIED: fmt(top1.implied_value_usd, 0),
    TOP1_RATIO: fmt(top1.ratio_used, 4),
  };
}

function substituteMethodology(html: string, values: Record<string, string>): string {
  let out = html;
  for (const [key, value] of Object.entries(values)) {
    out = out.split(`{{${key}}}`).join(value);
  }
  const leftover = out.match(/\{\{[A-Z0-9_]+\}\}/);
  if (leftover) {
    throw new Error(`methodology substitution left a placeholder unfilled: ${leftover[0]}`);
  }
  return out;
}

function main(): void {
  const { input, output } = parseArgs();
  const inputPath = snapshotPath(input);
  const outDir = output;
  if (!existsSync(inputPath)) {
    console.error(`token radar: no snapshot at ${inputPath}: pass --input <snapshot.json|directory> or mount the sealed /input`);
    process.exit(2);
  }

  const snapshot = JSON.parse(readFileSync(inputPath, 'utf-8')) as Snapshot;
  const payload = buildData(snapshot);

  const validation = validateBoard(payload.rows);
  if (!validation.ok) {
    for (const err of validation.errors) console.error(`Validation error: ${err}`);
    process.exit(1);
  }
  if (payload.fallbackUsed > 0) {
    console.error(`Validation error: ${payload.fallbackUsed} row(s) fell back to the generic farm-step template — add their categories to CATEGORY_PLANS`);
    process.exit(1);
  }
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, 'board.json'), `${JSON.stringify({ rows: payload.rows })}\n`);
  writeFileSync(join(outDir, 'data.js'), `window.RADAR = ${JSON.stringify(payload)};`);

  // Dashboard: copy app.css/app.js verbatim; substitute the methodology
  // numbers into index.html from the computed payload.
  const dashboardSrc = join(__dirname, 'dashboard');
  const dashboardDst = join(outDir, 'dashboard');
  mkdirSync(dashboardDst, { recursive: true });
  const values = methodologyValues(payload);
  for (const name of readdirSync(dashboardSrc)) {
    if (name.startsWith('.')) continue;
    const src = join(dashboardSrc, name);
    if (!statSync(src).isFile()) continue;
    if (name === 'index.html') {
      const html = readFileSync(src, 'utf-8');
      writeFileSync(join(dashboardDst, name), substituteMethodology(html, values));
    } else {
      copyFileSync(src, join(dashboardDst, name));
    }
  }

  const screenshotsSrc = join(__dirname, 'screenshots');
  const screenshotsDst = join(outDir, 'screenshots');
  mkdirSync(screenshotsDst, { recursive: true });
  const shots: string[] = [];
  if (existsSync(screenshotsSrc)) {
    for (const name of readdirSync(screenshotsSrc)) {
      if (name.startsWith('.')) continue;
      const src = join(screenshotsSrc, name);
      if (!statSync(src).isFile()) continue;
      if (!IMAGE_NAME.test(name)) {
        console.error(`token radar: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters`);
        process.exit(1);
      }
      copyFileSync(src, join(screenshotsDst, name));
      shots.push(name);
    }
  }
  if (shots.length < 3) {
    console.error(`token radar: screenshots/ holds ${shots.length} image${shots.length === 1 ? '' : 's'}: hand in 3 or 4, the board, a detail view, a filtered view and the methodology`);
    process.exit(1);
  }

  writeFileSync(
    join(outDir, 'dossier.json'),
    buildDossier(outDir, { text_max_bytes: TEXT_MAX_BYTES, screenshots: SCREENSHOT_CAPS, dashboard: { max_files: 400, max_bytes: 4_194_304 } })
  );

  const loo = payload.tests.leave_one_out;
  const wf = payload.tests.walk_forward;
  process.stdout.write(
    `token radar v6: ${snapshot.protocols.length} protocols, ${snapshot.watchlist.length} on the watchlist, ${payload.rows.length} rows scored\n` +
      `token radar v6: LOO med ${loo.full.med.toFixed(4)} / mean ${loo.full.mean.toFixed(4)} / spearman ${loo.full.spearman.toFixed(4)} (lift med ${loo.lift_med.toFixed(3)}x, mean ${loo.lift_mean.toFixed(3)}x, band covers ${(loo.interval_coverage * 100).toFixed(1)}%)\n` +
      `token radar v6: WF med ${wf.full.med.toFixed(4)} / mean ${wf.full.mean.toFixed(4)} / spearman ${wf.full.spearman.toFixed(4)} (lift med ${wf.lift_med.toFixed(3)}x, mean ${wf.lift_mean.toFixed(3)}x)\n` +
      `token radar v6: wrote ${join(outDir, 'board.json')}, ${join(outDir, 'data.js')}, ${join(outDir, 'dashboard')}, ${join(outDir, 'screenshots')} (${shots.length} images) and ${join(outDir, 'dossier.json')}\n`
  );
}

main();
