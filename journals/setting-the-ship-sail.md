---
layout: post
title: "Project Theseus: Setting the ship sail"
author: Asif Sayyed
date: 2026-12-19
excerpt: "How a 6-repo prototype bloated Git by 58 MB and turned into a Rust + DuckDB + GitHub Actions observatory tracking code half-life across 1,858 repos."
tags:
  - project
  - tech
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

## TL;DR

I built Project Theseus across three repos and datasets: [`theseus-dockyard`](https://github.com/Asifdotexe/theseus-dockyard) (the Rust + Python + DuckDB data engine), [`Theseus`](https://github.com/Asifdotexe/Theseus) (the static Observatory frontend), and [`theseus-warehouse`](https://huggingface.co/datasets/AsifSayyed/theseus-warehouse) (the living Parquet dataset, backed by an immutable [Zenodo DOI](https://doi.org/10.5281/zenodo.25393776)).

The idea is straightforward: measure how long individual lines of open-source code survive before someone rewrites or deletes them {% sidenote "theseus-analogy" %}Layman translation: like the Ship of Theseus paradox, if you replace every plank on a ship one by one over a few years, is it still the same ship? Here, the planks are authored lines of code and `git blame` tells us which year each surviving plank came from.{% endsidenote %}. By the time the 2026 Wrapped run finished, the warehouse hit 20,343,619 rows across 5 Parquet tables, 1,547 matched repositories for year-over-year comparisons, and 10.7 million commit headers scanned for AI-attributed commits.

Getting there meant breaking Git, starving GitHub Actions runners of CPU, getting rate-limited by Zenodo from my Windows laptop, and fixing charts whose x-axes quietly collapsed to `0.00`.

## Why does this exist? (The 58 MB Git wake-up call & the microservice split)

The original v1 lived inside `Asifdotexe/Theseus` as a single monolith: a Python script (`scripts/analyse_repository.py`) that ran `git blame` sequentially, dumped `data/state/*.json` and `data/raw/*` straight into Git, and fed the frontend visualizations from the same repo.

At 6 repositories, that repo already had ~58 MB of Git bloat {% sidenote "git-bloat" %}Six repos! Not six hundred. At 300+ repos, Git would have straight up tapped out before the first monthly sync even finished.{% endsidenote %}.

That was when I opened Excalidraw and realized I didn't have one app. I had three completely different jobs tangled together:

![Excalidraw sketch comparing the original Theseus monolith against the split into theseus-dockyard, Hugging Face/Zenodo data storage, and the Theseus frontend](assets/notes_assets/setting-the-ship-sail/monolith-to-microservice.webp)

Looking at the left side of that sketch made the bottleneck obvious. Raw scraping and blame state do not belong in a frontend Git repo, and I also wanted to ask *"Would I actually use this tool myself?"* (yes), generate `matplotlib` plots for quarterly updates and research papers, and still keep the web Observatory fast.

So I split it up like microservices across three decoupled layers (right side of the sketch). `Asifdotexe/theseus-dockyard` became the dev/data engine owning scraping, Rust `git blame`, DuckDB aggregation, and report generation. Hugging Face and Zenodo became the storage and distribution bus in the middle; in the original sketch I called it `theseus-planks` and aimed for 100 to 200 repos, and it eventually grew into [`AsifSayyed/theseus-warehouse`](https://huggingface.co/datasets/AsifSayyed/theseus-warehouse) with 1,858 base-sample repos and an immutable Zenodo DOI {% sidenote "planks-to-warehouse" %}I still love the original `theseus-planks` name from the sketch, keeping the Ship of Theseus bit going, though `theseus-warehouse` made way more sense once we added Parquet tables, dependency manifests, and AI commit telemetry.{% endsidenote %}. Finally, `Asifdotexe/Theseus` stayed a pure static frontend pulling only the lightweight exported JSONs from the warehouse, with zero scraping logic or raw state in Git.

Instead of tracking blobs in Git, everything on the engine side now flows through ephemeral `scratch/` bare clones (deleted right after processing), per-month `.json.zst` checkpoints plus a SQLite `runs.db` tracker, and DuckDB + Zstd Parquet tables (`snapshots.parquet`, `snapshot_activity.parquet`, `dependencies.parquet`, `fossils_metadata.parquet`, and `ai_commits.parquet`).

## The stack, minus the C-library headaches

I wanted a fresh machine (or an Ubuntu GitHub Actions runner) to go from zero to running scrapes in under 5 minutes without wrestling `pkg-config` or `libssl-dev` errors.

On the Rust side, `git2` and `rayon` compile with `vendored-libgit2` and `vendored-openssl`, so Linux, macOS, and Windows all build without external C library hunting. On the Python side, `uv` replaced Poetry for 10-50x faster dependency resolution and a deterministic `uv.lock`, and embedded DuckDB lets us run analytical SQL straight over Zstd Parquet files with no database daemon to babysit. Wrapping everything in a `justfile` plus `just doctor` gives one preflight command to verify `git`, `theseus-engine`, `duckdb`, and `GITHUB_TOKEN` rate limits before wasting a 6-hour CI run.

## What went wrong (and how I fixed it)

### 1. Treeless clones killed `git blame`
Early on, I tried `--filter=blob:none` to save disk and clone time. Terrible idea for `git blame`. Because `libgit2`'s `blame_file` needs historical file contents across 5 to 20 years of monthly commits, treeless clones forced it to fetch historical blobs over the network one by one, making blame 10-50x slower and hammering GitHub.

Switching to full `--bare --single-branch` clones (still ~40% smaller than a checked-out working tree), running `theseus-engine` in-process, and immediately deleting the clone kept peak disk bounded without the network penalty.

![Two ways of going about the data collection](assets/notes_assets/setting-the-ship-sail/git-scrape-paths.webp)

### 2. The timeout & concurrency escalation (`900s` -> `2400s` -> `3600s`)

![timeout-and-cpu-tuning](assets/notes_assets/setting-the-ship-sail/timeout-and-cpu-tuning.webp)

Every time I scaled the corpus, huge multi-decade repos exposed a new bottleneck:

1. At `900s` (15 min) with `workers=4, threads_per_worker=2`, small repos flew, but 4 worker processes fighting over 2 vCPUs caused heavy repos to time out before finishing.
2. At `2400s` (40 min) with `workers=1, threads_per_worker=4`, dropping to 1 worker process with 4 Rayon threads gave each big repo the whole runner CPU {% sidenote "rayon-tuning" %}Turns out parallelism *inside* one repo's file blame walk beats running 4 giant repos at once on a 2-4 core GitHub Actions VM.{% endsidenote %}. Paired with per-month `.json.zst` saves, even a timeout kept all completed months instead of throwing away hours of work.
3. At `3600s` (60 min) with `timeout-minutes: 345`, when scaling from 300 to 2,000 target repos, I added a graceful batch deadline (`effective_timeout = min(timeout_sec, remaining)`) inside the 345-minute runner cap so shards flush `runs.db` and artifacts cleanly instead of getting hard-killed at the 6-hour mark.

### 3. Plot twist: `--filter=blob:none` redeemed itself
Later on, I realized `snapshot_activity.parquet` only flagged traditional bots (`[bot]`, `dependabot`, `renovate`) and missed AI coding agents (`claude`, `copilot`, `cursor`, `codex`, `gemini`, `devin`, `aider`, `coderabbit`). Re-running `git blame` across 1,855 repos just for commit messages would have taken forever.

So I added `--commit-telemetry-only` in `engine/src/telemetry.rs` using pure `revwalk()` over commit headers: 0 trees, 0 blobs, and 0 `git blame` {% sidenote "treeless-irony" %}Remember how `--filter=blob:none` was awful for `git blame`? For commit-header telemetry it's a superpower, like reading a book's table of contents without downloading a single page.{% endsidenote %}. That single pass scanned 10,704,188 commits across 1,855 repos and pulled 299,135 AI-attributed commits into `warehouse/ai_commits.parquet`.

### 4. Panel drift, Zenodo `429`s, and invisible chart bars

![release-pipeline](assets/notes_assets/setting-the-ship-sail/release-pipeline.webp)

Adding new repos to the warehouse also changes the mix between editions, making it look like code churn changed when really the sample changed. Freezing `samples/base_sample.json` (1,858 repos) locks the longitudinal panel unless you explicitly pass `--base-sample none` {% sidenote "base-sample-drift" %}Comparing Q1 to Q4 on different repo lists is like weighing two different classrooms and claiming everyone lost weight.{% endsidenote %}.

Uploading the 26 MB `snapshots.parquet` to Zenodo from my Windows laptop was another headache: local uploads hit `429`s and `Errno 10053` connection aborts, leaving duplicate unsubmitted drafts on Zenodo {% sidenote "zenodo-429" %}Never fun cleaning up half-baked DOI drafts by hand. Moving Zenodo (`--zenodo-only`) and Hugging Face (`--hf-only`) into chained GitHub Actions workflows running on Ubuntu datacenter bandwidth fixed it completely.{% endsidenote %}.

On the reporting side, three trend charts accidentally cast string years to `0.00`, stacking every point into a vertical line. Worse, in the hypothesis section, `H2` (`test + config_ci` vs. `source` survival) plotted `Median delta = +0.0000` (an invisible bar) even though Wilcoxon signed-rank was significant ($p_{\text{adj}} = 0.0364$). Switching `H2` to matched-pairs rank-biserial correlation ($r = +0.0758$) put all six tests on a shared $[-1, +1]$ scale {% sidenote "rank-biserial" %}When many paired differences tie at `0.0000`, the median difference stays zero even if the non-zero pairs skew positive. Rank-biserial $r = \frac{2W^+}{T} - 1$ measures that signed rank-sum tilt directly.{% endsidenote %}.

Finally, both report generators originally had ~1,000 lines of Markdown concatenated inside Python lists. Extracting them into `templates/annual_report.md` and `templates/quarterly_report.md` with a strict 30-line `{{ "{{key}}" }}` renderer (`scripts/report_templates.py`) made editing prose and chart layout much faster {% sidenote "template-refactor" %}Zero new dependencies too. Plain `{{ "{{key}}" }}` regex substitution leaves LaTeX (`$p_{\text{adj}}$`) and Eleventy `{{ "{% sidenote %}" }}` tags completely untouched, while failing loudly if any key is missing.{% endsidenote %}.

## Takeaways

Building an empirical benchmark is 20% writing the core Rust engine and 80% protecting your data from silent skew: partial December months, bulk formatter sweeps, sample drift, and right-censored cohorts.

Relevant links:
- Engine & pipeline: [`Asifdotexe/theseus-dockyard`](https://github.com/Asifdotexe/theseus-dockyard)
- Observatory frontend: [`Asifdotexe/Theseus`](https://github.com/Asifdotexe/Theseus)
- Dataset: [`AsifSayyed/theseus-warehouse`](https://huggingface.co/datasets/AsifSayyed/theseus-warehouse) and [Zenodo DOI `10.5281/zenodo.25393776`](https://doi.org/10.5281/zenodo.25393776)

Peace out!
