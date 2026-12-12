---
title: Sampling, standard error and confidence intervals
summary: How to reason from a sample to a population - sampling methods and bias, the central limit theorem, standard error, confidence intervals for means and proportions with worked numbers, how big a sample needs to be, and the interpretation mistakes interviewers listen for.
level: intermediate
minutes: 16
---
Analysts almost never see the whole population. You survey 400 users out of 2 million, look at one week of orders, or run an experiment on 10% of traffic. The job is to say what the sample tells you about everyone, and how sure you can be. Data analyst and data scientist interviews test this constantly: "We surveyed 400 users and 30% want dark mode. How confident are we?" or "How many users do we need to survey?". This lesson builds the ideas from sampling through to confidence intervals, with numbers you can check yourself.

## Population, sample and parameter

- **Population:** everyone you care about (all active users).
- **Sample:** the subset you actually measure.
- **Parameter:** the true population value you want, such as the mean order value μ or the share who churn p. Usually unknown.
- **Statistic:** the value computed from the sample, such as the sample mean x̄ or sample proportion p̂. It estimates the parameter.

Different samples give different statistics. Statistics is about describing that variation.

## How you sample matters more than how much

| Method | How | Watch out for |
|---|---|---|
| Simple random | Every member equally likely | Needs a full list of the population |
| Stratified | Random within groups (cities, plans), then combine | Need to weight groups correctly |
| Cluster | Randomly pick whole groups (some stores), measure all inside | Members of a cluster are similar, so less information per person |
| Systematic | Every k-th item from a list | Hidden patterns in the list order |
| Convenience | Whoever is easy to reach | Usually biased; avoid for conclusions |

**Bias** does not shrink with more data. Common forms:

- **Selection bias:** surveying only users who opened the app this week misses churned users.
- **Non-response bias:** the unhappy users ignore the survey.
- **Survivorship bias:** studying only companies that succeeded.
- **Self-selection:** people who choose to join a beta are more engaged than average.

A huge biased sample gives a precise wrong answer. A modest random sample gives a less precise right one.

## The central limit theorem

If you take many random samples of size n and compute each sample's mean, those means form a distribution (the **sampling distribution**). The **central limit theorem** says that for large enough n (a common rule is 30 or more, more if the data is very skewed):

- The sample means are approximately **normally distributed**,
- centred on the true mean μ,
- with spread σ / √n.

This holds even when the underlying data is not normal, like skewed order values. It is why normal-based intervals and tests work so widely.

## Standard error

The **standard error** (SE) is the standard deviation of a statistic across samples. It measures how much your estimate would wobble if you sampled again.

- For a mean: SE = s / √n, where s is the sample standard deviation.
- For a proportion: SE = √(p̂ (1 − p̂) / n).

Notice the √n: to halve the standard error you need **four times** the sample. Do not confuse standard deviation (spread of individual values) with standard error (spread of the estimate).

## Confidence intervals

A confidence interval is estimate ± margin, where margin = critical value × SE. For 95% confidence with a normal approximation, the critical value is 1.96.

**Worked example 1: a mean.** You sample 400 orders. Mean value 52, standard deviation 20.

- SE = 20 / √400 = 20 / 20 = 1.
- 95% CI = 52 ± 1.96 × 1 = **50.04 to 53.96**.

**Worked example 2: a proportion.** 120 of 400 surveyed users want dark mode, so p̂ = 0.30.

- SE = √(0.30 × 0.70 / 400) = √0.000525 ≈ 0.0229.
- Margin = 1.96 × 0.0229 ≈ 0.045.
- 95% CI ≈ **25.5% to 34.5%**.

For small samples of means, use the **t distribution** instead of 1.96; its critical value is a little larger (about 2.09 for n = 20) to reflect extra uncertainty in s. For proportions near 0 or 1 or tiny samples, use a Wilson interval instead of the simple formula.

```python
import numpy as np
from scipy import stats

orders = np.random.default_rng(7).gamma(shape=2.0, scale=26.0, size=400)  # skewed, like real order values
mean = orders.mean()
se = orders.std(ddof=1) / np.sqrt(len(orders))
low, high = stats.t.interval(0.95, df=len(orders) - 1, loc=mean, scale=se)
print(f"mean {mean:.2f}, 95% CI {low:.2f} to {high:.2f}")

# proportion with a Wilson interval
from statsmodels.stats.proportion import proportion_confint
print(proportion_confint(count=120, nobs=400, alpha=0.05, method="wilson"))
```

## What "95% confidence" means, and what it does not

Correct: if we repeated the sampling many times and built an interval each time, about 95% of those intervals would contain the true value. The method has a 95% hit rate.

Not quite right (but common): "there is a 95% probability the true value is in this interval". In the frequentist view the true value is fixed; this particular interval either contains it or not. Interviewers often ask you to explain this distinction. (A Bayesian credible interval does support the probability statement, under its prior.)

Also: a 95% CI is not the range where 95% of individual values fall. That is a different thing, a prediction or reference range, and it is much wider.

## How big a sample do you need?

Rearrange the margin formula. For a proportion with margin E at 95%:

n = 1.96² × p (1 − p) / E²

Using p = 0.5 (the worst case, giving the largest n) and E = 3 percentage points:

n = 3.8416 × 0.25 / 0.0009 ≈ 1067.1, so **1,068 people**.

Two things interviewers like you to notice: the answer does not depend on the population size (once the population is much larger than the sample), and halving the margin to 1.5 points needs four times the people, about 4,269.

For experiments, sample size also depends on the smallest effect you care to detect and the power you want; that is covered in the hypothesis testing lesson.

## Comparing two groups

When two confidence intervals overlap, the difference may still be statistically significant; overlap is not a valid test. Compute an interval for the **difference** directly: SE of the difference = √(SE₁² + SE₂²), and check whether that interval includes zero.

## Bootstrap: intervals without formulas

For statistics with no easy formula (median, 90th percentile, ratio metrics), use the **bootstrap**: resample your data with replacement thousands of times, compute the statistic each time, and take the 2.5th and 97.5th percentiles of those results as a 95% interval. It is simple, works for almost anything, and is common in product analytics.

## Interview questions

**Q:** What is the difference between standard deviation and standard error?

Standard deviation describes the spread of individual data points; standard error describes how much a statistic like the mean would vary across repeated samples, s / √n for the mean.

**Q:** 30% of 400 surveyed users want a feature. Give a 95% confidence interval.

SE = √(0.3 × 0.7 / 400) ≈ 0.023, margin ≈ 0.045, so roughly 25.5% to 34.5%, assuming a random sample.

**Q:** How many people do you need for a ±3 point margin at 95%?

About 1,068, using p = 0.5 as the worst case.

**Q:** Why doesn't a bigger sample fix selection bias?

Bias shifts the estimate in one direction; more data only makes the wrong estimate more precise.

**Q:** How would you get a confidence interval for the median session length?

Bootstrap: resample with replacement many times, compute the median each time, and take the 2.5th and 97.5th percentiles.

## Further reading

- [OpenIntro Statistics (free textbook)](https://www.openintro.org/book/os/) sampling, the central limit theorem and inference, with exercises
- [Seeing Theory](https://seeing-theory.brown.edu/) interactive visuals of sampling distributions and confidence intervals
