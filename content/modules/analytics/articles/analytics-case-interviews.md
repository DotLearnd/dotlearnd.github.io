---
title: Analytics case interviews
summary: How to handle the open-ended analyst round - "metric X dropped 10%, why?", "how would you measure feature Y?", "should we launch?" - with a repeatable structure, the HEART and funnel frameworks, segmentation, sanity checks for data problems, and how to present a recommendation.
level: intermediate
minutes: 16
---
Most analyst and product data scientist loops include a case round with no single right answer. The interviewer gives a business situation and watches how you think: do you clarify before diving in, do you rule out data problems, do you break a metric down sensibly, and do you end with a recommendation someone could act on? This lesson gives you a structure for the three most common case types and the frameworks that make them easier.

## The three common case types

1. **Diagnosis:** "Daily orders dropped 10% last week. Why?"
2. **Measurement:** "We launched saved carts. How would you measure success?"
3. **Decision:** "Our test shows +2% conversion but −1% average order value. Should we launch?"

They share one structure: clarify, plan, analyse, recommend.

## Step 1: clarify

Never start analysing straight away. Ask:

- **Definitions:** how is the metric calculated? Orders placed or completed? Unique users or sessions?
- **Scope:** all platforms and regions, or one? Since when exactly?
- **Size:** is 10% outside the normal week-to-week variation? What did the same week last year look like?
- **Context:** any launches, outages, marketing changes, holidays, pricing changes, competitor events?

A good clarification can solve the case. "Last week included a festival in the previous year's comparison" changes everything.

## Step 2: rule out data problems first

Before believing a real-world change, check the measurement:

- Did a tracking event change or break with an app release? Is the drop only on one app version?
- Did a pipeline fail or arrive late, so the latest days are incomplete?
- Did a definition change (bots filtered, test accounts excluded)?
- Do other sources agree, for example payments data versus app events?

Interviewers often build the case so that the answer is a logging bug. Saying "I'd first confirm the data is right" earns credit every time.

## Step 3: decompose the metric

Break the metric into parts that multiply or add, then find which part moved.

```text
Orders = Visitors × Conversion rate
       = (New + Returning visitors) × (sessions with add-to-cart / sessions) × (checkouts / add-to-carts)
Revenue = Orders × Average order value
```

Then **segment** each part. The usual dimensions:

- Platform (Android, iOS, web) and app version
- Geography (city, region)
- New versus returning users
- Traffic source (organic, paid, referral, push notifications)
- Product category, device type, payment method

The pattern of the drop points to the cause. All segments down equally suggests something external (season, a competitor sale) or a global data issue. One segment down (Android version 8.4 only) points to a release bug. One traffic source down (paid) points to marketing spend changes.

```flow
title: Diagnosing a metric drop
Clarify -> Data check: definition, timing, tracking
Data check -> Decompose: traffic times conversion
Decompose -> Segment: platform, region, source, user type
Segment -> Hypothesis: one segment explains most of it
Hypothesis -> Recommend: fix, monitor or accept
```

## A worked diagnosis

"Orders down 10% week over week."

1. Clarify: completed orders, all regions, comparing Monday to Sunday with the previous week. Normal weekly variation is about ±3%, so this is unusual.
2. Data: payment-provider totals also fell 10%, so it is not only a tracking issue.
3. Decompose: visitors flat; conversion down from 4.0% to 3.6%.
4. Funnel: add-to-cart rate flat; checkout completion fell sharply.
5. Segment: the fall is almost entirely Android, app version 8.4, released Tuesday, and among users paying with UPI.
6. Hypothesis: the new release broke a step of the UPI payment flow on Android.
7. Recommend: alert the mobile team, check error logs for that screen, consider rolling back or hotfixing, and estimate lost orders to size urgency. Add an alert on checkout completion by platform so it is caught within hours next time.

## Measuring a feature: choosing metrics

Use a framework so you cover more than one dimension. Google's **HEART** framework:

| Letter | Meaning | Example for saved carts |
|---|---|---|
| Happiness | Attitudes, satisfaction | Survey score on checkout ease |
| Engagement | Depth of use | Carts saved per active user |
| Adoption | New users of the feature | Share of users who save a cart in week one |
| Retention | Users coming back | Share who return to a saved cart within 7 days |
| Task success | Efficiency, errors | Conversion from saved cart to purchase, time to checkout |

Then pick:

- **One primary (north star) metric** the feature is meant to move, such as purchases per user.
- **Supporting metrics** that explain how (adoption, saved-cart conversion).
- **Guardrail metrics** that must not get worse (page load time, refunds, overall conversion, revenue per user).

Pair each metric with the "goals, signals, metrics" idea: what is the goal, what user behaviour signals it, what number captures that signal.

## Deciding: trade-offs and launch calls

"+2% conversion, −1% average order value." Work it through:

- Revenue per visitor ≈ conversion × AOV. 1.02 × 0.99 = 1.0098, about **+1%**. That is a net gain, if both effects are statistically real.
- Check confidence intervals for each and for revenue per visitor directly.
- Look for segment effects: is AOV down because more small first-time orders came in? That might be good (new customers) or bad (cannibalising bigger orders).
- Consider long-term effects: does the change affect retention, margin or returns? Short tests can miss these.
- Recommend clearly: "Launch, since revenue per visitor rises about 1%, the AOV drop comes from new users' first orders, and guardrails are flat. Monitor 30-day retention and margin."

## Business metrics you should know

- **Conversion rate**, **average order value (AOV)**, **revenue per user**.
- **DAU, WAU, MAU** and **stickiness** (DAU/MAU).
- **Retention** (day-1, day-7, day-30, cohort curves) and **churn**.
- **CAC** (customer acquisition cost), **LTV** (lifetime value) and the LTV to CAC ratio.
- **Gross margin**, **contribution margin** per order for marketplaces.
- **Funnel step rates** and **drop-off**.

## Presenting the answer

End every case with a short structure:

1. The answer or recommendation in one sentence.
2. The two or three pieces of evidence that support it.
3. Risks and what you would check next.
4. What you would monitor going forward.

Talk through your reasoning while you work. Interviewers grade the process: structured thinking, sensible prioritisation (check the biggest segments first) and business sense.

## Interview questions

**Q:** Daily active users fell 8% yesterday. What do you do first?

Clarify the definition and whether the drop is outside normal variation, then check for data issues (tracking changes, late pipelines, a release) before looking for real causes.

**Q:** How would you break down a revenue drop?

Revenue = visitors × conversion × average order value; find which factor moved, then segment it by platform, region, source and user type.

**Q:** What is a guardrail metric?

A metric that must not get worse when you optimise another, such as latency, refunds or unsubscribes during a conversion test.

**Q:** Conversion is +2% but AOV is −1%. Launch?

Revenue per visitor is about +1% if both effects are real; check significance, segments and long-term effects, then decide, usually launching with monitoring.

**Q:** How would you measure the success of a new search feature?

Primary: purchases from search per user. Supporting: search usage, click-through, zero-result rate, time to first click. Guardrails: overall conversion, latency, revenue per visitor.

## Further reading

- [Measuring the User Experience on a Large Scale (Google, HEART framework)](https://research.google/pubs/measuring-the-user-experience-on-a-large-scale-user-centered-metrics-for-web-applications/) the paper that introduced HEART and goals, signals, metrics
- [16 Startup Metrics (a16z)](https://a16z.com/16-startup-metrics/) clear definitions of CAC, LTV, churn and other business metrics
