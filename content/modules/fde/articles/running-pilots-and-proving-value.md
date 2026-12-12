---
title: Running pilots and proving value
summary: How to scope, run and close a customer pilot - success criteria agreed up front, a baseline, a thin end-to-end slice, weekly measurement, production readiness, the handover, and how to turn a pilot into a lasting deployment.
level: intermediate
minutes: 15
---
Most forward deployed work starts as a pilot: a short, time-boxed project where the customer tests whether your product solves a real problem before committing more money. Pilots fail for predictable reasons. Nobody agreed what success means, the team built something impressive that nobody uses, or the pilot "worked" but could not survive in production. This lesson walks through a pilot from scoping to handover, with the checks you can describe in an interview.

## Before you start: agree what success means

Write success criteria with the customer before any code. Good criteria are specific, measurable and owned by the customer, not by you.

- Weak: "Improve forecasting with AI."
- Strong: "For 40 pilot stores, reduce stock-outs on the top 200 products by 15% compared with the same eight weeks last year, with planners using the forecast in their weekly order."

Each criterion should name the metric, the baseline, the target, the time window and who confirms the result. Add one or two adoption criteria too, such as "at least 10 of 12 planners use the tool weekly by week 6". A model nobody uses has zero business value, however accurate it is.

Also agree what is out of scope, the end date, and who decides at the end whether to expand. A one-page pilot charter with these items avoids most arguments later.

## Measure the baseline first

You cannot prove improvement without a "before". In week one, measure how the work is done today: how long it takes, the error rate, the cost, how often the bad outcome happens. Sometimes the customer's own reports give this. Sometimes you have to sit with the team and time a task.

Record how you measured it, so that the "after" uses exactly the same method. Changing the measurement halfway through is the easiest way to make results look better than they are, and an experienced sponsor will notice.

## Build a thin slice end to end

Resist building the perfect model or the full platform first. Build the thinnest version that goes from real input to a real decision:

1. Connect one real data source, even with a manual export at first.
2. Produce a simple output, perhaps from a baseline rule or a simple model.
3. Put that output where the user already works: their spreadsheet, their existing tool, or a simple page.
4. Watch someone use it and note where they hesitate.

A thin slice exposes the hard problems early: missing data, access approvals, the format users actually need, and edge cases nobody mentioned in discovery. You then improve the parts that matter instead of polishing the parts that do not.

## Weekly rhythm

A pilot of six to twelve weeks needs a steady rhythm.

- **A weekly check-in** with the operators to see the tool in use and collect feedback.
- **A weekly written update** to the sponsor: status, metric so far, risks, asks.
- **A metrics view** that both sides can see, showing the success metric against baseline. Update it from data, not by hand, where you can.
- **A decision log** of scope changes and why they were made.

If the metric is not moving by the midpoint, say so early and propose a change. A pilot that ends with "we learned the data is not good enough, and here is what would fix it" is still useful. A pilot that hides problems until the final review is not.

## Make it safe to run

Even a pilot touches real data and real decisions. Basic engineering discipline protects you and the customer. The twelve-factor app principles are a practical checklist for this:

- **Config in the environment**, not in code, so secrets and URLs differ per environment without code changes.
- **Separate build, release and run stages**, so you know exactly what code is live.
- **Logs as event streams**, sent somewhere both sides can search when something goes wrong.
- **Disposable processes**, so a restart does not lose work.

Add the basics your customer's security team will ask about: who can access the system, how data is stored and deleted, and what happens if your service is down. A short architecture diagram and a data-flow description answer most questions.

```flow
title: Pilot data flow
Customer warehouse -> Secure connector: nightly extract
Secure connector -> Feature pipeline: cleaned tables
Feature pipeline -> Forecast model: features
Forecast model -> Planner sheet: forecast per store
Planner sheet -> Metrics view: orders and stock-outs
```

## Monitoring and incidents

Decide what "broken" means before it happens. For a forecasting pilot that might be: the nightly job did not run, the input row count dropped by more than half, or the forecast error jumped. Alert on those signals and write a short runbook: what to check first, who to call, how to roll back.

When something does go wrong, write a blameless postmortem: what happened, the impact, the timeline, the root causes, and the actions with owners. Customers often trust a team more after a well-handled incident, because they see how problems will be dealt with later.

## The final review

The closing meeting should be easy to follow:

1. Remind everyone of the agreed success criteria.
2. Show the results against baseline, using the same measurement method.
3. Show adoption: who used it and how often, with a quote or two from operators.
4. Be honest about what did not work and why.
5. Propose the next step with a clear scope, timeline and cost, or recommend stopping if the value is not there.

Recommending that a pilot not expand can feel risky, but it builds long-term credibility. Sponsors remember the engineer who told them the truth.

## From pilot to production

A pilot that succeeds still needs work before it can run for years:

- Replace manual steps (exports, hand-run notebooks) with automated, monitored jobs.
- Add tests for data quality, not just code.
- Document how the system works and how to operate it.
- Train the customer's team, and agree who owns what after you leave.
- Plan for change: new data sources, new stores, model retraining.

The handover is part of the job, not an afterthought. A deployment that depends on one FDE being on call forever is a risk to everyone.

## Worked example: estimating value

Suppose a planner team of 12 people each spends 6 hours a week building orders. Your tool cuts that to 4 hours. That saves 2 hours × 12 people × 48 working weeks = 1,152 hours a year. If stock-outs on key products also drop, the sponsor can estimate the sales recovered. Present both, label the estimates as estimates, and show your working. Executives trust numbers they can check.

## Interview questions

1. **How would you define success for a pilot?** Specific, measurable criteria owned by the customer: metric, baseline, target, time window, who confirms; plus adoption criteria and an agreed end date.
2. **Why measure a baseline before building?** Without a "before" measured the same way, you cannot prove improvement, and changing methods later makes results unreliable.
3. **What is a thin slice and why build one first?** The simplest path from real input to a real decision in the user's workflow. It surfaces data, access and usability problems early.
4. **The metric is flat at the pilot's midpoint. What do you do?** Tell the sponsor now, explain likely causes, propose a change in approach or scope, and agree whether to continue.
5. **What makes a pilot ready for production?** Automated, monitored jobs; data quality tests; documentation and runbooks; trained owners; security review; a plan for change.
6. **How do you present results to an executive?** Start with the agreed criteria, show results against baseline with the same method, adoption evidence, honest limits, and a clear recommendation.

## Further reading

- [The Twelve-Factor App](https://12factor.net/) - a short, practical checklist for running services safely.
- [Google SRE book: postmortem culture](https://sre.google/sre-book/postmortem-culture/) - how to write blameless incident reviews.
- [Palantir: Dev versus Delta](https://blog.palantir.com/dev-versus-delta-demystifying-engineering-roles-at-palantir-ad44c2a6e87) - how a deployment-focused engineering role works day to day.
