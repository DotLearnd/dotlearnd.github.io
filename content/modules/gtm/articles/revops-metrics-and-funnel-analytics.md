---
title: Revenue metrics and funnel analytics
summary: The numbers GTM engineers are asked to build and explain - funnel conversion and velocity, pipeline coverage, CAC, payback, LTV, churn and net revenue retention, cohort analysis in SQL, attribution, and the dashboard and data pitfalls that make these numbers wrong.
level: intermediate
minutes: 16
---
A GTM (go-to-market) engineer sits between sales, marketing and data. Much of the job is turning messy CRM and billing data into numbers leaders trust: how many leads become customers, how fast, at what cost, and how much revenue stays. Interviewers check that you know what each metric means, how to compute it in SQL, and how it goes wrong. This lesson covers the metrics most B2B software companies use.

## The funnel, stage by stage

Most B2B funnels have stages like these, though names differ between companies:

```flow
title: A B2B funnel
Visitor -> Lead: fills a form or is sourced
Lead -> MQL: fits profile and shows interest
MQL -> SQL: sales accepts it
SQL -> Opportunity: real deal with a value
Opportunity -> Customer: closed won
```

- **MQL (marketing qualified lead):** a lead that meets marketing's criteria, often a fit score plus activity.
- **SQL (sales qualified lead):** a lead sales has accepted as worth pursuing.
- **Opportunity:** a deal with an amount, a stage and an expected close date.

For each step, track the **conversion rate** (what share move to the next stage) and the **time in stage**. A drop in MQL-to-SQL conversion might mean marketing is sending poorer leads, or that sales is too busy to follow up. The number tells you where to look, not what the cause is.

## Pipeline metrics

- **Pipeline value:** the total amount of open opportunities, often weighted by the probability of each stage.
- **Pipeline coverage:** pipeline for a period divided by the sales target for that period. Many teams aim for roughly three times coverage, but the right ratio depends on their historical win rate.
- **Win rate:** closed-won deals divided by all closed deals (won plus lost) in a period. Decide whether you count by number of deals or by value, and say which.
- **Average deal size** and **sales cycle length** (days from opportunity created to closed).
- **Sales velocity:** a single number combining the others.

```text
sales velocity per day = (number of opportunities x win rate x average deal size) / sales cycle length in days
```

If any input improves, velocity improves. It is a useful way to discuss trade-offs: a programme that raises deal size but lengthens the cycle may not help.

## Unit economics

- **CAC (customer acquisition cost):** sales and marketing spend in a period divided by new customers won in that period. Be clear about what spend is included (salaries, tools, ads).
- **CAC payback:** months of gross margin from a new customer needed to recover their CAC. For example, CAC of 6,000 and monthly revenue of 1,000 at 80% gross margin gives 6,000 / 800 = 7.5 months.
- **LTV (lifetime value):** a rough estimate of the gross margin a customer brings over their life, often average monthly revenue × gross margin ÷ monthly churn rate. It is sensitive to the churn estimate, so treat it as a rough guide.
- **LTV to CAC ratio:** commonly quoted, but only as good as the LTV estimate behind it.

## Revenue retention

For subscription businesses, these are often the most important numbers.

- **Logo churn:** share of customers who cancel in a period.
- **Gross revenue retention (GRR):** revenue kept from existing customers, counting downgrades and churn but not expansion. It cannot exceed 100%.
- **Net revenue retention (NRR):** revenue from a cohort of existing customers now, divided by their revenue a year ago, including expansion, downgrades and churn.

```text
NRR = (starting MRR + expansion - contraction - churned MRR) / starting MRR
```

Example: customers paying 100,000 a month a year ago now pay 112,000 after 20,000 of upgrades, 3,000 of downgrades and 5,000 of cancellations. NRR is 112,000 / 100,000 = 112%. GRR is (100,000 − 3,000 − 5,000) / 100,000 = 92%.

## Cohort analysis in SQL

Cohorts group customers by when they started, so you compare like with like. A typical interview task: monthly retention by signup cohort.

```sql
with cohorts as (
  select customer_id, date_trunc('month', min(started_at)) as cohort_month
  from subscriptions
  group by customer_id
),
activity as (
  select distinct s.customer_id, date_trunc('month', m.month) as active_month
  from subscriptions s
  join months m on m.month between date_trunc('month', s.started_at) and coalesce(s.ended_at, now())
)
select c.cohort_month,
       (extract(year from age(a.active_month, c.cohort_month)) * 12
        + extract(month from age(a.active_month, c.cohort_month)))::int as month_number,
       count(distinct a.customer_id) as active_customers
from cohorts c
join activity a using (customer_id)
group by 1, 2
order by 1, 2;
```

Divide each row by the cohort's month-0 count to get retention percentages. Explain the `months` calendar table: it gives one row per month so customers active across several months appear in each.

## Funnel conversion in SQL

```sql
select date_trunc('month', created_at) as month,
       count(*) as leads,
       count(*) filter (where mql_at is not null) as mqls,
       count(*) filter (where sql_at is not null) as sqls,
       round(100.0 * count(*) filter (where sql_at is not null)
             / nullif(count(*) filter (where mql_at is not null), 0), 1) as mql_to_sql_pct
from leads
group by 1
order by 1;
```

Two things interviewers watch for: `nullif` to avoid dividing by zero, and grouping by the month the lead was created (a cohort view) rather than mixing leads created in one month with conversions in another.

## Attribution

Attribution assigns credit for a deal to marketing touches.

- **First touch:** all credit to the first interaction.
- **Last touch:** all credit to the final interaction before conversion.
- **Multi-touch (linear, time-decay, position-based):** spreads credit across touches.

No model is "true". Each answers a different question. Many teams combine a simple model with experiments (holdout groups, geo tests) and asking customers how they heard about the product. Be ready to say why last-touch tends to over-credit channels like branded search.

## Pitfalls that make numbers wrong

- **Inconsistent stage definitions:** reps move deals to stages differently. Write definitions down and enforce required fields.
- **Duplicates:** the same company or person in the CRM twice inflates leads and deflates conversion.
- **Backdated or edited records:** opportunity amounts and dates change; keep history (snapshot tables) if you report on what the pipeline looked like on a past date.
- **Time zones and fiscal calendars:** a deal closed at 11 PM on the last day of the quarter in one time zone may land in the next quarter in another.
- **Survivorship:** only analysing current customers hides why others left.
- **Currency:** convert at a consistent rate and say which.

## Building a dashboard leaders use

Start from the questions leaders ask weekly ("are we on track for the quarter?", "where is the funnel leaking?"). Show a few metrics with targets and trends, not fifty charts. Define every metric in a glossary linked from the dashboard. Show data freshness. When numbers move sharply, check the data pipeline before announcing a business change.

## Interview questions

1. **How do you calculate net revenue retention, and how does it differ from gross revenue retention?** NRR includes expansion; GRR excludes it and cannot exceed 100%. Show the formula with a small example.
2. **MQL-to-SQL conversion dropped 30% this month. How do you investigate?** Check data first (definitions, duplicates, pipeline changes), then segment by source, region, rep and lead score, and talk to sales and marketing.
3. **Write SQL for monthly cohort retention.** Find each customer's first month, build activity per month, group by cohort and months since start, and divide by month-0 counts.
4. **What is pipeline coverage and what is a good level?** Pipeline divided by target; the right level depends on win rate, often around three times.
5. **What are the weaknesses of last-touch attribution?** It ignores earlier touches and over-credits channels near the decision, such as branded search.
6. **Compute CAC payback for CAC 6,000, monthly revenue 1,000 and gross margin 80%.** 6,000 / (1,000 × 0.8) = 7.5 months.

## Further reading

- [a16z: 16 startup metrics](https://a16z.com/16-startup-metrics/) - definitions of common revenue and growth metrics, with common mistakes.
- [PostgreSQL: WITH queries](https://www.postgresql.org/docs/current/queries-with.html) - CTEs used in cohort and funnel queries.
