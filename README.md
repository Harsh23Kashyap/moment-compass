# Moment Compass

A source-linked GMM study and a browser-local workbench for checking how generation provenance affects shared auxiliary moments. Related paper: Byun, Gupta, Lipton, Childers and Wilder, [Valid Inference with Imperfect Synthetic Data](https://papers.nips.cc/paper_files/paper/2025/hash/ede6376c80b38796c688a77dce9fb227-Abstract-Conference.html), NeurIPS 2025.

**[Open the application](https://harsh23kashyap.github.io/moment-compass/)**

## What the study shows

18 authored Gaussian scenarios × 1,000 trials × 5 estimators. The target mean is 1. A deliberately label-dependent synthetic route shifts only unlabeled records, making two auxiliary moment blocks incompatible. The common-route arm removes that deliberate mismatch.

With correlation .8 and shift .5, the analytic two-step target is 1.264977. With shift 1 it is 1.347083. More rows do not remove that population bias. The aligned-vs-mismatched paired coverage difference averages +41.7167 percentage points over twelve shifted scenarios, with fixed-design Monte Carlo 95% interval [40.9178, 42.5155]. This is not a generalization interval or improvement over a valid competing estimator.

The controls matter: aligned coverage is only 91.8%/92.8% in the two n=32 settings, despite nominal 95%. Proxy-only has lower RMSE than adding uninformative synthetic data in all three sample sizes. The known-covariance control uses privileged population information and is labeled oracle. All five arms and eighteen scenarios remain available.

## The useful application

The website provides segmented scenario selection, coverage plots, actual per-trial intervals, a finite 20-trial replay, notes and source-bound exports. Its CSV workbench calculates the actual scalar two-step estimator locally, shows labeled/unlabeled auxiliary means, records owner-entered generation routes and exports a review memo. It does not send data anywhere or certify compatibility/coverage. Matching route strings do not prove matching populations.

CSV schema: `S,Y,B,A`. Use 0 or 1 for S. Leave Y blank for unlabeled rows. Plain finite numeric fields only, at most 5,000 rows. Malformed/singular/ill-conditioned inputs stop without a numerical fallback. Changes invalidate stale exports.

## Reproduce and verify

Use Python 3.14.7, NumPy 2.4.2, SciPy 1.17.1; Node 24 for the browser engine test. There are no paid services or model calls.

```sh
python -m venv .venv
.venv/bin/pip install -r requirements.txt
OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1 .venv/bin/python analysis/check_study.py first
OPENBLAS_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1 .venv/bin/python analysis/check_study.py fresh
python verify_release.py
node tests/check_browser_engine.mjs
python -m http.server 4600 --directory website
```

The independent checker imports no runner and uses Cholesky-whitened SciPy least squares rather than the runner’s normal-equation solve. It replays every input and checks 90,000 estimates, summary metrics and six population calculations using exact Gaussian cubature. Maximum coefficient difference 3.22e-14. Two complete collections produced byte-identical scientific files, excluding timings. Frozen protocol/inputs/runner/checker remained unchanged. New collections use `analysis/run_study.py NEW_NAME`; an existing destination is rejected. Do not overwrite the registered first/fresh data.

## Scope and evidence

[Protocol](PROTOCOL.md) · [Findings](FINDINGS.md) · [Fresh reproduction](REPRODUCTION.json) · [UI verification and manual gaps](UI_REVIEW.md).

This is an independently authored scalar-mean special case of final-paper equations 1–5, not the authors’ implementation, social-science benchmark reproduction, LLM experiment, new GMM estimator, or proof of a paper error. The deliberate route mismatch violates the shared-moment assumption. The paper already discusses asymptotic guarantees and possible extreme-low-data undercoverage. No real people or text data are used. Common-route generation cost is unmeasured.

The full 40-page final was read. Its checklist states that supplementary code exists. OpenReview access was blocked; code was not acquired and is not claimed absent. No author code/PDF is redistributed. Original study/application code is MIT licensed. NumPy and SciPy are installed dependencies with their own licenses. No affiliation or endorsement by the authors or CMU is implied. No outreach sent.
