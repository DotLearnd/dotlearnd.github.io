---
title: Experiments and attribution for GTM
summary: How to tell whether a campaign, sequence or routing change actually worked - A/B tests, holdouts, sample sizes, and the limits of attribution models.
level: intermediate
minutes: 13
---
A GTM engineer builds a lot of things that are supposed to increase revenue: a new lead score, an AI-written email sequence, faster routing, a product-qualified alert. Every one of them will appear to work if you only look at the people who got it, because those people were often chosen for being promising. The skill that separates a strong GTM engineer from a busy one is proving cause and effect. This lesson covers experiments, holdouts and attribution, and how to report results honestly.

## The core problem: selection

Suppose you launch an AI outreach sequence for accounts with high intent scores and their reply rate is 12%, while the general reply rate is 4%. Did the sequence triple replies? Probably not by itself. High-intent accounts would likely reply more to any email. The comparison mixes two effects: who was chosen, and what was done to them.

To isolate the effect of what you did, you need a fair comparison group: people like the ones who got the change, who didn't get it.

## A/B tests

In an A/B test, you randomly split eligible people or accounts into groups. Group A gets the current approach (control), group B gets the new one (treatment). Because the split is random, the groups are alike on average in everything except the change, so a difference in outcome can be credited to the change.

Practical rules:

- **Randomise at the right level.** If several people at one company might get different emails and talk to each other, randomise by account, not by person.
- **Decide the metric first.** Pick the primary outcome (for example meetings booked within 30 days) before you start, not after you see the data.
- **Keep the split stable.** A hash of the account id gives a consistent assignment without storing a table.

```python
import hashlib

def bucket(account_id: str, experiment: str, treatment_share: float = 0.5) -> str:
    h = int(hashlib.sha256(f"{experiment}:{account_id}".encode()).hexdigest(), 16)
    return "treatment" if (h % 10_000) / 10_000 < treatment_share else "control"
```

Including the experiment name in the hash means different experiments get independent splits.

## Holdouts

Sometimes you can't run a clean A/B test because everyone should get the new thing, or the change is always on, like a lead score that drives routing. A holdout keeps a small random group, often 5 to 10%, out of the change for a period. Comparing the holdout with everyone else shows the lift. Holdouts are especially useful for always-on programmes such as nurture emails, where teams otherwise assume the programme works because it has always been there.

## How big a sample you need

Small tests lie. If 3 of 50 accounts book a meeting in control and 6 of 50 in treatment, that looks like double, but the difference could easily be chance. Before running a test, estimate the sample size needed to detect the effect you care about.

A rough rule for comparing two conversion rates: the smaller the baseline rate and the smaller the lift you want to detect, the more samples you need. Detecting a change from 4% to 5% needs several thousand per group; from 4% to 8% needs a few hundred. Use an online sample size calculator or a stats library rather than guessing.

```python
from math import sqrt

def two_proportion_z(conv_a, n_a, conv_b, n_b):
    p_a, p_b = conv_a / n_a, conv_b / n_b
    p = (conv_a + conv_b) / (n_a + n_b)
    se = sqrt(p * (1 - p) * (1 / n_a + 1 / n_b))
    return (p_b - p_a) / se   # |z| above about 1.96 is significant at the 5% level

two_proportion_z(3, 50, 6, 50)     # about 1.03, not significant
two_proportion_z(120, 3000, 165, 3000)  # about 2.73, significant
```

Two more traps: don't stop the test the moment it looks good ("peeking" inflates false positives), and don't test twenty variants then report only the winner.

## Attribution models

Attribution tries to answer "which marketing touches produced this deal?" A buyer may read a blog post, attend a webinar, get three emails and talk to a rep before signing. Common models split the credit differently:

| Model | How credit is split |
| --- | --- |
| First touch | All credit to the first interaction |
| Last touch | All credit to the last interaction before conversion |
| Linear | Equal credit to every touch |
| Time decay | More credit to touches closer to conversion |
| W-shaped | Extra credit to first touch, lead creation and opportunity creation |

These models are useful for describing journeys, but they are rules, not measurements of cause. A last-touch model will always favour whatever happens just before a demo, such as a branded search ad, even if the buyer was already decided. Use attribution to see patterns, and use experiments and holdouts when you need to know whether something caused revenue.

## Leading and lagging metrics

Revenue takes months to show up in business-to-business sales, which is too slow to judge most experiments. So teams pick a leading metric that predicts revenue and moves faster: meetings booked, opportunities created, or product-qualified accounts. Check from time to time that the leading metric still predicts the lagging one. An email sequence that books many meetings that never turn into opportunities is not a win.

## Reporting results honestly

A good experiment write-up includes:

- What changed, for whom, and how people were assigned.
- The primary metric, decided in advance, with the numbers for both groups.
- Whether the difference is statistically significant, and the size of the effect.
- Anything that went wrong, such as a bug that sent treatment emails to some control accounts.
- The decision: roll out, iterate or stop.

Reporting a neutral or negative result is valuable. It stops the team investing in something that doesn't work, and it builds trust in your positive results.

## Interview angle

Interviewers often ask "you launched an AI email sequence and replies went up - how do you know it worked?" A strong answer names the selection problem, proposes a randomised split by account with a pre-chosen metric, checks the sample size, avoids peeking, and follows the leading metric through to opportunities. Mentioning a holdout for always-on programmes and the limits of last-touch attribution shows you understand GTM measurement beyond dashboards.

## Key takeaways

- Comparing treated people with everyone else mixes the effect of the change with who was chosen.
- A/B tests with random assignment, at the right level, isolate cause.
- Holdouts measure always-on programmes.
- Estimate sample size before testing, don't peek and don't cherry-pick variants.
- Attribution models describe journeys; they don't prove cause.
- Use leading metrics for speed, check they predict revenue, and report every result honestly.

## Interview questions

1. **Replies went up after an AI sequence. How do you know it worked?** Name the selection problem, run a random split by account with a pre-chosen metric, check sample size, avoid peeking and follow through to opportunities.
2. **How do you measure an always-on nurture programme?** Keep a small random holdout out of it and compare outcomes.
3. **What is wrong with last-touch attribution?** It gives all credit to the final touch, which favours actions taken by buyers who had already decided.
4. **Why choose a leading metric?** Revenue is slow in B2B, so a faster metric that predicts it lets you judge experiments sooner, as long as you check it still predicts revenue.
5. **What goes into an experiment write-up?** The change, assignment, the pre-chosen metric for both groups, significance and effect size, problems found and the decision.

## Further reading

- [Evan Miller's sample size calculator](https://www.evanmiller.org/ab-testing/sample-size.html).
- [Trustworthy Online Controlled Experiments](https://experimentguide.com/) by Kohavi, Tang and Xu.
