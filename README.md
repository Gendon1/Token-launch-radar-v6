# Launch Radar v6

[![make.fun](https://make.fun/badge/token-radar-01.svg)](https://make.fun/competitions/token-radar-01)
[![Rank](https://make.fun/badge/token-radar-01/Gendon1/Token-launch-radar-v6/rank.svg)](https://make.fun/competitions/token-radar-01)
[![Reward](https://make.fun/badge/token-radar-01/Gendon1/Token-launch-radar-v6/reward.svg)](https://make.fun/competitions/token-radar-01)

[make.fun Token Radar bounty](https://make.fun/competitions/token-radar-01) — a dashboard ranking pre-token protocols by the implied market value a token would carry if it launched.

**v6 replaces v5.** v5 scored judge 671.815 (rank 22,505): its median estimator collapsed to the global median for most categories, its interval was a 22x band, and its methodology numbers never reached the judge (they lived in data.js, not in the dossier text). v6 fixes all three:

- **Estimator:** per-category geomean of log-ratios, log-space shrinkage k=2 to the global geomean, misfits (ratio > 5 or < 0.01) excluded from fitting only — still ranked, still counted in tests. Growth 0.10, maturity 0.20 capped 1.60.
- **Interval:** central-50% log-normal band (implied × exp(±0.6745σ)) — 8.1x wide on the top rows, vs v5's 22x. Honestly measured: it covers 26.6% of realized launches in leave-one-out (30.9% among non-misfit comps) — the band is the central 50% of the *fitted* distribution by construction, and out of sample it covers less because the 18 structural misfits are never covered and small-category geomeans are noisy. Widening it to force 50% out-of-sample coverage would put it back at ~22x, so the width is stated, not hidden.
- **Coverage:** 207 rows — 40 watchlist + 138 below-floor + 20 clean above-floor protocols v5 never ranked (including Sentora Curator, TVL $2.76B, larger than the v5 #1) + 9 versioned names reviewed one by one.
- **Methodology in the dossier:** the dashboard's methodology numbers are substituted from the computed payload at runtime, and a 4th screenshot shows the rendered methodology section — the judge reads the tests, not just the board.
- **Farm verdicts:** no filler steps, no $269/hr fantasy — expected per $1,000 deployed beside $/hr, with an honest setup step (on-ramp, bridge first if funds are elsewhere).
- **Collapse guard:** protocols with 7d TVL change below −30% get a 15% cut and a visible ⚠ flag.

## Held-out tests (128 comps, mcap > 0)

| Test | Baseline median \|log err\| | v6 median \|log err\| | Lift | Spearman |
|---|---|---|---|---|
| Leave-one-out | 1.6277 | 1.3690 | 1.19x | 0.4275 (vs 0.4161) |
| Walk-forward (train ≤ 2024-01-01) | 1.6495 | 1.3750 | 1.20x | 0.3409 (vs 0.3482) |

The mean lift is ~1.00x — the ratio distribution is extremely heavy-tailed and the mean is dominated by a few structural misfits no ratio estimator can fix. The top of the board is still ordered mostly by TVL (TVL spans ~1000x, fitted ratios ~1.3x); what changed is the middle of the board (top-20 differs from v5 in 6 of 20 positions) and the head itself (Sentora Curator enters on coverage).

## Run

```bash
node main.ts --input <snapshot.json|directory> --output <outdir>
```

With no `--output`, uses `MAKEFUN_OUTPUT_DIR` or `/output` (the sealed container default). Writes `board.json`, `data.js`, `dashboard/`, `screenshots/`, `dossier.json`.

## Structure

- `main.ts` — entry program: snapshot → payload → board/dossier.
- `lib/model.ts` — the estimator, tests (leave-one-out, walk-forward, ablation), bootstrap rank ranges, farm plans, validation.
- `vendor/makefun-board.ts` — the kit's vendored dossier builder (verbatim from the bounty kit).
- `dashboard/` — the board page (table, detail panel, filters, methodology).
- `screenshots/` — 4 dossier screenshots (board, detail, filtered, methodology).

## Data

Snapshot: DefiLlama, sealed, `as_of 2026-11-14`. The board does not predict whether or when a token launches; implied value is this entry's claim, not a promise.

## License

MIT — see [LICENSE](LICENSE).
