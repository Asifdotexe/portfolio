---
layout: post
title: "DORA: Subtracting until it's fast"
author: Asif Sayyed
date: 2027-01-02
excerpt: "How deleting 29 dependencies, 150 lines of wrapper code, and 60 PNG sparklines made DORA 3.1x faster, plus why I stopped at 10.9 seconds."
tags:
  - project
  - dora
  - tech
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

I just wrapped up the [v4.1.2](https://github.com/Asifdotexe/DORA/releases/tag/v4.1.2) overhaul for [DORA](https://github.com/Asifdotexe/DORA) {% sidenote "dora-what" %}DORA stands for Data Overview and Reporting Automator. You hand it a CSV, Excel, JSON, or Parquet file, and it spits out column stats, distribution charts, target comparisons, and a standalone HTML report.{% endsidenote %}, and the biggest lesson had nothing to do with adding clever code. Almost every real win came from deleting stuff and measuring where the computer was actually spending its time.

Before this cleanup, running DORA on a 100,000-row by 30-column dataset took 34.13 seconds. Afterward, the exact same dataset finished in 10.94 seconds (3.1x faster end to end, and 6.1x faster on profiling alone). The install footprint also dropped from 103 locked packages down to 74.

I intentionally stopped at 10.94 seconds instead of chasing a fake 10x, and most of that speedup came from measuring first and deleting things second.

## How to find bottlenecks in a slow pandas and Matplotlib pipeline

Profile the full run with Python's `cProfile` before rewriting code—on a 100k x 30 dataset, profiling immediately exposed two bottlenecks: rendering 30 tiny sparklines as Matplotlib PNGs and passing raw 100k-row Series into every chart.

When something feels slow, my worst habit is guessing which function looks ugly and rewriting it. Usually I am wrong. So this time I ran Python's built-in profiler, `cProfile` {% sidenote "cprofile-def" %}In simpler terms, a profiler is a stopwatch attached to every function in your program. Instead of telling you the whole trip took 34 seconds, it tells you "you spent 14 seconds tying your shoes and 12 seconds waiting at one red light."{% endsidenote %}, on a 100,000-row by 30-column benchmark dataset.

The baseline timings looked like this:

| Stage | Before | After | Speedup |
| --- | --- | --- | --- |
| `profile` | 3.1907s | 0.5198s | 6.1x |
| `univariate` | 14.5075s | 4.7965s | 3.0x |
| `bivariate` | 13.2459s | 5.8070s | 2.3x |
| `multivariate` | 0.8517s | 0.4632s | 1.8x |
| `report_html` | 0.0184s | 0.0189s | 1.0x |
| **End-to-end** | **34.1288s** | **10.9427s** | **3.1x** |

{% sidenote "table-sum" %}If you add the "After" stages by hand, they sum to 11.61s while end-to-end is 10.94s. Each stage benchmark and the full pipeline run were timed separately, so ~0.6s is normal run-to-run jitter.{% endsidenote %}

Looking at those numbers, two embarrassments jumped straight off the screen.

### Embarrassment A: Drawing 30 tiny PNGs just for sparklines

In the `profile` stage, DORA was spending **3.19 seconds** mostly to draw 30 tiny sparklines (little mini histograms inside the summary table). For every single column, it spun up a full Matplotlib `Figure` object, rendered pixels in memory, compressed them into a PNG, and base64-encoded them into HTML.

That is like hiring a print shop to photograph a sticky note, mailing the photo to yourself, and taping it to your monitor.

A sparkline is just 10 little bars. You do not need an entire plotting engine for 10 rectangles. I replaced Matplotlib sparklines with **inline SVG** {% sidenote "svg-vs-png" %}An SVG is just plain text instructions like "draw a rectangle here, 12px tall." The browser draws it directly without Python compressing a single pixel.{% endsidenote %} built from a NumPy `np.histogram` call, and switched `memory_usage(deep=True)` to `memory_usage(deep=False)` so pandas stopped walking every individual Python string object just to estimate table RAM (the honest trade-off: string columns report 8-byte pointer size instead of full Python heap bytes, which is fine for a quick overview).

Result: `profile` dropped from **3.1907s** to **0.5198s** (**6.1x** faster).

### Embarrassment B: Making Matplotlib sort 100,000 rows per chart

In `univariate` (14.51s) and `bivariate` (13.25s), DORA was handing raw 100,000-element pandas Series straight to Seaborn and Matplotlib. Every chart was re-scanning 100,000 values, computing bins, or sorting categories from scratch. Worse, `bivariate.py` had a classic Matplotlib figure leak where `plt.close(fig)` was skipped on early returns, leaving 30+ figures alive in memory until the run finished. Centralizing cleanup inside `save_figure` (with `plt.close(fig)` in a `finally` block) plugged the leak.

Think of it like bringing 100,000 loose receipts to an artist and asking them to count them before painting a bar chart. Instead, let NumPy count the receipts in 2 milliseconds, and hand the artist 15 numbers.

Pre-aggregating histograms, value counts, and group statistics in NumPy/pandas before calling Matplotlib cut `univariate` from **14.51s** to **4.80s** (**3.0x**) and `bivariate` from **13.25s** to **5.81s** (**2.3x**).

![Before vs after stage timings on 100k x 30 dataset](assets/notes_assets/dora-412/before_vs_after_stages.png)

## Why Matplotlib hits a libpng ceiling around 140ms per chart

Once the end-to-end time hit **10.94 seconds**, I profiled again to see if I could push it down to 2 seconds.

Turns out, I hit a wall. Out of those 10.94 seconds, roughly **10.6 seconds** sits inside Matplotlib allocating ~75 full PNG `Figure` objects (`Figure.__init__`), rasterizing pixels with Agg (`FigureCanvasAgg.draw`), and compressing them with `libpng` (`print_png` / `zlib`) at roughly **140ms per PNG** {% sidenote "libpng-wall" %}75 charts multiplied by ~0.14 seconds per chart is 10.5 seconds. No amount of clever pandas code can speed up PNG compression happening inside C libraries for 75 separate images.{% endsidenote %}.

To go meaningfully faster than 10.9 seconds, I had only two real options:
1. **Multiprocessing** across CPU cores. On Windows, spawning Python worker processes adds roughly **2.5 seconds** of startup overhead plus pickling DataFrames around, which gets messy fast for a lightweight CLI tool.
2. **Ditching server-side PNGs completely** and sending raw JSON bins to a JavaScript charting library in the browser. That breaks the dead-simple single-file Matplotlib PNG workflow for the CLI and TUI.

Knowing where the floor sits saved me from writing fragile multiprocessing hacks for a 15% gain.

![Speedup summary across DORA pipeline stages](assets/notes_assets/dora-412/speedup_summary.png)

## How to shrink Python CLI install size by removing wrapper dependencies

Performance was only half the story. The repo also carried a lot of weight that had accumulated over time:

- I moved from Poetry to `uv`, `pre-commit` to `prek`, and `pylint`/`black`/`isort` to `ruff`.
- I removed `typer` and an unused `tqdm` dependency, replacing the CLI parser with Python's standard library `argparse` {% sidenote "typer-cut" %}If your tool opens straight into a Textual TUI or runs one command with three flags, pulling in `typer` and `click` just adds install weight for zero benefit.{% endsidenote %}.
- I deleted roughly 150 lines of wrapper helpers and duplicated UI rendering code across `app.py` and the core modules.
- I split `pyproject.toml` into `tui` (the default for `pip install dora-eda` and `uvx --from dora-eda dora`), `gui` (`dora-eda[gui]` for Streamlit, plus a minimal `requirements.txt` kept for Streamlit Cloud), and `docs`, keeping `test` and `dev` identical.

Altogether, the lockfile went from **103 packages down to 74**. Anyone trying DORA in the terminal with `uvx --from dora-eda dora` no longer has to pull down Streamlit and its web stack just to inspect a CSV.

## How to prevent terminal overflow and async race conditions in a Textual TUI

I also rebuilt the Streamlit web UI, the HTML report, the docs site, and the Textual TUI around one rule: remove clutter until every screen fits cleanly and tells you what to do next.

For the Streamlit UI and docs, instead of pulling in a React build pipeline or heavy npm toolchain, I ported three tactile micro-interactions (`HoldButton` for destructive resets, `SquishSwitch` for section toggles, and `CommandCopy` for install pills) into tiny zero-build vanilla HTML/JS/CSS components.

And because no UI rewrite happens without embarrassing bugs, two stand out:

1. **The `80x24` terminal overflow.** On a standard 80x24 terminal window, the top bar in my Textual TUI (`#topbar`) had `height: 3`, which pushed the bottom status bar off the screen. Changing one number (`height: 2`) made the whole workspace fit on one screen without scrolling {% sidenote "eighty-by-twentyfour" %}Always test terminal apps at 80x24. Everything looks fine on a 4K monitor until someone SSHs in from a laptop.{% endsidenote %}.
2. **The `Input.Changed` race on CI.** In the TUI, typing a file path triggered an async dataset loader on every keystroke (`on_input_changed`), spawning overlapping workers that raced each other in tests {% sidenote "ci-race" %}Nothing humbles you faster than CI failing on a race condition you caused because you wanted "live preview while typing."{% endsidenote %}. Switching to explicit submission (`on_input_submitted` / pressing Enter) killed the race completely:

```python
# Before: every keystroke spawned a competing loader
def on_input_changed(self, event: Input.Changed) -> None:
    self.run_worker(self._load_dataset(event.value))

# After: load only when the user hits Enter
def on_input_submitted(self, event: Input.Submitted) -> None:
    self.run_worker(self._load_dataset(event.value))
```

## Takeaways

- Profile before optimizing. Moving sparklines from Matplotlib PNGs to inline SVGs gave **6.1x** in one afternoon, while micro-optimizing Python loops would have saved milliseconds.
- Every optimization hits a hardware or library floor. Once you hit ~140ms/PNG across 75 images, stop tuning pandas and decide if you actually want to change the architecture.
- Deleting dependencies (`103` -> `74` packages) makes installation faster, cold starts snappier, and maintenance quieter.

If you want to try the trimmed-down TUI yourself, run:

```bash
uvx --from dora-eda dora
```

Peace out!
