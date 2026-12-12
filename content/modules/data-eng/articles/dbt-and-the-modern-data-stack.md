---
title: dbt and the modern data stack
summary: How most analytics engineering and data engineering teams build warehouses today - ingestion tools, cloud warehouses, dbt models with ref and sources, staging, intermediate and mart layers, materialisations including incremental models, tests and documentation, and how it all runs in CI and production.
level: intermediate
minutes: 17
---
A few years ago, transforming data meant custom Spark jobs or stored procedures nobody wanted to touch. Today a common setup is: a managed tool copies data from apps into a cloud warehouse, and **dbt** turns those raw tables into clean, tested models using plain SQL with software engineering practices on top. Data engineer, analytics engineer and many data analyst job posts list dbt by name, and interviews ask how you would structure a project, when to use incremental models, and how you keep models correct. This lesson walks through the stack and dbt in practice.

## The modern data stack in one picture

```flow
title: The modern data stack
Sources -> Ingestion: app databases, SaaS APIs, events
Ingestion -> Warehouse: raw tables loaded as-is (EL)
Warehouse -> dbt: SQL models transform in place (T)
dbt -> Marts: clean, tested tables
Marts -> BI and ML: dashboards, reverse ETL, features
```

- **Sources:** production Postgres or MySQL, SaaS tools like a CRM or payments provider, event streams from the app.
- **Ingestion:** managed connectors (Fivetran, Airbyte) or custom jobs, often with change data capture.
- **Warehouse or lakehouse:** Snowflake, BigQuery, Redshift, Databricks. Storage and compute scale separately and SQL is fast on large data.
- **Transformation:** dbt, running SQL inside the warehouse. This is the **ELT** pattern: load raw first, transform later.
- **Orchestration:** Airflow, Dagster, or dbt's own scheduler to run things in order.
- **Consumption:** BI dashboards, notebooks, ML features, and **reverse ETL** that pushes modelled data back into tools like the CRM.

## What dbt actually is

dbt is a framework where every **model** is a `SELECT` statement saved as a `.sql` file. dbt:

- works out the order to build models from their dependencies,
- wraps each `SELECT` in the right `CREATE TABLE` or `CREATE VIEW`,
- runs tests on the results,
- generates documentation and a lineage graph.

You write logic; dbt handles boilerplate and ordering.

## Sources and ref

```yaml
# models/staging/sources.yml
sources:
  - name: shop
    schema: raw_shop
    tables:
      - name: orders
        loaded_at_field: _loaded_at
        freshness:
          warn_after: { count: 6, period: hour }
          error_after: { count: 24, period: hour }
      - name: customers
```

```sql
-- models/staging/stg_orders.sql
select
    id                       as order_id,
    customer_id,
    lower(trim(status))      as status,
    amount_paise / 100.0     as amount_inr,
    created_at
from {{ source('shop', 'orders') }}
where id is not null
```

```sql
-- models/marts/fct_orders.sql
select
    o.order_id,
    o.customer_id,
    c.city,
    o.amount_inr,
    o.created_at::date as order_date
from {{ ref('stg_orders') }} o
left join {{ ref('dim_customers') }} c using (customer_id)
where o.status <> 'cancelled'
```

`{{ source(...) }}` points at raw tables; `{{ ref(...) }}` points at another model. Because dbt knows every `ref`, it builds a **DAG** and runs `stg_orders` before `fct_orders` automatically. Never hard-code schema names; `ref` also lets the same code build into a developer's own schema or production.

## Layering a project

A widely used structure:

| Layer | Purpose | Typical naming |
|---|---|---|
| Staging | One model per source table: rename, cast types, clean values. No joins. | `stg_shop__orders` |
| Intermediate | Reusable joins and business logic steps | `int_orders_with_payments` |
| Marts | Final facts and dimensions for a business area | `fct_orders`, `dim_customers` |

Rules of thumb: only staging models read from `source()`, marts read from staging or intermediate models, and each piece of business logic (for example "what counts as an active customer") lives in exactly one place.

## Materialisations

How dbt builds each model:

- **view:** cheap to build, always fresh, but runs the query every time someone reads it. Good for staging.
- **table:** rebuilt fully on each run. Simple and fast to read; slow to build when huge.
- **incremental:** only processes new or changed rows on each run. Essential for large event tables.
- **ephemeral:** inlined as a CTE into the models that use it; no object created.

An incremental model:

```sql
{{ config(materialized='incremental', unique_key='event_id') }}

select event_id, user_id, event_name, event_time
from {{ source('app', 'events') }}
{% if is_incremental() %}
  where event_time > (select max(event_time) - interval '3 hours' from {{ this }})
{% endif %}
```

On the first run it builds everything. Later runs only select recent events. The **3-hour lookback** catches late-arriving rows, and `unique_key` makes dbt **merge** instead of append, so reprocessed rows do not create duplicates. Interviewers often ask exactly this: how do you handle late data and keep incremental models idempotent? Run a full refresh (`dbt run --full-refresh`) when the logic changes.

## Tests and documentation

```yaml
# models/marts/schema.yml
models:
  - name: fct_orders
    description: One row per non-cancelled order.
    columns:
      - name: order_id
        data_tests: [unique, not_null]
      - name: customer_id
        data_tests:
          - relationships:
              arguments:
                to: ref('dim_customers')
                field: customer_id
      - name: amount_inr
        description: Order value in rupees.
```

dbt ships four generic tests: `unique`, `not_null`, `accepted_values` and `relationships`. You can also write **singular tests**: any SQL file that returns failing rows (for example, orders with negative amounts). Packages add more, such as checks on row counts or value ranges. `dbt docs generate` builds a site with descriptions and the lineage graph.

## Snapshots for history

**Snapshots** record how rows change over time, implementing slowly changing dimension type 2. dbt compares the source with the previous snapshot and adds `dbt_valid_from` and `dbt_valid_to` columns, so you can ask "what was this customer's plan on 1 March?".

## Jinja and macros

dbt templates SQL with **Jinja**, so you can write loops, conditions and reusable **macros**:

```sql
{% macro paise_to_inr(col) %} ({{ col }} / 100.0) {% endmacro %}
```

Use macros for genuinely repeated patterns. Too much Jinja makes models hard to read.

## Running it in practice

- **Development:** each engineer builds into their own schema (`dbt build --select stg_orders+` builds a model and everything downstream).
- **CI:** on every pull request, build and test only the changed models and their children (dbt's state comparison, often called "slim CI").
- **Production:** an orchestrator runs `dbt source freshness`, then `dbt build` on a schedule or after ingestion completes, and alerts on failures.
- **Version control:** the whole project lives in Git with code review, just like application code.

## Interview questions

**Q:** What is the difference between ETL and ELT, and where does dbt fit?

ETL transforms data before loading; ELT loads raw data into the warehouse first and transforms it there. dbt is the T in ELT, running SQL inside the warehouse.

**Q:** Why use ref() instead of writing the table name?

dbt uses `ref` to build the dependency graph and run models in order, and it resolves to the right schema for development or production.

**Q:** When would you use an incremental model, and how do you handle late-arriving data?

For large, append-heavy tables. Filter on a timestamp with a lookback window and set a `unique_key` so reprocessed rows merge instead of duplicating.

**Q:** How would you structure a dbt project?

Staging models per source table for cleaning, intermediate models for reusable logic, and marts with facts and dimensions, with tests on keys and relationships.

**Q:** How do you keep history of a changing dimension in dbt?

Use a snapshot, which implements SCD type 2 with valid-from and valid-to columns.

## Further reading

- [What is dbt? (dbt Developer Hub)](https://docs.getdbt.com/docs/introduction) the official overview of models, the DAG and the workflow
- [Add data tests to your DAG (dbt Developer Hub)](https://docs.getdbt.com/docs/build/data-tests) generic and singular tests with examples
