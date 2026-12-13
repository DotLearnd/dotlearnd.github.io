---
title: The GTM data warehouse and reverse ETL
summary: How GTM teams pull CRM, product and billing data into one warehouse, model it into accounts and funnels, and push the results back into the tools sales and marketing use.
level: intermediate
minutes: 13
---
Sales lives in the CRM, marketing lives in an automation tool, product usage lives in an events database, and revenue lives in billing. Each system has part of the truth about a customer and none has all of it. A GTM engineer's job is often to join these into one picture, then get that picture back into the tools people use every day. The usual pattern has three steps: extract data into a warehouse, model it into clean tables, then sync useful fields back out with reverse ETL. This lesson walks through each step.

## Why a warehouse

Questions that sound simple cross system boundaries. "Which trial accounts used the product heavily this week but haven't talked to sales?" needs product events (usage), the CRM (sales activity) and maybe billing (plan). Joining these inside any single tool is painful or impossible. A data warehouse such as BigQuery, Snowflake, Redshift, Databricks or a plain Postgres database gives you one place to join them with SQL.

The warehouse also becomes the single source for metrics. If marketing and sales each compute "pipeline" in their own tools, they will disagree in every meeting. If both read the same table, the argument moves to the definition, which is where it belongs.

## Step 1: extract and load

The first step is getting raw data in. Most teams use a managed connector tool (Fivetran, Airbyte, Stitch and similar) or the source's own export, rather than writing every integration by hand. Typical sources:

| Source | Example tables |
| --- | --- |
| CRM (Salesforce, HubSpot) | accounts, contacts, leads, opportunities, activities |
| Marketing automation | campaigns, email events, form fills |
| Product analytics | page views, feature events, sign-ins |
| Billing (Stripe, Chargebee) | customers, subscriptions, invoices |
| Support | tickets, satisfaction scores |

Load the data as it is, into a "raw" area. Don't clean it on the way in. Keeping raw data lets you rebuild your models when a definition changes, and helps you debug when numbers look wrong.

Watch two things during loading: incremental syncs (only new or changed rows, usually keyed on an updated-at timestamp) and deletes. If a rep deletes a duplicate contact in the CRM, your warehouse needs to know, or the old row lives on and inflates counts.

## Step 2: model

Raw tables are messy: different id formats, different names for the same thing, rows for test accounts. Modelling turns them into clean tables people can trust. Many teams use dbt for this, writing each model as a SQL select with tests. A common layering:

- **Staging:** one model per raw table, renaming columns, casting types, filtering out test records.
- **Intermediate:** joins and matching, such as linking product users to CRM accounts by email domain.
- **Marts:** tables built for a purpose, such as `dim_accounts` (one row per account with its key facts) and `fct_pipeline` (one row per opportunity stage change).

A simple account model joining CRM and product usage might look like this:

```sql
select
  a.account_id,
  a.name,
  a.owner_id,
  a.segment,
  count(distinct u.user_id)               as active_users_7d,
  max(u.event_at)                         as last_seen_at,
  coalesce(s.mrr, 0)                      as mrr
from stg_crm_accounts a
left join int_users_to_accounts ua on ua.account_id = a.account_id
left join stg_product_events u
  on u.user_id = ua.user_id
 and u.event_at >= current_date - interval '7 days'
left join stg_billing_subscriptions s on s.account_id = a.account_id
group by 1, 2, 3, 4, s.mrr
```

Add tests for the things that would hurt if they broke: `account_id` is unique and not null, every opportunity links to an account, MRR is never negative. A failing test that blocks a bad number from reaching a sales dashboard saves you a painful meeting.

## Defining metrics once

Write down metric definitions and build them in one place. For example:

- **Product-qualified account:** at least 3 active users in the last 7 days and used a key feature twice.
- **Pipeline:** sum of open opportunity amounts in stages 2 to 5, excluding renewals.
- **Win rate:** won opportunities divided by won plus lost, for opportunities closed in the period.

Small wording choices change the number a lot. "Excluding renewals" or "closed in the period" versus "created in the period" can swing win rate by many points. Agree the definitions with sales and marketing leaders and store them next to the code.

## Step 3: reverse ETL

Insight in a warehouse helps analysts. It helps sales only when it shows up where reps work. Reverse ETL syncs warehouse tables back into operational tools: a CRM field, a marketing list, a Slack alert. Tools such as Hightouch and Census do this, or you can write a small job against the CRM's API.

Examples of useful syncs:

- Write `active_users_7d` and `last_seen_at` onto the CRM account so reps see usage on the record.
- Add product-qualified accounts to a sales task queue or a marketing nurture list.
- Post to a Slack channel when a large account's usage drops sharply.

A minimal sync job, with the habits that keep it safe:

```python
def sync_usage(rows, crm, dry_run=True, batch=200):
    changed = [r for r in rows if r["active_users_7d"] != r["crm_active_users_7d"]]
    for i in range(0, len(changed), batch):
        chunk = changed[i:i + batch]
        payload = [{"id": r["crm_id"], "Active_Users_7d__c": r["active_users_7d"]} for r in chunk]
        if dry_run:
            print(f"would update {len(payload)} accounts")
        else:
            crm.bulk_update("Account", payload)
```

Notice three habits: only send rows that changed (saves API limits), send in batches, and support a dry run so you can check the effect before writing.

## Pitfalls

- **API limits.** CRMs cap daily API calls. A sync that rewrites every record every hour can use up the limit and break other integrations.
- **Overwriting human edits.** If reps can edit a field and your sync also writes it, one will silently undo the other. Make synced fields read-only in the CRM, or sync into a separate field.
- **Stale data.** Show when a synced value was last updated, so reps don't act on week-old usage.
- **Ownership.** Every synced field needs an owner who knows what it means and what breaks if it is wrong.

## Interview angle

A typical GTM engineering question is "sales wants to know which free users to call - how would you build it?" A good answer walks through the pipeline: load product events and CRM data into a warehouse, match users to accounts, define a product-qualified rule with sales, model it with tests, then sync a flag and a usage score to the CRM and a task queue, with a feedback loop to check whether flagged accounts convert better. Mentioning API limits and not overwriting human edits shows real experience.

## Key takeaways

- A warehouse joins CRM, product, billing and support data that no single tool holds.
- Load raw data first, handle incremental changes and deletes.
- Model in layers (staging, intermediate, marts) with tests on the things that matter.
- Define metrics once, in writing, and build them in one place.
- Reverse ETL puts insights where reps work; send only changes, batch, and dry-run first.
- Watch API limits, avoid overwriting human edits and give each synced field an owner.

## Interview questions

1. **Sales wants to know which free users to call. How would you build it?** Load product and CRM data, match users to accounts, agree a product-qualified rule, model it with tests, sync a flag and score to the CRM and check whether flagged accounts convert better.
2. **Marketing and sales report different pipeline numbers. What do you do?** Agree one written definition and build it once in the warehouse that both read.
3. **What tests would you put on an accounts model?** Unique, non-null ids, every opportunity linked to an account, no negative revenue and freshness checks.
4. **What can go wrong with reverse ETL?** API limits, overwriting reps' edits, stale values and fields nobody owns.
5. **Why keep raw data in the warehouse?** To rebuild models when definitions change and to debug wrong numbers.

## Further reading

- [dbt: How we structure our dbt projects](https://docs.getdbt.com/best-practices/how-we-structure/1-guide-overview).
- [Kimball dimensional modelling techniques](https://www.kimballgroup.com/data-warehouse-business-intelligence-resources/kimball-techniques/dimensional-modeling-techniques/).
