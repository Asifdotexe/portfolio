---
layout: post
title: "Bleeding on an 8 GB Laptop: Benchmarking Blood vs. Rust and Python"
author: Asif Sayyed
date: 2026-12-30
excerpt: "An honest benchmark and agentic friction log comparing pre-alpha Blood 0.0.26 against Rust and Python across three CLI workloads and an edit-check-test loop."
tags:
  - project
  - tech
  - bloodtest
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

I wanted to see how [Blood](https://blood-lang.org/) ([`anomalyco/blood`](https://github.com/anomalyco/blood), pre-alpha `0.0.26`) {% sidenote "blood-lang" %}Blood is a pre-alpha systems language aiming for compile-time memory ownership without a garbage collector or Rust-style lifetime annotations, plus typed effects for things like filesystem access.{% endsidenote %} holds up against [Rust](https://www.rust-lang.org/) (`1.101.0` via `cargo`) and [Python](https://www.python.org/) (`3.14.4` via [`uv`](https://docs.astral.sh/uv/)) on real CLI workloads, not toy Fibonacci loops.

Rust is the obvious systems baseline here. Python is included mostly as a contrast (and partly as a joke) {% sidenote "python-joke" %}Comparing a compiled systems language to CPython on 5 million PRNG iterations is obviously unfair, which is the point. It shows what native binaries actually buy you, and keeps you honest when a task turns out to be disk-bound anyway.{% endsidenote %} to show what compiled binaries actually buy you over an interpreted scripting language. I ran everything on my HP Victus with 8 GB RAM inside WSL2 Ubuntu {% sidenote "eight-gb-pain" %}8 GB DDR4 RAM on Windows 11 + WSL2 means you actually have to stream 100 MB files instead of casually slurping everything into memory.{% endsidenote %}, and I kept an unfiltered engineering journal of every compiler error and friction point along the way. All code, benchmark scripts, raw CSVs, and the journal live in [`Asifdotexe/bloodtest`](https://github.com/Asifdotexe/bloodtest).

## What is `bloodtest`?

Every language implementation had to accept identical CLI flags and pass **105 randomized and adversarial differential parity tests** (byte-exact JSON, or `1e-6` relative tolerance for floats) across four tasks:

* `logagg`: stream a 100.74 MiB NDJSON log file (`771,436` lines), filter `status >= 400`, count errors per endpoint, and return the top 20.
* `montecarlo`: run `5,000,000` seeded (`42`) SplitMix64 cyber-loss trials and compute mean, VaR 95, and TVaR 99 {% sidenote "splitmix-note" %}Layman translation: SplitMix64 is a tiny, deterministic pseudo-random number generator so all three languages execute the exact same math. VaR 95 is the 95th percentile loss, and TVaR 99 is the average of the worst 1% of losses.{% endsidenote %}.
* `textscan`: recursively walk `2,000` Markdown files and count matches across three fixed secret patterns.
* `edit-check-test`: apply a deterministic 1-line edit in `logagg`, then time cold build, incremental check ([Ruff](https://docs.astral.sh/ruff/), `cargo check`, `blood check`), and test re-run ([pytest](https://docs.pytest.org/), `cargo test`, `blood test`).

## Runtime and memory: the numbers

![Execution wall time by task](../assets/notes_assets/bloodtest/runtime_comparison.png)

*Reading the chart: on `logagg`, Rust and Blood both finish under a second while Python takes 5 seconds; on `montecarlo`, Rust pulls ahead at 71 ms vs. Blood's 222 ms; and on `textscan`, all three converge because opening 2,000 files over WSL2's `/mnt/c/` bridge dominates runtime.*

All measurements below are medians over 5 timed runs after 1 warmup run, with peak RSS captured via `/usr/bin/time -v`:

| Task | Language | Median (ms) | Speedup vs Python | Peak RSS (MB) | Binary / Env (MB) | LOC |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| `logagg` | Python | 5070.8 | 1.0x | 23.41 | 54.13 | 37 |
| `logagg` | Rust | 902.2 | 5.6x | 2.41 | 0.32 | 258 |
| `logagg` | Blood | 985.0 | 5.1x | 2.16 | 0.29 | 287 |
| `montecarlo` | Python | 4051.0 | 1.0x | 47.67 | 54.13 | 79 |
| `montecarlo` | Rust | 70.7 | 57.3x | 13.41 | 0.31 | 96 |
| `montecarlo` | Blood | 222.4 | 18.2x | 13.31 | 0.24 | 121 |
| `textscan` | Python | 6705.4 | 1.0x | 23.16 | 54.13 | 50 |
| `textscan` | Rust | 3113.6 | 2.2x | 2.21 | 0.31 | 113 |
| `textscan` | Blood | 5752.1 | 1.2x | 2.02 | 0.28 | 192 |

![Peak RSS memory and artifact size](../assets/notes_assets/bloodtest/memory_and_binary.png)

*Reading the chart: the dashed red line marks our 16 MB RSS budget, which both Rust and Blood stay comfortably below on every task, while producing binaries around 0.3 MB compared to Python's 54.13 MB `.venv`.*

Two things jumped out right away:

* **Memory footprint and binary size:** Blood's peak RSS matched or slightly beat Rust on every single task (`2.16 MB` on a `100.74 MiB` log stream, `2.02 MB` on `textscan`, `13.31 MB` on `montecarlo`). Blood's release binaries (`0.24-0.29 MB`) were also a hair smaller than LTO-stripped Rust binaries (`0.31-0.32 MB`).
* **Where the I/O wall sits:** On CPU-bound `montecarlo`, Rust hit `57.3x` over Python and Blood hit `18.2x`. On `logagg` and `textscan`, both languages hit the WSL2 9P filesystem bridge ceiling under `/mnt/c/` {% sidenote "wsl-9p-wall" %}Files stored on the Windows NTFS drive and accessed from WSL2 via `/mnt/c/` go through the 9P protocol bridge. Opening 2,000 small files across 9P adds enough syscall overhead that CPU speed stops being the bottleneck.{% endsidenote %}.

## The edit-check-test loop

![T4 developer feedback loop on logagg](../assets/notes_assets/bloodtest/t4_edit_check_test.png)

*Reading the chart: `ruff` and `cargo check` give sub-second feedback after a 1-line edit, whereas `blood check` takes 5.8 seconds, though `blood test` actually beats `pytest` on test re-run.*

| Language | Cold build (ms) | Incremental check (ms) | Test re-run (ms) |
| --- | ---: | ---: | ---: |
| Python | 203.4 | 318.0 | 2856.5 |
| Rust | 118.2 | 911.6 | 1362.1 |
| Blood | 3892.2 | 5799.5 | 2422.0 |

`blood check` took `5799.5 ms` (`374.31 MB` peak RSS) after a 1-line edit, compared to `911.6 ms` for `cargo check` and `318.0 ms` for `ruff`. On the flip side, `blood test` (`2422.0 ms`) beat `pytest` (`2856.5 ms`), and Blood's built-in `std.sys.MemFs` layer made filesystem unit tests clean without touching disk.

## Pre-alpha friction log (the fun part)

Out of the three Blood tasks, `montecarlo` and `textscan` compiled and passed parity on the very first try (`0` errors). Reading `blood guide` and querying `blood show <symbol> --sig` beforehand kept syntax guesswork near zero.

`logagg` was where I hit 3 compiler errors before getting a passing build:

1. **Linear file descriptors on `?` paths:** `let fd = std.sys.Fs.open(...)` failed with:

```text
[access] rejected linear_not_consumed: linear value `fd` must be consumed before scope exit (logagg:logagg.run_logagg) at src/main.blood:214:17 (expr 25)
  hint: consume `fd` on every exit path (e.g. `close(move fd)` or return it)
```

Because `read_some(fd, mut chunk)?` can return early on an I/O error, Blood's linear type checker refused to let `fd` dangle {% sidenote "linear-fd" %}Think of a linear value like a library book you are legally required to hand back to the desk before leaving the building, even if the fire alarm goes off halfway through reading.{% endsidenote %}.

2. **`errdefer` vs. trailing `close`:** I tried adding `errdefer { let _ = try std.sys.Fs.close(move fd) }` alongside my existing `close(move fd)` at the end of the function, which triggered:

```text
[access] rejected use_after_move: use of moved value `fd` (moved at expr 102)
```

Switching both to a single `defer { let _ = try std.sys.Fs.close(move fd) }` handled normal returns and `?` error paths together cleanly.

3. **Method placement:** `std.sys.Fs.write_text` was rejected in my `MemFs` test, with the compiler helpfully hinting `did you mean std.sys.write_text?`.

## What to pick and when

If you are choosing between these three for a real CLI project, the data points to a pretty clear split:

* **Pick Python (`uv`)** when iteration speed and small codebases matter most (`37-79` LOC here vs. `96-287` LOC in Rust and Blood, plus `318 ms` lint checks). If your script is mostly waiting on disk or network I/O like `textscan`, the `1.2x-2.2x` runtime gap is rarely worth rewriting it.
* **Pick Rust (`cargo`)** when raw CPU throughput or tight edit-check loops are the bottleneck. Rust was `57.3x` faster than Python (`3.1x` faster than Blood) on `montecarlo`, and `cargo check` (`911.6 ms`) plus `cargo test` (`1362.1 ms`) gave the fastest compiled feedback loop.
* **When the gap is insignificant, pick whichever fits your workflow.** On streaming `logagg`, Rust (`902.2 ms`) and Blood (`985.0 ms`) are within 10% of each other and use almost identical memory (`2.41 MB` vs. `2.16 MB`). Outside tight inner loops, both feel equally fast.

## Credit where it is due, and a caveat

Blood `0.0.26` is an early pre-alpha compiler, so it deserves real credit for what already works today: tiny native binaries (`0.24-0.29 MB`), `2 MB` streaming RSS on a `100 MB` dataset, compile-time ownership without lifetime annotations, and a capability system (`needs { std.sys.Fs }` paired with `std.sys.MemFs` in tests) that makes mocking I/O painless. Even for an AI coding agent, `blood guide` and `blood show --sig` made two of the three tasks compile on the first attempt.

Its main rough edge right now is `blood check` latency (`5.8s`) and memory usage (`374 MB` RSS) during tight edit-check loops {% sidenote "pre-alpha-caveat" %}At version 0.0.26, pre-alpha compiler performance is expected to change rapidly. It will be well worth re-running this exact benchmark suite once Blood's incremental checker and optimizer mature.{% endsidenote %}.

## Links and resources

* Benchmark repository: [github.com/Asifdotexe/bloodtest](https://github.com/Asifdotexe/bloodtest)
* Blood: [blood-lang.org](https://blood-lang.org/) | [github.com/anomalyco/blood](https://github.com/anomalyco/blood)
* Rust and Cargo: [rust-lang.org](https://www.rust-lang.org/)
* Python: [python.org](https://www.python.org/)
* uv and Ruff: [docs.astral.sh/uv](https://docs.astral.sh/uv/) | [docs.astral.sh/ruff](https://docs.astral.sh/ruff/)
* pytest: [docs.pytest.org](https://docs.pytest.org/)

Peace out!
