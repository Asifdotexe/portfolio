---
layout: post
title: "DORA: Picking the right target column without training a model"
author: Asif Sayyed
date: 2027-01-05
excerpt: "How DORA ranks candidate target columns in under 50ms using R squared, Eta squared, Cramer's V squared, and one embarrassing Titanic lesson."
tags:
  - project
  - dora
  - learning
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

Every automated data analysis tool asks the same question: *"Which column do you want to predict?"*

To be fair, most of the time you already know the answer. If you pulled customer data from billing, you are trying to predict `churn`. If you are working on a housing project, you want `price`. When you already have a business question, no heuristic should override you.

Where automatic target inference actually earns its keep is in three situations:
- You just downloaded an unfamiliar 40-column Kaggle dataset or got a raw CSV dump from another team, and you want to see what the table is structured to explain before reading every column description.
- In tools like DORA, leaving the target blank skips all the bivariate feature-vs-outcome charts. Picking a sensible default (that you can override in one click) makes the first run immediately useful instead of half empty.
- Sometimes you think a dataset is about column A, and seeing that the rest of the columns strongly explain column B reveals a structural link or proxy you would have missed.

If you blindly guess the last column in the CSV, you get burned the moment someone puts `notes` or `updated_at` at the end of a table. While rebuilding [DORA](https://github.com/Asifdotexe/DORA) v4.1.2, I wanted DORA to suggest the best target column automatically, in under 50 milliseconds, without training a single machine learning model {% sidenote "target-what" %}Training a Random Forest or XGBoost for every column in a 30-column table just to rank them would take longer than the entire EDA report.{% endsidenote %}.

All of that logic lives in `suggest_targets` inside [src/dora/target_suggester.py](https://github.com/Asifdotexe/DORA/blob/main/src/dora/target_suggester.py), and it works without hiding behind textbook jargon.

## First principles: what makes a good target column?

A good target column is non-trivial (not a unique ID, constant, or mostly empty) and is strongly explained by multiple other columns in the table.

Imagine a table of house listings. Some columns are useless to predict:
- **Row IDs** (`user_id`, `order_uuid`), because every row is unique. You cannot learn a pattern from a random serial number.
- **Constants**, where every single row has the exact same value. There is nothing to predict.
- **Mostly empty columns**, where 60% of the data is missing.

Once those junk columns are gone, a good target column has one simple property: **other columns in the table help explain it**.

If I know a house's square footage and neighborhood, my guess about its `price` gets much sharper. Similarly if I was on the titanic and If I knew a passenger's ticket class and sex, my guess about whether they `Survived` gets much sharper.

So the whole problem boils down to one question: **for any column Y, how much does knowing another column X shrink our guessing error about Y?**

## How do you score target columns without training a model?

Measure how much each feature $X$ shrinks your guessing error about a candidate target $Y$ on a shared **0 to 1 scale** using three statistical scores: $R^2$ for number-vs-number, ANOVA $\eta^2$ for category-vs-number, and Cramér's $V^2$ for category-vs-category (`0` means useless, `1` means perfectly explains it).

![categorical-vs-numerical](assets/notes_assets/dora-412/categorical-vs-quantitative-data.png)

### 1. Number vs. Number: $R^2$ (R-squared)

Suppose you have to guess a number like `charges` (medical bill) without seeing any other columns. Your safest blind guess is the average bill. How wrong are your guesses on average? Take each person's miss, square it so negatives do not cancel positives, and add them up. That total miss is the **spread** (variance) {% sidenote "feynman-variance" %}Welp, ignore the fancy word "variance." if that's new to you, It is just the average squared distance between the real numbers and their middle point. Big variance = numbers are all over the place. Small variance = numbers cluster tightly.{% endsidenote %}.

Now suppose I let you look at `age` and draw a straight line through the data. Your new misses around that line are smaller. **$R^2$** simply asks: *what fraction of the original blind-guessing error disappeared once we used `age`?* {% sidenote "r2-intuition" %}If your blind error was 100 and the line drops it to 54, then 46% of the error vanished. Your $R^2$ is `0.46`.{% endsidenote %}

For a single numeric feature $X$ against $Y$, $R^2$ is just the square of their Pearson correlation:

$$R^2 = r(X, Y)^2$$

![Animated plot showing squared error bars shrinking as the linear fit tilts into place on insurance data](assets/notes_assets/dora-412/r2_error_shrinkage.gif)

Even better: for all numeric columns at once, `corr = df.corr()` followed by `corr * corr` gives you every pair's $R^2$ in one vectorized matrix call.

### 2. Category vs. Number: ANOVA $\eta^2$ (Eta-squared)

What if one column is a category (like `smoker`: `yes` or `no`) and the other is a number (`charges`)? You cannot draw a straight line through the word `"yes"`.

Instead, split the numbers into groups (all the smokers in one pile, all the non-smokers in another) and compare two things:
1. **How spread out is everyone overall?** (Total error if you guess the overall average for everybody.)
2. **How much do the group averages differ from the overall average?**

If smokers average USD 32,000 and non-smokers average USD 8,400, knowing which pile someone is in removes a massive chunk of your guessing error. **$eta^2$** is just that fraction:

$$\eta^2 = \frac{\text{Spread between group averages}}{\text{Total spread of all numbers}}$$

![Animated plot showing insurance charges splitting into non-smoker and smoker groups to illustrate ANOVA Eta-squared](assets/notes_assets/dora-412/eta2_smoker_split.gif)

Exact same 0-to-1 meaning as $R^2$ {% sidenote "eta-intuition" %}Notice the pattern: both $R^2$ and $\eta^2$ are literally `(error explained by X) / (total error)`. Different names, same common-sense idea.{% endsidenote %}. And in NumPy, `np.bincount` computes every group's count and sum in a single linear pass with zero Python loops.

### 3. Category vs. Category: Cramér's $V^2$

What if both columns are categories, like `Pclass` (1st, 2nd, 3rd) and `Survived` (0 or 1)?

Build a tally table counting how many rows fall into each combination. Then ask: *what would this tally table look like if the two columns had zero connection to each other?*

If 38% of all passengers survived overall, then under "no connection," roughly 38% of 1st class, 38% of 2nd class, and 38% of 3rd class should survive. Compare the **real counts** against those **expected coin-flip counts**, square the differences so they stay positive, and divide by the maximum possible mismatch so the result lands cleanly between `0` and `1` {% sidenote "cramers-intuition" %}Think of Cramér's $V^2$ as a score for how lopsided a tally table is compared to pure coincidence. `0` = pure coincidence, `1` = knowing column A locks in column B completely. One caveat: unadjusted $V^2$ inflates slightly when a category has many buckets, which is why DORA caps categorical targets at `nunique <= 20` (and keeps `np.bincount(a * kb + b)` under 400 cells).{% endsidenote %}.

![Side-by-side Titanic Pclass vs Survived table comparing expected coin-flip counts against actual counts](assets/notes_assets/dora-412/cramers_v2_titanic.png)

## How do you rank target columns without getting tricked by duplicate features?

Blend each candidate's single strongest predictor score with the average of its top 3 predictors, so a real target supported by multiple features beats a one-off twin column.

If column $Y$ has a `0.95` link to one twin column (like `price_usd` and `price_eur`) and zero relationship to the other 20 columns, is it a great target? Probably not. A real target like `charges` or `Survived` usually has multiple features helping explain it.

So `suggest_targets` takes each candidate's top 3 predictor scores (or all of them if fewer than 3 exist) and blends the single strongest link with the top-$k$ average:

$$\text{base\_score} = 0.4 \cdot s_{(1)} + 0.6 \cdot \frac{1}{k}\sum_{i=1}^{k} s_{(i)}, \quad k = \min(3, m)$$

To keep this fast on 100,000+ rows, DORA takes a **zero-copy strided slice** (`df.iloc[::stride].iloc[:2500]`) {% sidenote "strided-slice" %}Instead of calling `df.sample(2500)` which copies memory and allocates random indices, stepping through every Nth row with `::stride` touches at most 2,500 rows in place and finishes in under 50ms. Trade-off: if a table happens to be sorted in a repeating cycle matching `stride`, random sampling would be safer, though most real CSVs are not periodic.{% endsidenote %}.

## Why pure correlation ranks price columns above binary targets (and how to fix it)

Pure correlation often ranks continuous proxy columns like `Fare` above `{0, 1}` outcomes like `Survived`, so adding a small `+0.07` structural prior for clean binary columns fixes the tie-breaker without hardcoding column names.

When I first ran this pure math ranking on `titantic.csv` {% sidenote "titanic-typo" %}Yes, the sample file in the repo is literally spelled `titantic.csv`. I kept the filename so existing tests would not break, and it haunts me every time I type it.{% endsidenote %}, I expected `Survived` to win easily.

Instead, **`Fare` beat `Survived`.**

Why? Because in the Titanic dataset, `Fare` is tightly tied to `Pclass` (1st class tickets cost way more than 3rd class) and `Cabin`/`Embarked`, giving `Fare` a huge $\eta^2$ score. Meanwhile `Survived` is a `{0, 1}` binary outcome with noisy human survival patterns.

Pure correlation could not tell the difference between *"a price column that happens to track ticket class"* and *"the `{0, 1}` outcome column the dataset was actually built to predict."*

I refused to hardcode `"Survived"` in the source code. Instead, I added a small, principled tie-breaker prior: numeric or boolean columns with **exactly two distinct values** (`{0, 1}`, `True`/`False`) get a **`+0.07`** bonus {% sidenote "binary-prior" %}Plus a tiny `+0.03` prior if the column sits at the very end of the table, and `+0.015` for clean binary/regression tasks over high-cardinality multiclass columns.{% endsidenote %}. In real tabular datasets, a clean `{0, 1}` column is almost always an outcome flag (`Survived`, `Churn`, `Default`, `Fraud`), not a measurement feature.

With that `+0.07` prior:
- On `titantic.csv`, **`Survived`** moves straight to #1 (`0.3081` vs `Fare` at `0.3031`).
- On `insurance.csv` (which has no `{0, 1}` numeric target, only `smoker` as text `"yes"/"no"` and `charges` as a continuous number), **`charges`** stays #1 (`0.4426`, `peak η² = 0.62`).

Two honest caveats: if a dataset has an encoded `{0, 1}` *feature* like `is_holiday`, that `+0.07` prior can nudge it up, and post-outcome **data-leakage** columns (like `discharge_date` or `refund_amount`) will also score high because they track the outcome after the fact. That is why DORA treats this as a suggestion you can override, never a silent lock.

![Before and after target ranking on Titanic showing Survived overtaking Fare with the +0.07 binary prior](assets/notes_assets/dora-412/titanic_target_flip.png)

## Takeaways

- You do not need to fit 30 ML models to guess a target column. $R^2$, ANOVA $\eta^2$, and Cramér's $V^2$ all live on the same `0..1` explainability scale.
- Hard filters (dropping IDs, constants, and `>40%` missing columns) prevent garbage rankings before any math runs.
- Pure correlation loves proxy measurements like `Fare` vs `Pclass`. A tiny structural prior for `{0, 1}` binary outcome columns beats brittle column-name hacks.

If you want to try the trimmed-down TUI yourself, run:

```bash
uvx --from dora-eda dora
```

Peace out!
