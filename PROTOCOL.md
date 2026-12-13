# Moment Compass: prospective protocol

## Source and scope

A component-level, independently authored implementation of the mean-estimation special case of equations 1–5 in Byun et al., *Valid Inference with Imperfect Synthetic Data*, NeurIPS 2025 final (40 pages). All final text has been covered. Author code is stated to exist in supplementary material, but OpenReview access is blocked; it has not been acquired. This is not the authors' implementation, an LLM benchmark reproduction, a new GMM method, or evidence that their empirical results are wrong.

Question: how does the paper's shared auxiliary-nuisance construction behave when a synthetic generator's route depends on whether a record is labeled? Does using a common route restore the required auxiliary mean compatibility? Different routes are a deliberate assumption violation. The aligned control is an existing statistical requirement, not an algorithmic novelty.

## Frozen inputs

18 scenarios: labeled n in {32,128,512}, total N=10n; synthetic correlation rho in {0,.8}; route shift delta in {0,.5,1}. For each scenario 1,000 trials. PCG64 seed for each n/rho/trial is SHA256 of `moment-compass-v1/n/rho/trial`, first 16 hex digits as an integer. The three deltas reuse the same base draws (paired), and all arms use identical real data. Scenarios across n/rho have distinct seeds. No data-driven cohort selection.

Y=1+epsilon, B=.5Y+sqrt(.75)Zb, A0=rho*Y+sqrt(1-rho²)Za, with three independent standard-normal noises. S=1 for the first n of N rows. This is fixed-count stratified sampling of otherwise identically distributed base rows. No dependent row generation or fitted covariate predictor. Proxy B has identical routes in both strata. Label-dependent synthetic A=A0+delta*(1-S). Aligned A=A0 for both strata. These are authored Gaussian variables, not real people or model-generated text.

Known conditional auxiliary means: E[A|S=1]=rho and E[A|S=0]=rho+delta. With delta nonzero, the labeled and pooled A moments cannot share a zero. E[B|S] is always .5. Compute the population two-step pseudo-target analytically from conditional first/second moments; never infer a population defect from finite Monte Carlo alone.

## Estimators

1. Human-only mean, normal 95% interval from unbiased labeled sample variance.
2. Proxy-only two-step GMM: moments [S(Y-theta),S(B-etaB),B-etaB].
3. Label-dependent two-step GMM-Synth: [S(Y-theta),S(B-etaB),S(A-etaA),B-etaB,A-etaA].
4. Aligned-route two-step GMM-Synth: same construction using A0.
5. Known-covariance aligned control variate, using population regression of Y on (B,A0), with exact Gaussian variance (1-R²)/n+R²/N. This uses privileged DGP information and is labeled oracle, not a deployable competing method.

For each GMM, stage one minimizes the squared mean moments with identity weight. Stage two uses the inverse of the empirical UNCENTERED second moment of stage-one individual moment residuals, exactly equation 4; no centering, ridge, pseudoinverse or tuned weight. Solve the resulting linear weighted normal equations. The nominal SE is sqrt((D' W D)^-1[0,0]/N), as the paper's optimal-weight simplification under correct moments. For the deliberately misspecified arm this is a nominal interval, not a validity guarantee. No robust misspecification correction claimed. Record covariance condition numbers; any nonfinite value, nonpositive variance, singular solve or condition number above 1e12 stops the complete run, retaining incomplete output, rather than deleting a trial or falling back.

## Primary and controls

Primary: mean across the 12 delta>0 scenarios of paired 95%-coverage(aligned)-coverage(label-dependent), in percentage points. Also report each scenario, paired Monte Carlo SE and 95% normal Monte Carlo interval for this finite simulation design. Do not call this a population generalization interval. Negative controls: delta=0 must make aligned and label-dependent exact copies, not merely similar averages; rho=0 checks low synthetic information. Report proxy-only and human-only RMSE/coverage/interval width alongside both synthetic arms, plus privileged oracle. Do not interpret beating a deliberately broken route as improvement over a valid competing method.

Per scenario: bias, RMSE, coverage, mean interval width, catastrophic nominal misses, condition numbers, gains/losses/ties in coverage, analytic pseudo-target. Time diagnostics separate from scientific output. No claim of faster LLM generation. The aligned route would require the actual workflow to generate consistent information for both strata; its real generation cost is unmeasured.

## Validation and stopping

Freeze protocol, full scenario manifest, runner and independent checker before any cohort execution or outcome inspection. Separate deterministic preflight uses manually supplied arrays, no cohort seeds. Independent checker uses SciPy least-squares and matrix sandwich identities, imports no runner, replays all deterministic inputs, validates all recorded estimates/SE/coverage, population moments and summaries. A fresh complete run once must reproduce scientific files byte for byte; timings excluded. Preserve every failure. No tuning, extra reruns, dropped scenarios or claim that the paper is refuted. Any post-hoc exploration is separately labeled and not promoted to primary.
