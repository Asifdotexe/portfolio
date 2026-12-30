---
layout: post
title: "My 2.7 MB markdown second brain had a 123 MB git repo"
author: Asif Sayyed
date: 2027-01-01
excerpt: "How profiling a sluggish git push uncovered a 3.61 MB committed build bundle, 6,752 loose git objects, and what it took to redesign the site for 100,000 notes."
tags:
  - project
  - tech
  - workflow
  - second-brain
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

I started this [second-brain](https://second-brain.asifdotexe.workers.dev/) website roughly a year ago {% sidenote "punk-records" %}Fun trivia: I originally planned to name it **Punk Records** as a nod to Vegapunk's giant brain-archive in One Piece ([wiki](https://onepiece.fandom.com/wiki/Punk_Records)).{% endsidenote %}. Coming back to it recently, I realized how tremendously useful it has been for me, so I decided to give it the flowers it deserved and revamp the whole thing.

The only catch: every time I edited a couple of markdown notes and ran `git push` or `git pull`, it felt weirdly sluggish. I had 889 markdown files, so my lazy assumption was: *"Yeah, 900 notes is just a lot of files, maybe markdown is heavy."*

Spoiler: markdown was not the problem at all.

## Profiling the crime scene

Instead of guessing, I ran `git count-objects -vH` {% sidenote "git-count-objects" %}`git count-objects -vH` prints a human-readable (`-H`) verbose (`-v`) breakdown of how many loose vs. packed objects are sitting inside `.git/objects/`.{% endsidenote %}, checked the largest blobs in git history, and summed workspace file sizes by extension. The numbers were hilarious and slightly embarrassing:

| What | Count | Measured Size | Verdict |
| :--- | :--- | :--- | :--- |
| Markdown notes (`docs/**/*.md`) | 889 files | **2.70 MB** | Totally fine |
| Generated bundle (`js/data.js`) | 1 file | **3.61 MB** | Larger than all my notes combined |
| Git loose objects (`.git/objects`) | 6,752 objects | **117.03 MiB** | Holy shit, chaos |
| Tracked media (`assets/`) | 12 files | **~5.7 MB** | `.mp4`, `.gif`, `.jpg`, and 9 `.png`s |
| `scripts/build.py` runtime | 833 notes | **1.45s** | Fast now, doomed at 100x |

All 889 markdown files together were **2.70 MB**. Meanwhile, `.git` was sitting at **~123 MB** with **6,752 loose objects** (`117.03 MiB`) and only 4 packed objects (`2.68 KiB`).

## Why `git push` was actually slow

The real culprit was `js/data.js` and the GitHub Actions workflow around it {% sidenote "encyclopedia-analogy" %}it is like printing and mailing a brand-new 500-page encyclopedia every time you fix a single typo on page 42.{% endsidenote %}:

1. `scripts/build.py` compiled every note's **full markdown body** into one giant `js/data.js` file (`3.61 MB`). I was basically writing the Bible in a single JSON file, where the only thing pretty about it was that it was pretty-printed (`json.dumps(..., indent=4)`).
2. Every time I pushed a note to `docs/**`, GitHub Actions regenerated `js/data.js` and `STRUCTURE.md` and **committed them straight back to `main`** (`Auto-generate STRUCTURE.md and data.js [skip ci]`).
3. That meant a 1 KB note edit created a **3.6 MB** blob in git history *and* forced me to `git pull` a bot commit before I could push again.

At 100x scale (~89,000 notes), `js/data.js` would be ~360 MB per commit. Git would choke on it, and `<script src="js/data.js">` would freeze anyone's browser tab before the page even rendered, and everything dieeeees, sorry for being dramatic...

## How we fixed it (and kept every feature)

The rule I wanted was simple: **git only stores human-written source (`.md`, `.py`, `.js`, `.css`), never generated build output.**

### 1. Stop committing `js/data.js` and let Cloudflare build it
I untracked `js/data.js` and `STRUCTURE.md`, added all build outputs to `.gitignore`, and stripped the bot `git commit` step out of `.github/workflows/build.yml`. Now Cloudflare Workers Builds runs `python3 scripts/build.py` at deploy time instead of polluting git history.

### 2. Split the monolith into a map + on-demand shards
Instead of loading 3.61 MB upfront, `scripts/build.py` now outputs:
- `data/tree-index.json` (minified, no `indent=4`): folder tree, titles, tags, `[[wikilinks]]`, backlinks, precomputed `readTime`, and a 160-char `excerpt`, with zero full note bodies.
- `data/shards/<000..1ff>.json`: up to 512 deterministic CRC32 buckets {% sidenote "why-512-shards" %}Why 512 buckets instead of 100,000 individual JSON files? Cloudflare Workers Assets has file-count limits per deployment (20,000 on Free). 512 shards keeps file count constant even at 100k notes while keeping each shard fetch tiny.{% endsidenote %} holding the actual markdown bodies.

On startup, `js/app.js` fetches `data/tree-index.json` (`512.5 KB` raw, `105.0 KB` gzipped). Clicking a note (or hitting the Random button, which picks a random ID from the in-memory `overview` tree) fetches just its single shard (~6.0 KB average) and caches it in memory.

### 3. Clean up media and repack `.git`
I converted the 9 tracked PNGs in `assets/images/` to `.webp` via `ffmpeg` (**2,243 KB → 432.1 KB**, an 80.7% drop), deleted `assets/brag.mp4` (`2.5 MB`), `assets/preview.gif` (`811 KB`), and `assets/brag.jpg` (`90 KB`), and ran:

```bash
git gc --aggressive --prune=now
```

That single command compressed the 6,752 loose objects (`117.03 MiB`) down to 0 loose objects and 1 packfile of `10.20 MiB`, an 11.5x shrinkage without rewriting history or force-pushing {% sidenote "gc-vs-filter-repo" %}I skipped `git filter-repo` intentionally: daily `git push`/`pull` only sends new commits, so old history doesn't slow down day-to-day work, and I didn't want to rewrite every commit SHA.{% endsidenote %}.

## Stress-testing at 100,000 notes

To make sure this wasn't just vibes, I generated **100,000 synthetic markdown notes** and ran `build.py` against them:

![Before vs. After Scalability Benchmark](../assets/notes_assets/second-brain/brain_benchmark.png)

| Metric | Before (1x = 833 notes) | After (1x = 833 notes) | After (100x = 100,000 notes) |
| :--- | :--- | :--- | :--- |
| **Initial browser payload** | 3.45 MiB (`js/data.js`) | **512.5 KB** (`105.0 KB` gzip) | **43.21 MiB** (`2.60 MiB` gzip) |
| **Single-note fetch** | 3.45 MiB (all-or-nothing) | **6.0 KB** avg shard | **366.9 KB** avg shard |
| **`.git` loose objects** | 6,752 (`117.03 MiB`) | **0** (`10.20 MiB` packed) | Constant $O(1)$ per edit |
| **Cold build time** | 1.45s | **1.40s** | **725.80s** (~12m on NTFS) |

The 100k test also showed where the client-side ceiling sits. Even though gzipped transfer (`2.60 MiB`) and 512 shards (`~367 KB` each) stay reasonable at 100,000 notes, parsing a 43 MB JSON and building a 100k-node Fuse.js search index plus a D3 force graph in one browser tab starts straining around 10k to 20k notes. Past that point, search and tree pagination belong in `_worker.js` at the edge.

That ceiling is good enough until I wake up one day and decide AI agents should write all my notes {% sidenote "human-driven-notes" %}I do use AI to help structure and polish things, but surprising to many, my notes still start as my own raw, unstructured markdown brain-dumps first. The whole point of this project is learning from first principles, so I want to keep it human-driven, even if the scaling bottleneck was very real.{% endsidenote %}. Until then, keeping the stack simple and static wins.

## System design rules I am taking from this

1. **Never commit derived build artifacts to git.** Git is for source of truth, not a CDN.
2. **Separate hot metadata from cold payloads.** Titles, tags, and link graphs belong in the index; full note text belongs in lazy-loaded shards.
3. **Measure before blaming markdown.** I blamed 889 `.md` files (`2.70 MB`) when the real villain was a `3.61 MB` auto-committed JS file and `117 MiB` of unpacked git objects.

Peace out!
