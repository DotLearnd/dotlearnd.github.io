---
title: Data observability and data incidents
summary: Keeping pipelines trustworthy once they are in production - the five signals (freshness, volume, schema, distribution, lineage), data SLAs, alerting without noise, a step-by-step playbook for a broken dashboard, safe backfills, and blameless postmortems for data teams.
level: advanced
minutes: 16
---
Tests catch the problems you thought of in advance. Production data fails in ways nobody predicted: an upstream team renames a column, a mobile release stops sending an event, a vendor API starts returning duplicates, or a job succeeds but loads only half the rows. The first person to notice is often an executive looking at a dashboard that is suddenly wrong. **Data observability** is the practice of detecting these problems quickly, finding their cause and impact, and fixing them in a controlled way. Senior data engineer interviews ask about it directly: "A key dashboard shows revenue down 40% this morning. Walk me through what you do."

## The five signals

| Signal | Question | Example check |
|---|---|---|
| Freshness | Is the data up to date? | Latest `loaded_at` is within 2 hours |
| Volume | Did the expected amount arrive? | Today's row count within ±30% of the same weekday's average |
| Schema | Did the structure change? | Columns added, removed, renamed or changed type |
| Distribution | Do the values look normal? | Null rate, distinct count, mean or share of each category within past ranges |
| Lineage | What depends on what? | Which models and dashboards read this table |

The first four detect problems; lineage tells you who is affected and where the problem started.

## Implementing the checks

You do not need a commercial tool to start. A few SQL checks scheduled after each load cover most incidents:

```sql
-- freshness: hours since the last order loaded
select extract(epoch from now() - max(_loaded_at)) / 3600 as hours_stale
from raw_shop.orders;

-- volume: today's rows against the last four same weekdays
with daily as (
  select created_at::date as d, count(*) as n
  from analytics.fct_orders
  where created_at >= current_date - 28
  group by 1
)
select n as today,
       (select avg(n) from daily
         where extract(dow from d) = extract(dow from current_date)
           and d < current_date) as typical
from daily where d = current_date;

-- distribution: share of orders with a null city
select avg(case when city is null then 1 else 0 end) as null_city_rate
from analytics.fct_orders
where order_date = current_date - 1;
```

dbt source freshness, dbt tests with thresholds, and packages for anomaly checks give you the same in configuration. Dedicated observability tools add automatic baselines learned from history and column-level lineage.

## Data SLAs and ownership

Not every table deserves an alert at 3 AM. Agree with consumers on a few **data SLAs**, for example: "`fct_orders` is complete for yesterday by 7 AM IST, with fewer than 0.1% rows missing a customer". Then:

- Give every important table an **owner** (a team, not a person).
- Tag tables by tier: tier 1 (finance, executive dashboards, ML features in production), tier 2, and the rest.
- Page only on tier 1 SLA breaches; send the rest to a channel for working hours.
- Publish status: a banner on the dashboard ("data delayed, investigating") stops people making decisions on bad numbers.

**Data contracts** with upstream teams (covered in the governance lesson) prevent many incidents by making schema changes deliberate.

## Alerting without noise

Alert fatigue kills observability programmes. Habits that help:

- Use **seasonal baselines** (same weekday, same hour) instead of fixed thresholds, since traffic on Sunday is not Monday's.
- Alert on **symptoms consumers care about** (late or incomplete tier 1 tables) rather than every intermediate step.
- Group related alerts: one upstream failure should produce one alert, not fifty for every downstream model. Lineage makes this possible.
- Review alerts monthly and delete those nobody acted on.

## Playbook: a dashboard shows revenue down 40%

1. **Acknowledge** in the incident channel so people know someone is on it, and mark the dashboard as under investigation.
2. **Confirm it is a data problem, not a business one.** Compare with an independent source: payment provider totals, the production database, yesterday's numbers in another tool.
3. **Check freshness and volume** along the lineage, from the dashboard back to the raw tables. Where does the drop first appear?
4. **Narrow down** using segments: is the drop in one platform, one country, one payment method? A drop only in Android orders after yesterday's app release points to a tracking change.
5. **Check recent changes:** dbt or pipeline deploys, upstream schema changes, vendor incidents, job failures or partial runs.
6. **Mitigate:** pause downstream jobs that would spread the bad data (for example, reverse ETL syncing wrong values into the CRM), and roll back the change if one caused it.
7. **Fix and backfill** the affected dates (below), then verify the numbers against the independent source.
8. **Communicate:** what was wrong, which dates and reports were affected, and when it was corrected.
9. **Postmortem** within a few days.

```seq
title: Data incident timeline
actors: Analyst, Data on-call, Pipeline, Upstream team
Analyst -> Data on-call: revenue dashboard down 40 percent
Data on-call -> Pipeline: check freshness and volume by layer
note: raw orders complete, staging drops Android rows
Data on-call -> Upstream team: field renamed in app release 8.4
Data on-call -> Pipeline: map new field, backfill two days
Data on-call -> Analyst: fixed and verified, postmortem Friday
```

## Safe backfills

Rerunning history is where incidents often get worse.

- Make jobs **idempotent**: rerunning a date replaces that date's data rather than appending duplicates (partition overwrite or merge on keys).
- Backfill into a **staging copy** first, compare totals with expectations, then swap.
- Process in **date order** and in batches so you can stop halfway.
- Watch warehouse cost; a careless full backfill of years of events can be expensive.
- Notify consumers that historical numbers for those dates will change.

## Blameless postmortems

A postmortem records what happened, the impact, the timeline, the root causes, and action items with owners. **Blameless** means it focuses on how the system allowed the mistake (no contract on that field, no volume check on staging, no alert), not on who renamed the column. Good action items are specific: "add a volume check on `stg_events` comparing Android share with the 7-day average", not "be more careful".

## Interview questions

**Q:** What are the main signals of data observability?

Freshness, volume, schema, distribution and lineage.

**Q:** A pipeline job succeeded but the table has half the usual rows. How would you catch that automatically?

A volume check comparing today's count with a seasonal baseline (same weekday average), alerting when it falls outside a tolerance.

**Q:** How do you avoid alert fatigue?

Alert on tier 1 SLAs and consumer-facing symptoms, use seasonal baselines, group alerts by upstream cause via lineage, and remove alerts nobody acts on.

**Q:** What makes a backfill safe?

Idempotent jobs that overwrite or merge by key, staging and validation before swapping, batching, cost awareness and telling consumers.

**Q:** What is a blameless postmortem?

A write-up of an incident that focuses on system and process gaps rather than individuals, with concrete action items.

## Further reading

- [Add data tests to your DAG (dbt Developer Hub)](https://docs.getdbt.com/docs/build/data-tests) the building blocks for automated data checks
- [Postmortem Culture: Learning from Failure (Google SRE book)](https://sre.google/sre-book/postmortem-culture/) how blameless postmortems work, from the team that popularised them
