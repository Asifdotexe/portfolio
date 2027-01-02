---
layout: post
title: "DORA: When your EDA lies to linear regression"
author: Asif Sayyed
date: 2027-01-07
excerpt: "How DORA checks the 4 classic linear regression assumptions in pure NumPy and explains what your EDA charts are actually warning you about."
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

If you are learning data science, you probably know this workflow by heart: load a CSV, run `df.describe()`, glance at two histograms, and immediately write `LinearRegression().fit(X, y)`.

Sometimes it works great. Other times, your model silently produces garbage confidence intervals, unstable weights, or wildly wrong predictions on high values, and nobody tells you *why* in plain English.

While building [DORA](https://github.com/Asifdotexe/DORA) v4.1.2, I added a **Regression Check** tab powered by [src/dora/regression_checks.py](https://github.com/Asifdotexe/DORA/blob/main/src/dora/regression_checks.py). Before fitting anything, it takes a `<= 2,500`-row strided slice, one-hot encodes low-cardinality text/boolean columns (`2 <= nunique <= 10`, `drop_first=True`), and drops rows with `NaN`s so real messy CSVs do not crash. Then it runs four quick sanity checks in pure NumPy (`np.linalg.lstsq`) {% sidenote "ols-what" %}OLS stands for Ordinary Least Squares. All it means is: find the straight line (or flat plane) where the squared vertical distance between the line and every real data point is as small as possible.{% endsidenote %} and tells students in simple English whether a straight-line model actually fits their data.

Each check maps directly to something you can also spot by reading your EDA charts together.

## What is a residual in linear regression?

A residual is the leftover error between the real value and your model's prediction (`actual - predicted`), and almost every linear regression assumption checks whether those leftovers look like random noise.

![welp-whats-a-residual](assets/notes_assets/dora-412/r2-joke.png)

Suppose your model predicts a medical bill of `$10,000`, and the real bill was `$12,500`. Your miss is `$2,500`. That leftover miss (`actual - predicted`) is the **residual** {% sidenote "feynman-residuals" %}Think of residuals as the "leftovers" the straight line could not explain. If the line did a good, honest job, the leftovers should look like boring, random static. If the leftovers have a pattern, your line missed something important.{% endsidenote %}.

Almost every linear regression assumption is just checking whether those leftovers behave like boring random noise or hide a pattern.

## How to check the 4 linear regression assumptions in pure NumPy

You can audit linearity, homoscedasticity, residual normality, and multicollinearity in ~100 lines of NumPy using $\Delta R^2$ with a quadratic prediction term, residual-vs-fitted correlation, residual skewness/kurtosis, and max VIF from the inverted correlation matrix.

### 1. Linearity: Is the relationship actually a straight line?

Linear regression draws a straight line. If the real relationship bends like a hockey stick or a U-shape, a straight line will under-predict the ends and over-predict the middle.

![waaa-it-isnt-straighttttt](assets/notes_assets/dora-412/linear-non-linear.png)

**How DORA checks it:**
First, fit a normal straight-line OLS model and record its $R^2$ (how much error it explained). Then take the model's predictions $\hat{y}$, standardize them, square them ($\hat{y}^2$), and add that curved column to a second OLS fit {% sidenote "quad-curve" %}Why square the prediction? Because squaring a number turns a straight ramp into a parabola (a smooth curve). If adding that one curved term suddenly makes the predictions much more accurate, the real data was curved all along. One honest blind spot: if $y = x^2$ is perfectly symmetric around zero, the straight line $\hat{y}$ is flat, so $\hat{y}^2$ will not catch a pure symmetric U-shape.{% endsidenote %}.

$$\Delta R^2 = R^2_{\text{curved}} - R^2_{\text{straight}}$$

- **Pass:** $\Delta R^2 < 0.05$. Adding a curve barely helped, so a straight line is fair.
- **Warn:** $\Delta R^2 \ge 0.05$. The relationship bends. Try polynomial features or a tree model.

**How to spot it in EDA:** Look at DORA's **Bivariate** scatter plot of your top numeric feature against the target. If the dots form an arc instead of a straight cloud, you already have visual proof before fitting anything.

### 2. Homoscedasticity: Do your errors blow up on big values?

Scary word, simple idea. **Homoscedasticity** just means "same spread everywhere."

Suppose you are predicting medical `charges`. When the model predicts `$3,000`, maybe it misses by `$500`. When it predicts `$45,000`, maybe it misses by `$15,000`. On a scatter plot, the errors fan out like a megaphone or cone {% sidenote "hetero-cone" %}If your errors grow wider as the numbers get bigger, your average error formula lies about how confident the model is on high-cost cases.{% endsidenote %}.

**How DORA checks it:**
Take the size of every miss (`abs(resid)`) and check its correlation $|r|$ with the predicted value ($\hat{y}$):

$$|r(|\text{resid}|, \hat{y})|$$

- **Pass:** $|r| < 0.25$. Errors stay roughly the same size across small and large predictions.
- **Warn:** $|r| \ge 0.25$. Errors grow with the prediction size. Try transforming the target (like `log1p`).

On `insurance.csv` with target `charges`, DORA flags this with `|r(|resid|, fitted)| = 0.50`:

![Residual fan plot on insurance.csv showing errors widening as predicted charges increase](assets/notes_assets/dora-412/insurance_residuals_fan.png)

### 3. Residual normality: Are the leftovers lopsided?

If your leftovers look roughly like a symmetric bell curve centered at zero, rare big misses happen equally on the high side and the low side.

If a few giant outliers (like `$60,000` hospital bills) yank the distribution to one side, your residuals become **skewed** (lopsided) or heavy tailed (too many extreme surprises) {% sidenote "skew-kurt" %}Skewness checks whether one tail stretches further than the other (0 is symmetric). Excess kurtosis checks whether extreme outliers pile up in the tails compared to a normal bell curve (0 is normal). Important nuance: your slope weights are still unbiased without normal residuals, but p-values, confidence intervals, and prediction intervals break, and giant right-tail outliers pull the squared-error line toward them.{% endsidenote %}.

**How DORA checks it:**
Standardize the residuals into $z$-scores (how many standard deviations each miss is from zero), then compute:
- `skew = mean(z**3)`
- `excess kurtosis = mean(z**4) - 3.0`

- **Pass:** $|\text{skew}| < 1.0$ and $|\text{excess kurtosis}| < 3.0$.
- **Warn:** Otherwise. On `insurance.csv` with target `charges`, DORA prints **`Warn: skew=1.21, excess kurtosis=2.65`** (while `Linearity` passes with `OLS R²=0.75, quadratic ΔR²=0.024`) and suggests `log1p(charges)` {% sidenote "log1p-trick" %}`log1p(x)` is `log(1 + x)`. It squishes giant right-tail spikes (like $60,000 bills) closer to normal bills without crashing if a row happens to be `0`.{% endsidenote %}.

![Side-by-side histogram of raw insurance charges vs log1p(charges)](assets/notes_assets/dora-412/insurance_charges_log1p.png)

**How to spot it in EDA:** Look at DORA's **Univariate** histogram for your target column. If the histogram has one tall bar on the left and a long flat tail stretching far to the right, `Residual normality` will almost certainly warn you.

### 4. Multicollinearity: Are your input columns copying each other?

Imagine trying to measure how much **left shoe size** and **right shoe size** each add to someone's height. Because left and right shoe sizes are almost identical, the model gets confused. It might give left shoe `+50` and right shoe `-49`, and flip those signs wildly if you change three rows of data.

**How DORA checks it:**
Compute the correlation matrix of the **numeric** input columns (excluding one-hot category dummies), invert it (`np.linalg.pinv`), and take the largest diagonal value. That value is the **max VIF** (Variance Inflation Factor) {% sidenote "vif-copycat" %}Think of VIF as a "copycat score": mathematically, $\text{VIF}_j = \frac{1}{1 - R_j^2}$, where $R_j^2$ is how well the other numeric columns can rebuild column $j$. A VIF of 1 means a column brings completely fresh information. A VIF above 5 means another combination of columns already says almost the same thing (on `insurance.csv`, `max VIF = 1.01`).{% endsidenote %}.

- **Pass:** $\text{max VIF} < 5.0$.
- **Warn:** $\text{max VIF} \ge 5.0$. Drop or combine redundant features before trusting individual feature weights.

**How to spot it in EDA:** Look at DORA's **Multivariate** correlation heatmap. Any bright block of `0.85+` between two input features is your visual warning for multicollinearity.

## Why you should not run linear regression assumption checks on `{0, 1}` binary targets

Early in testing, I accidentally let the Regression Check tab run on `titantic.csv` with `Survived` (`0` or `1`) as the target. Even worse, it briefly showed a green banner saying all 4 assumptions passed {% sidenote "binary-ols" %}Nothing screams "misleading tool" like telling a student that linear regression is great for predicting a yes/no survival flag.{% endsidenote %}.

Linear regression assumes a continuous number target. When your target only takes two values (`0` and `1`), residuals can only ever land at two vertical levels for any prediction, so straight-line assumptions do not apply. `check_linear_regression_assumptions` now explicitly exits early for booleans or any column with `nunique <= 2`. (Keep an eye on 1-to-5 star ratings too: they pass `nunique > 2`, even though OLS treats the jump from 4 to 5 as identical to 1 to 2.)

## Takeaways

- You do not need `statsmodels` or `scikit-learn` to audit linear regression assumptions. Four checks in ~100 lines of pure NumPy catch curved data, fanning errors, skewed targets, and duplicate predictors in milliseconds.
- Univariate histograms, bivariate scatter plots, and correlation heatmaps are not decoration. Each one is visual evidence for one of the four OLS assumptions.

If you want to try this out on DORA, run:

```bash
uvx --from dora-eda dora
```

Peace out!
