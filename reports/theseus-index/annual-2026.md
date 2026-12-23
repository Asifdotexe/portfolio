---
layout: post
title: "The Theseus Index: 2026 Wrapped (Annual Y-o-Y Analysis)"
author: Asif Sayyed
date: 2026-12-19
description: "Year-end comparative survival, dependency, and automation analysis across 1547 matched open-source repositories over equal 12-month windows (2025 vs. 2026)."
excerpt: "Year-end comparative survival, dependency, and automation analysis across 1547 matched open-source repositories over equal 12-month windows (2025 vs. 2026)."
image: /assets/images/reports/report-annual.webp
tags:
  - yearly
  - theseus
---
<style>
.post-header h1 {
    font-size: 35px;
}
.post pre,
.post code {
    background-color: #EEEEFF;
    font-size: 13px; /* make code smaller for this post... */
}
</style>

![The Theseus Index: 2026 Wrapped](assets/images/reports/report-annual.webp)

## Abstract
Software codebases are constantly in motion: dependencies get swapped out, files get rewritten, dependency bots open automated pull requests, and AI coding assistants are changing how fast new code lands. Knowing *what actually sticks* versus *what gets rewritten* gives engineering teams concrete evidence for decisions on tech stack longevity, test investment, dependency hygiene, and AI workflow adoption.

This 2026 Wrapped edition of **The Theseus Index** tracks **1547 matched open-source repositories** across two equal 12-month windows: 2025 (`2024-12` to `2025-11`) and 2026 (`2025-12` to `2026-11`). Across those paired cohorts, we measure programming language share shifts, top packages and dependency bloat, automated bot commit share (5.53% in 2025 vs. 6.12% in 2026), 12-month code retention by codebase size, six statistical hypotheses (`H1`-`H6`) on what drives code survival, and AI-attributed commit telemetry.

## 1. Introduction
The Ship of Theseus asks whether a ship remains the same after every plank has been replaced. Software faces that same question. A building can be repaired on solid ground; a codebase is more like a ship at sea, with lines of code, dependencies, and entire architectures swapped out as it keeps running.

While quarterly editions examine multi-year survival curves, this annual Wrapped report isolates year-over-year changes between two equal 12-month spans (2025 vs. 2026) on the exact same set of repositories {% sidenote "base-sample" %}Evaluated on the fixed longitudinal base sample (base_sample, `N = 1858`, SHA-256 prefix `4c131deef3c2`) to prevent year-over-year sample drift.{% endsidenote %}. For example, if a repository held 100,000 source lines at the start of December 2025 and 85,000 of those lines remained untouched by November 2026, its 12-month retention is 85.0%. Tracking retention alongside language shifts, manifest declarations {% sidenote "manifest-def" %}Manifest declarations are the dependency lists checked into a repo, such as package.json (npm), pyproject.toml or requirements.txt (PyPI), Cargo.toml (Cargo), and go.mod (Go).{% endsidenote %}, bot activity, and AI-assisted commits shows how real-world engineering workflows evolve from one year to the next.

The pipeline, analysis code, and underlying Parquet data are openly available via [Asifdotexe/theseus-dockyard](https://github.com/Asifdotexe/theseus-dockyard), [Asifdotexe/Theseus](https://github.com/Asifdotexe/Theseus), and [AsifSayyed/theseus-warehouse](https://huggingface.co/datasets/AsifSayyed/theseus-warehouse).

### 1.1 Metric and size-tier definitions
Table 0 defines every term, size tier, and telemetry metric used in this report:

| Term / Tier | Definition | What It Tells You |
| :--- | :--- | :--- |
| Matched Repositories | Repositories observed in both `Dec-Nov` windows | Prevents sample changes from distorting year-over-year trends. |
| Share Shift (`pp`) | Percentage-point change in total source lines | Positive values mean a language grew as a share of the corpus. |
| `Small` / `Medium` / `Large` / `Monorepo` | `<10k`, `10k-100k`, `100k-1M`, `>1M` source lines | Assigned from each repository's source line count at window start. |
| 12-Month Retention (%) | Pre-window lines still untouched 12 months later | Higher percentages mean slower annual rewrite/churn rates. |
| Manifest Dependencies | Direct packages listed in ecosystem manifest files | Measures direct library footprint (excludes lockfile trees). |
| Bot Commits | Commits authored by `[bot]`, `dependabot`, or `renovate` | Tracks automated dependency/CI maintenance (distinct from AI coding agents). |
| AI-Attributed Commits | Commits with AI co-author trailers or AI-agent authors | Tracks observable LLM-assisted and agentic coding activity. (lower bounds misses unsigned IDE autocomplete/edits) |
| Burstiness / Conventional / Reverts | Monthly commit variance, `feat:`/`fix:` share, and revert share | Measures workflow discipline and rollback rate across AI adoption tiers. |

## 2. Methodology: Fair Year-over-Year Comparison
Publishing an annual report in December creates a partial-month gap for December 2026. To keep both comparison windows strictly equal, each period spans 12 full months: `2024-12` through `2025-11` (2025) and `2025-12` through `2026-11` (2026) {% sidenote "equal-horizon" %}Dropping partial December data keeps incomplete commit logs from artificially lowering year-end churn and dependency counts.{% endsidenote %}.

Only repositories with snapshots in both windows (`N = 1547`) enter the comparative language and retention tables. The underlying corpus is stratified across 15 buckets (5 language strata by 3 repository creation eras, excluding forks, mirrors, and archives) so newer ecosystems and mature systems projects are both represented; percentage shares in Section 3.1 reflect total source lines within this stratified sample rather than raw GitHub market share. Retention in each 12-month window tracks lines written before the window starts that survive untouched to its final month {% sidenote "retention-def" %}If a file is slightly reorganized and Git attributes a few extra lines back to an earlier year, capping retention at 100% keeps that single-file quirk from skewing the average.{% endsidenote %}.

## 3. Empirical Findings
### 3.1 Language Share Shifts
![Diverging bar chart showing top 3 language share gainers and decliners in source lines across 1547 matched repositories from 2025 to 2026](assets/images/reports/q42026/wrapped_languages_yoy.png)
 
*Figure 1: Percentage-point change in source line share across matched repositories (2025 vs. 2026).*

- **How to read this chart:** The X-axis shows the percentage-point (`pp`) shift in total source lines from 2025 to 2026; the Y-axis lists the top gainers and decliners. Bars extending right of `0` grew their share of the corpus, while bars extending left shrank.

**Interpretation:**
`HTML` (+6.26 pp) and `Rust` (+5.56 pp) gained the largest shares of total source lines, while `C` (-6.28 pp), `C++` (-2.81 pp), and `Java` (-2.06 pp) shrank. The `HTML` jump comes mostly from a single outlier repository (`halfrost/LeetCode-Go`, which grew from 351 to 21,430,004 HTML lines) rather than a corpus-wide frontend surge. `Rust` (+5.56 pp) and `TypeScript` (+1.34 pp), on the other hand, reflect broad growth across many repositories in the sample.

| Language | 2025 Share | 2026 Share | Share Shift |
| :--- | ---: | ---: | ---: |
| `HTML` | 0.57% | 6.83% | +6.26 pp |
| `Rust` | 14.54% | 20.1% | +5.56 pp |
| `TypeScript` | 12.4% | 13.74% | +1.34 pp |
| `C` | 19.53% | 13.25% | -6.28 pp |
| `C++` | 11.18% | 8.37% | -2.81 pp |
| `Java` | 8.26% | 6.2% | -2.06 pp |

### 3.2 Top Packages and Fastest-Rising Dependencies
![Grouped horizontal bar chart showing the top three declared packages per ecosystem across matched repositories in 2026](assets/images/reports/q42026/wrapped_packages.png)

*Figure 2: Top three declared packages per ecosystem sorted by adoption in 2026.*

- **How to read this chart:** Each panel groups one package ecosystem (`npm`, `pypi`, `cargo`, `go`). The Y-axis lists the top three declared packages, and the X-axis / bar labels show how many matched repositories declare each package in 2026.

**Interpretation:**
TypeScript tooling (`typescript` in 556 matched repos, `@types/node` in 463, `eslint` in 444) leads overall package adoption. `npm` also accounts for four of the five fastest-rising packages year-over-year: `vite` (+90), `vitest` (+89), `@types/node` (+84), and `typescript` (+77), alongside `pytest` (+73) in Python. Meanwhile, `serde` (340) and `github.com/stretchr/testify` (253) remain the top defaults in Rust and Go.

| Ecosystem | Package | Repos (2026) |
| :--- | :--- | ---: |
| `cargo` | `serde` | 340 |
| `cargo` | `serde_json` | 319 |
| `cargo` | `clap` | 247 |
| `go` | `github.com/stretchr/testify` | 253 |
| `go` | `golang.org/x/net` | 201 |
| `go` | `golang.org/x/sync` | 193 |
| `npm` | `typescript` | 556 |
| `npm` | `@types/node` | 463 |
| `npm` | `eslint` | 444 |
| `pypi` | `pytest` | 287 |
| `pypi` | `requests` | 227 |
| `pypi` | `numpy` | 204 |

Table 3 lists the fastest-rising dependencies between 2025 and 2026.

| Ecosystem | Package | 2025 Repos | 2026 Repos | Delta |
| :--- | :--- | ---: | ---: | ---: |
| `npm` | `vite` | 256 | 346 | +90 |
| `npm` | `vitest` | 166 | 255 | +89 |
| `npm` | `@types/node` | 379 | 463 | +84 |
| `npm` | `typescript` | 479 | 556 | +77 |
| `pypi` | `pytest` | 214 | 287 | +73 |

Rising manifest counts show which libraries gained adoption across active repositories over the past twelve months.

### 3.3 Automated Bot Commit Share
Across the matched 12-month windows, average monthly bot commit share increased from 5.53% in 2025 to 6.12% in 2026 {% sidenote "bot-detection" %}Bot commits are identified from commit author names and emails matching `[bot]`, `dependabot`, or `renovate`. Note: this measures traditional dependency and CI automation bots, **not** code authored by AI coding agents (covered separately in Section 3.7).{% endsidenote %}.

![Monthly line chart comparing automated dependency and CI bot commit share from 2025 (5.53% avg) to 2026 (6.12% avg)](assets/images/reports/q42026/wrapped_bot_ratio.png)

*Figure 3: Monthly share of commits authored by automated dependency and CI bots (2025 vs. 2026).*

- **How to read this chart:** The X-axis runs month-by-month from `Dec` to `Nov`, and the Y-axis shows the percentage of all commits authored by automated bots. Comparing the 2025 and 2026 lines highlights seasonal spikes and year-over-year automation growth.

**Interpretation:**
Automated dependency and CI bot commits rose from 5.53% in 2025 to 6.12% in 2026, peaking at roughly 7.5% in July 2026 before tapering to 4.8% in November. Bot-driven maintenance is now a steady ~6% baseline of open-source commit traffic, separate from human+AI coding workflows.

### 3.4 Twelve-Month Code Retention by Codebase Size
![Slopegraph comparing 12-month source code retention between 2025 and 2026 across Small, Medium, Large, and Monorepo codebase tiers](assets/images/reports/q42026/wrapped_retention_by_size.png)

*Figure 4: Twelve-month source code retention (%) across Small, Medium, Large, and Monorepo tiers.*

- **How to read this chart:** The X-axis compares 2025 against 2026, and the Y-axis shows the percentage of pre-window source lines still untouched 12 months later. Each slope connects one codebase size tier (`Small` through `Monorepo`).

**Interpretation:**
Twelve-month source retention split by codebase size in 2026: `Medium (10k-100k)` dropped from 84.2% to 79.7% and `Large (100k-1M)` dropped from 87.3% to 82.3%, while `Small (<10k)` rose from 83.1% to 86.8% and `Monorepo (>1M)` edged up from 91.7% (n = 17) to 92.9% (n = 19). Mid-to-large active repositories saw the sharpest churn, while small repos and monorepos held steady.

| Size Tier | 2025 Repos | 2025 Retention | 2026 Repos | 2026 Retention |
| :--- | ---: | ---: | ---: | ---: |
| Small (<10k lines) | 280 | 83.1% | 257 | 86.8% |
| Medium (10k-100k) | 693 | 84.2% | 750 | 79.7% |
| Large (100k-1M) | 396 | 87.3% | 487 | 82.3% |
| Monorepo (>1M) | 17 | 91.7% | 19 | 92.9% |

### 3.5 Ecosystem Tooling Migrations and Dependency Footprint

Across Figures 5-8, the Y-axis shows the number of matched repositories declaring each package in their manifests, and the X-axis tracks the snapshot year (2010–2026).

![Seven-panel small-multiples line chart tracking Python tooling migrations across formatting, type checking, web frameworks, ASGI servers, validation, HTTP clients, and DataFrames](assets/images/reports/q42026/wrapped_migrations_python.png)

*Figure 5: Python ecosystem tooling migrations (2010-2026), showing declared manifest dependencies.*

- **How to read this chart:** Each panel pairs Python incumbents (slate grey) against challengers (red/blue) across matched repositories {% sidenote "calendar-vs-window" %}Figures 5-8 group snapshots by calendar year (`2026` = `2026-01` to `2026-11`), whereas Tables 2-3 use the 12-month Wrapped window (`2025-12` to `2026-11`). Matched repositories whose latest snapshot fell in `2025-12` account for the 2-repo offset (e.g., `vite` 346 vs. 344, `requests` 227 vs. 225, `eslint` 444 vs. 442).{% endsidenote %}.

**Interpretation:**
Rust-backed and async-first tools gained ground across Python: `ruff` (169 matched repos) passed both `black` (70) and `flake8` (35), `fastapi` (96) and `uvicorn` (96) overtook `flask` (53), `django` (19), and `gunicorn` (21), and `pydantic` (144) leads `marshmallow` (7) by a wide margin. In type checking, HTTP, and DataFrames, `mypy` (126) still leads `pyright` (30) and `basedpyright` (6), `requests` (225) leads `httpx` (104), and `pandas` (116) leads `polars` (16).

![Eight-panel small-multiples line chart tracking JavaScript and TypeScript tooling migrations across bundlers, unit testing, E2E testing, linting, validation, dates, state management, and ORMs](assets/images/reports/q42026/wrapped_migrations_js.png)

*Figure 6: JavaScript and TypeScript ecosystem tooling migrations (2010-2026).*

- **How to read this chart:** Each panel compares npm incumbents (slate grey) against modern challengers (red/blue) across snapshot years.

**Interpretation:**
Fast-feedback challengers have flipped most JavaScript/TypeScript categories: `vite` (344) and `esbuild` (170) surpassed `webpack` (125), `vitest` (254) overtook `jest` (125), `playwright` (152) overtook `cypress` (29), `zod` (173) and `valibot` (24) eclipsed `yup` (16), `date-fns` (103) and `dayjs` (96) eclipsed `moment` (44), `zustand` (80) overtook `redux` (24), and `drizzle` (29) crossed `prisma` (25) and `typeorm` (7). Only `eslint` (442) and `prettier` (372) still hold a wide lead over `@biomejs/biome` (65).

![Six-panel small-multiples line chart tracking Rust Cargo tooling migrations across logging, error handling, CLI parsing, web frameworks, async runtimes, and HTTP clients](assets/images/reports/q42026/wrapped_migrations_rust.png)

*Figure 7: Rust ecosystem tooling migrations (2010-2026).*

- **How to read this chart:** Each panel compares Rust crate incumbents (slate grey) against modern challengers (red/blue) by declared `Cargo.toml` count.

**Interpretation:**
Modern Rust crates lead most categories: `tracing` (181) has nearly caught up to `log` (183), `anyhow` (220) and `thiserror` (207) replaced `failure` (2), `clap` (246) replaced `structopt` (4), `axum` (78) leads `actix-web` (13), `tokio` (239) leads `async-std` (11), and `reqwest` (152) leads `hyper` (75).

![Four-panel small-multiples line chart tracking Go module migrations across web routers, logging, ORM/database, and UUID libraries](assets/images/reports/q42026/wrapped_migrations_go.png)

*Figure 8: Go ecosystem tooling migrations (2010-2026).*

- **How to read this chart:** Each panel compares Go module incumbents (slate grey) against challengers (red/blue) by declared `go.mod` count.

**Interpretation:**
In Go, `gin` (60) has crossed `gorilla/mux` (53) with `chi/v5` (31) climbing steadily, `gorm.io/gorm` (50) and `sqlx` (14) replaced the legacy `jinzhu/gorm` (4) path, and `google/uuid` (189) replaced `satori/uuid` (2). In logging, `logrus` (75) still holds the single-library lead, though `zap` (57) and `zerolog` (39) combined now exceed it.

![Multi-year line chart showing median and mean unique direct packages declared per repository by snapshot year](assets/images/reports/q42026/wrapped_dependency_bloat.png)

*Figure 9: Median and mean unique declared packages per repository by snapshot year.*

- **How to read this chart:** The X-axis tracks snapshot years and the Y-axis tracks unique direct packages per repository. Comparing the median line against the mean line shows whether dependency growth is broad across all projects or driven by a heavy tail of dependency-dense repos.

**Interpretation:**
Median direct dependencies per matched repository grew from 3.0 in 2010 to 60.5 in 2026, while the mean reached 100.5. Because the mean sits 40.0 packages above the median, dependency growth is both widespread and pulled up by large JavaScript/TypeScript projects.

### 3.6 Confirmatory Hypotheses: Questions & Answers (H1-H6)
To separate real engineering patterns from random noise, we tested six common questions about codebase longevity. Each question below gives a plain Yes or No answer based on whether the data cleared our statistical threshold after correcting for testing six hypotheses at once ($p_{\text{adj}} < 0.05$), and pairs it with the effect-size magnitude (where $| \delta | < 0.147$ or $|r|, |\rho| < 0.10$ is a negligible practical effect even when large sample sizes make $p_{\text{adj}}$ small). Note that H4 tests all-years cohort survival at age $t = 12$ months ($n = 59$ Large+Monorepo cohorts), which is a different population from the 12-month calendar-window retention in Table 4. Full null/alternative hypotheses and test statistics are in the sidenotes.

#### H1. Does AI-era code (2023-2026) turn over faster than pre-LLM code (2019-2022)?
Yes, statistically detectable across 12,072 vs. 15,551 samples (adjusted p < 0.0001), though the practical effect size is negligible (-0.068).

- **Check details:** Supported (negligible effect) {% sidenote "h1-method" %}Null hypothesis ($H_0$): Matched 12m source survival does not differ between 2019-2022 and 2023-2026 cohorts. Alternative hypothesis ($H_1$): A statistically significant difference exists. Method: Mann-Whitney U at matched cohort age $t = 12$ months (n = 12072 vs. 15551), Cliff's delta = -0.0683, Holm-Bonferroni adjusted $p_{\text{adj}} < 0.0001$.{% endsidenote %}

#### H2. Do test suites and CI configs outlast application source code?
Yes, statistically detectable across 1,496 vs. 1,496 samples (adjusted p = 0.0364), though the practical effect size is negligible (+0.076).

- **Check details:** Supported (negligible effect) {% sidenote "h2-method" %}Null hypothesis ($H_0$): Within repositories, test/config_ci 12m survival equals source 12m survival. Alternative hypothesis ($H_1$): A statistically significant difference exists. Method: Wilcoxon signed-rank at matched cohort age $t = 12$ months (n = 1496 vs. 1496), Rank-biserial r = +0.0758, Holm-Bonferroni adjusted $p_{\text{adj}} = 0.0364$; median delta = +0.0000 (Wilcoxon tests signed rank sums of non-zero pairs, so a directional shift can be statistically significant even when tied zeros leave the median delta at 0.0000).{% endsidenote %}

#### H3. Do repositories with larger contributor teams churn code faster?
Yes, the 1,503 vs. 1,503 cohort comparison shows a small difference (effect -0.118, adjusted p < 0.0001) that is unlikely to be random chance.

- **Check details:** Supported (small effect) {% sidenote "h3-method" %}Null hypothesis ($H_0$): Spearman rho = 0 between median monthly authors and 12m source survival. Alternative hypothesis ($H_1$): A statistically significant difference exists. Method: Spearman rho at matched cohort age $t = 12$ months (n = 1503 vs. 1503), Spearman rho = -0.1180, Holm-Bonferroni adjusted $p_{\text{adj}} < 0.0001$.{% endsidenote %}

#### H4. Does code in large codebases (>=100k lines) survive longer than in small repos (<10k)?
No, across 1,136 vs. 59 samples (effect +0.021, adjusted p = 0.7840), we didn't find strong enough proof to rule out random chance.

- **Check details:** Null Retained {% sidenote "h4-method" %}Null hypothesis ($H_0$): 12m source survival does not differ between Small (<10k) and Large/Monorepo (>=100k) repos. Alternative hypothesis ($H_1$): A statistically significant difference exists. Method: Mann-Whitney U at matched cohort age $t = 12$ months (n = 1136 vs. 59), Cliff's delta = +0.0211, Holm-Bonferroni adjusted $p_{\text{adj}} = 0.7840$.{% endsidenote %}

#### H5. Do statically typed languages outlast dynamically typed languages?
Yes, statistically detectable across 13,125 vs. 14,035 samples (adjusted p < 0.0001), though the practical effect size is negligible (+0.018).

- **Check details:** Supported (negligible effect) {% sidenote "h5-method" %}Null hypothesis ($H_0$): 12m source survival is identical for statically typed and dynamically typed cohorts. Alternative hypothesis ($H_1$): A statistically significant difference exists. Method: Mann-Whitney U at matched cohort age $t = 12$ months (n = 13125 vs. 14035), Cliff's delta = +0.0181, Holm-Bonferroni adjusted $p_{\text{adj}} < 0.0001$.{% endsidenote %}

#### H6. Does higher automated bot commit share correlate with lower source survival?
No, across 1,503 vs. 1,503 samples (effect -0.056, adjusted p = 0.0602), we didn't find strong enough proof to rule out random chance.

- **Check details:** Null Retained {% sidenote "h6-method" %}Null hypothesis ($H_0$): Spearman rho = 0 between repo bot commit share and 12m source survival. Alternative hypothesis ($H_1$): A statistically significant difference exists. Method: Spearman rho at matched cohort age $t = 12$ months (n = 1503 vs. 1503), Spearman rho = -0.0559, Holm-Bonferroni adjusted $p_{\text{adj}} = 0.0602$.{% endsidenote %}

![Horizontal diverging bar chart summarizing signed effect sizes and statistical support for hypotheses H1 through H6 at 12-month cohort age](assets/images/reports/q42026/wrapped_hypotheses_summary.png)

*Figure 10: Standardized effect sizes and verdicts for H1-H6 at matched 12-month cohort age.*

- **How to read this chart:** Each row is one hypothesis tagged with its bounded `[-1, +1]` effect-size metric (`[δ]`, `[r]`, `[ρ]`). Bars left of `0.00` indicate lower survival / faster churn; bars right of `0.00` indicate higher survival / longer-lived code. Blue bars are statistically supported ($p_{\text{adj}} < 0.05$); grey bars are not proven beyond chance.

**Interpretation:**
Four of the six hypotheses clear the $p_{\text{adj}} < 0.05$ threshold, but only team size (`H3`, $\rho = -0.118$) reaches even a small practical effect size. `H1` ($\delta = -0.068$), `H2` ($r = +0.076$), and `H5` ($\delta = +0.018$) are statistically significant because of the large sample sizes, yet the actual differences are too small to matter much in practice. Codebase size (`H4`, all-years cohort survival) and bot commit share (`H6`) do not show statistically proven effects.

### 3.7 AI-Attributed Commit Telemetry & Workflow Shifts
Using zero-blame commit-header telemetry (`ai_commits.parquet`), Figures 11 through 15 break down how AI-attributed commits grew, which agent families appear in public Git trailers, how commit hygiene shifts across Zero-AI, Low-AI, and High-AI repo-months, and which language ecosystems absorbed the most AI-written commits in 2026.

Because this telemetry relies strictly on explicit public Git trailers (`Co-Authored-By`) and agent author metadata, every AI share figure below is a lower bound: unsigned AI-assisted edits, silent IDE autocomplete (e.g., Copilot/Cursor), and repositories that strip AI trailers are not counted.

![Monthly line chart showing share of commits with AI co-author trailers versus autonomous AI bot authors](assets/images/reports/q42026/wrapped_ai_adoption_surge.png)

*Figure 11: Monthly share of commits with AI co-author trailers versus autonomous AI bot authors.*

- **How to read this chart:** The X-axis tracks months chronologically, and the Y-axis shows the percentage of commits carrying AI co-author trailers or autonomous AI-agent author metadata.

**Interpretation:**
Observable AI-attributed commits climbed from near-zero in early 2025 to a 16.8% peak in October 2026 (ending at 14.0% AI co-authored + 0.6% autonomous AI bots in November 2026). Human+AI co-authoring far outweighs fully autonomous bot accounts, so developers almost always keep a human in the loop when committing.

![Horizontal bar chart showing observable share of AI coding agents across commit authors and trailers](assets/images/reports/q42026/wrapped_ai_agents_share.png)

*Figure 12: Distribution of observable AI coding agents across commit authors and trailers.*

Claude's high share largely reflects default commit-trailer attribution rather than overall developer adoption.

- **How to read this chart:** The Y-axis lists observable AI agent families, and the X-axis / bar labels show their share of all AI-attributed commits.

**Interpretation:**
Claude accounts for 85.5% (255,603 commits) of all observable AI-attributed commits, followed by Copilot (5.4%) and Cursor (4.2%). Because silent IDE autocomplete leaves no Git trailer, this reflects agents that explicitly sign commits rather than total market share across all editors.

![Multi-panel bar chart comparing commit burstiness, conventional commits, weekend commits, and revert rates across Zero-AI, Low-AI, and High-AI tiers](assets/images/reports/q42026/wrapped_ai_hygiene_comparison.png)

*Figure 13: Burstiness, conventional commits, weekend commits, and explicit reverts by AI tier.*

- **How to read this chart:** Each panel compares Zero-AI, Low-AI, and High-AI repo-months across four workflow metrics (X-axis = AI tier, Y-axis = metric rate/score).

**Interpretation:**
High-AI repo-months (>=10% AI commits) show nearly double the `<5m` burst commit rate (32.2% vs. 17.5%) and double the conventional commit rate (50.2% vs. 26.1%) of Zero-AI months, while explicit `git revert` commit rates stay flat at 0.2%-0.3%. These signals only track explicit `git revert` commits and commit-header conventions: squashed PRs and tool-generated conventional prefixes can raise discipline scores without telling us anything about downstream bug rates.

![Dumbbell chart comparing AI-attributed commit share in Pre-2018 versus 2023-2026 repositories across programming languages](assets/images/reports/q42026/wrapped_ai_by_language_era.png)

*Figure 14: AI-attributed commit share in Pre-2018 versus 2023-2026 repositories by language.*

- **How to read this chart:** The Y-axis lists programming languages and the X-axis compares AI-attributed commit share (%) between mature Pre-2018 repos and newer 2023-2026 repos.

**Interpretation:**
Across every language group, 2023-2026 repositories show higher signed AI-commit rates than Pre-2018 repositories, led by Python (11.7% vs. 2.9%), Rust (10.9% vs. 6.0%), and TypeScript/JS (10.8% vs. 4.2%). Newer codebases have less legacy code in the way, making it easier to bring in AI tools.

![Horizontal bar chart ranking programming languages by total AI-attributed commits and ecosystem share in 2026](assets/images/reports/q42026/wrapped_ai_by_language_year.png)

*Figure 15: Total AI-attributed commits and share by language ecosystem in 2026 (Dec-Nov).*

- **How to read this chart:** The Y-axis ranks languages by AI-attributed commits in 2026, while the X-axis and labels show commit counts and ecosystem share.

**Interpretation:**
Rust led all ecosystems in total observable AI-written commits in 2026 with 86,584 commits (13.2% of Rust commits), ahead of Go (48,816; 10.8%) and TypeScript/JS (47,307; 12.0%). `Rust` (+5.56 pp) and `TypeScript` (+1.34 pp) also grew in total source lines (Section 3.1), though `H5` shows static typing's standalone 12-month survival advantage is practically negligible ($\delta = +0.018$).

## 4. Discussion and Threats to Validity
Both comparison windows end in November to avoid partial December data, so late-December release bursts roll over to the next annual edition. Dependency counts are read from explicit manifest files (`pyproject.toml`, `requirements*.txt`, `package.json`, `Cargo.toml`, `go.mod`) and exclude transitive lockfile trees. Finally, automated commits authored under ordinary human service accounts are not matched by the bot-identifier heuristics, and AI-commit telemetry only captures commits with explicit public AI trailers or agent author metadata.

## 5. Conclusion and Open Data
Across 1,547 matched repositories, this 2026 Wrapped report tracks how open-source codebases changed between 2025 and 2026 across language share, package adoption, bot automation (5.53% to 6.12%), size-tier code retention, and AI-attributed commit workflows.

**Author Takeaways:**
1. **Mid-to-large active repos and bigger teams churn faster:** Team size (`H3`, $\rho = -0.118$) is the clearest survival driver among our six hypotheses, and 12-month retention fell in `Medium` (84.2% to 79.7%) and `Large` (87.3% to 82.3%) repos while `Small` (86.8%) and `Monorepo` (92.9%) held steady.
2. **Fast-feedback tooling displaced incumbents across every stack:** Challengers like `ruff`, `fastapi`, `uvicorn`, `pydantic`, `vite`, `vitest`, `playwright`, `zod`, `drizzle`, `axum`, `tracing`, and `gin` gained ground across Python, JS/TS, Rust, and Go, while median direct dependencies climbed to 60.5 packages per repo (mean 100.5).
3. **AI-assisted commits are common, human-supervised, and have no large standalone survival penalty:** Observable AI commits peaked at 16.8% in October 2026 (mostly human+AI co-authored, signed trailers only; actual AI usage including unsigned IDE edits is higher), with double the conventional-commit share and flat explicit `git revert` rates (0.2%-0.3%). Meanwhile, `H1` ($\delta = -0.068$) and `H5` ($\delta = +0.018$) show that era and typing differences alone have negligible practical effect on 12-month survival.

> Explore the 2026 dataset on [Zenodo](https://doi.org/10.5281/zenodo.25393776), inspect the methodology on [GitHub](https://github.com/Asifdotexe/theseus-dockyard), or follow next year's index at [sayyedasif.com](https://sayyedasif.com).

### 5.1 Open Data & Methodology
All underlying Parquet tables, schema documentation, and methodology notes are publicly archived so readers can inspect the data and run their own independent analyses:
- **Zenodo Archive:** [https://doi.org/10.5281/zenodo.25393776](https://doi.org/10.5281/zenodo.25393776)
- **Hugging Face Warehouse:** [AsifSayyed/theseus-warehouse](https://huggingface.co/datasets/AsifSayyed/theseus-warehouse)
- **Methodology & Pipeline Docs:** [`Asifdotexe/theseus-dockyard`](https://github.com/Asifdotexe/theseus-dockyard)

## References
[1] A. Sayyed, "The Theseus Index Dataset (v2026.Q4.1)," Zenodo, 2026. Available at: https://doi.org/10.5281/zenodo.25393776.
