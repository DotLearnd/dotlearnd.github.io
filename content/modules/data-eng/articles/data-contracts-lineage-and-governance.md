---
title: Data contracts, lineage, testing and governance
summary: How teams keep data trustworthy as it flows between systems - data contracts between producers and consumers, tests in dbt, lineage graphs, freshness SLAs, ownership, PII handling and access control.
level: intermediate
minutes: 15
---
A dashboard shows revenue down 40% overnight. The CEO panics. Two hours later someone finds that an upstream team renamed a column from `amount` to `amount_inr`, the pipeline silently filled the old column with nulls, and every downstream table followed. Nothing crashed; the data was simply wrong. Most data engineering pain looks like this, and the fixes are not clever algorithms but agreements, tests, visibility and ownership. This lesson covers the four tools teams use: **contracts**, **tests**, **lineage** and **governance**. Interviewers for data engineer roles increasingly ask "how do you make sure the data is right?", and these are the words they expect.

## Why data breaks

Data moves from producers (the app database, an events stream, a third-party API) to consumers (the warehouse, dashboards, ML features). It breaks at the boundaries:

- **Schema changes:** a column is renamed, dropped or changes type.
- **Semantic changes:** the column keeps its name but its meaning changes, for example `amount` switches from rupees to paise.
- **Volume and freshness problems:** a job fails or runs late, so today's partition is empty or half full.
- **Bad values:** nulls where there should be none, duplicates, impossible values (negative ages, future order dates).
- **Upstream bugs:** the app writes wrong data, and every copy downstream is wrong too.

The producer usually has no idea who depends on their table. That is the real problem the rest of this lesson solves.

## Data contracts

A **data contract** is an agreement between the team that produces a dataset and the teams that use it. It is written down, versioned and checked automatically. It usually states:

- The **schema**: field names, types, which fields are required.
- The **meaning** of each field, including units and allowed values.
- **Quality rules**: uniqueness, ranges, null limits.
- **Service levels**: how fresh the data will be (for example, available by 6 AM daily) and how often it updates.
- **Ownership**: who to contact, and how changes are announced.
- **Versioning**: breaking changes get a new version and a deprecation period.

A short contract in YAML might look like this:

```yaml
dataset: orders
owner: payments-team
version: 2
freshness: daily by 06:00 IST
fields:
  order_id:   { type: string, required: true, unique: true }
  user_id:    { type: string, required: true }
  amount_inr: { type: decimal(12,2), required: true, min: 0, description: "Order total in rupees, after discounts" }
  status:     { type: string, enum: [placed, paid, shipped, cancelled, refunded] }
  created_at: { type: timestamp, required: true }
```

The contract is checked in CI when the producer changes their code, so a breaking rename fails the producer's build instead of silently breaking ten dashboards a day later. That is the key idea: **move the failure to the team that caused it, at the time they caused it**.

## Testing data

Code has unit tests; data needs tests too. Tools like dbt let you declare tests next to each model:

```yaml
models:
  - name: fct_orders
    columns:
      - name: order_id
        data_tests: [unique, not_null]
      - name: status
        data_tests:
          - accepted_values:
              values: [placed, paid, shipped, cancelled, refunded]
      - name: user_id
        data_tests:
          - relationships: { to: ref('dim_users'), field: user_id }
```

Common test types:

| Test | Catches |
|---|---|
| not null, unique | Missing keys, duplicate rows from bad joins |
| accepted values | New status values nobody handled |
| relationships (referential integrity) | Orders pointing at users that do not exist |
| row count and volume checks | An empty or half-loaded partition |
| freshness | A job that silently stopped running |
| custom SQL checks | Business rules, such as refunds never exceeding the order amount |

Decide what happens on failure. Critical tests **block** the pipeline so bad data never reaches dashboards; softer ones **warn** and alert the owner. A wrong number on a dashboard is often worse than a late number with a banner saying "data delayed".

## Lineage

**Lineage** is the graph of where each dataset comes from and where it goes: which source tables feed a model, which models feed a dashboard, which columns derive from which. With lineage you can answer two everyday questions quickly:

- **Impact analysis:** "If I change this column, what breaks?" Follow the graph downstream.
- **Root cause:** "This dashboard is wrong; where did it start?" Follow the graph upstream.

```flow
title: Lineage for a revenue dashboard
App database -> Raw orders: CDC load
Payments API -> Raw payments: daily pull
Raw orders -> fct_orders: dbt model
Raw payments -> fct_orders: join
fct_orders -> Revenue dashboard: daily
fct_orders -> Churn features: ML
```

Tools such as dbt build lineage from the SQL itself, and open standards like OpenLineage let orchestrators (Airflow, Spark, Flink) report what each job read and wrote, so one graph covers the whole platform.

## Governance: ownership, access and PII

Governance sounds like paperwork, but in practice it means a few concrete things:

- **Ownership:** every important dataset has a named owning team, listed in a **data catalog** with a description, so people know whom to ask.
- **Access control:** people get access to the data their job needs, through roles, not one shared admin login. Sensitive tables have narrower access.
- **PII handling:** personal data (names, phone numbers, emails, addresses, government ids) is identified and tagged. Analysts usually see masked or hashed versions; raw values are limited to the few who need them.
- **Retention and deletion:** data is kept only as long as needed, and when a user asks to be deleted, their data is removed from every copy. India's Digital Personal Data Protection Act and laws like GDPR make this a legal duty, not just good manners.
- **Audit:** logs of who accessed or changed sensitive data.

## Putting it together: a reliable pipeline

1. Producers publish data with a contract, checked in their CI.
2. Ingestion validates incoming data against the contract and quarantines bad records instead of dropping them silently.
3. Transformations run with dbt tests; critical failures stop the run.
4. Freshness and volume monitors alert the owning team on call.
5. Lineage shows impact before changes and root cause after incidents.
6. A catalog documents each dataset's owner, meaning and sensitivity.

## Interview questions

**Q:** An upstream team keeps breaking your pipeline with schema changes. What do you do?

Agree a data contract with them that lists the schema and meaning of the fields you use, check it in their CI so breaking changes fail their build, and set up a versioning and deprecation process for planned changes. Meanwhile, validate input at ingestion and alert on schema drift.

**Q:** What tests would you put on an orders fact table?

Unique and not-null on the order id, not-null on user id and amount, accepted values on status, a relationship test to the users dimension, a non-negative amount check, a freshness check and a row-count check against the source.

**Q:** What is data lineage and why does it matter?

The graph of how datasets are derived from each other. It lets you see what a change will affect before you make it, and trace a wrong number back to its source after an incident.

**Q:** How do you handle PII in a warehouse?

Identify and tag PII columns, restrict raw access by role, give analysts masked or hashed versions, keep data only as long as needed, support deletion requests across all copies, and log access to sensitive tables.

## Further reading

- [Add data tests to your DAG (dbt docs)](https://docs.getdbt.com/docs/build/data-tests) built-in and custom data tests
- [Data contracts guide (datacontract.com)](https://datacontract.com/) the open data contract standard and tooling
- [OpenLineage](https://openlineage.io/docs/) an open standard for collecting lineage from pipelines
