---
title: CTEs, recursive queries, pivots and advanced SQL
summary: The SQL that separates good candidates from great ones - common table expressions for readable multi-step queries, recursive CTEs for hierarchies and date series, CASE-based pivots and FILTER, CROSS JOIN LATERAL for top-n per group, set operations, and conditional aggregation - with interview problems solved step by step.
level: intermediate
minutes: 16
---
Joins, grouping and window functions handle most questions. The rest need a few more tools: breaking a long query into named steps, walking a hierarchy of unknown depth, turning rows into columns, and picking the top few rows per group efficiently. These appear in data analyst, data engineer and backend SQL rounds, often as the final, hardest question. All examples use PostgreSQL syntax, and most work in MySQL 8, SQL Server and Snowflake with small changes.

## Common table expressions (CTEs)

A CTE names a subquery with `WITH`, so a complex query reads top to bottom as steps.

```sql
with monthly as (
    select customer_id,
           date_trunc('month', created_at) as month,
           sum(amount) as spend
    from orders
    group by 1, 2
),
ranked as (
    select *,
           rank() over (partition by month order by spend desc) as rnk
    from monthly
)
select month, customer_id, spend
from ranked
where rnk <= 3
order by month, rnk;
```

Benefits: each step can be checked on its own, names explain intent, and a CTE can be referenced several times. In PostgreSQL 12 and later, simple CTEs are inlined by the planner like subqueries, so they are not automatically slower. Use `MATERIALIZED` or `NOT MATERIALIZED` to control that when needed.

Interview habit: write the query as CTEs out loud, one step at a time. It shows structured thinking and makes mistakes easy to spot.

## Recursive CTEs: hierarchies

A recursive CTE has an **anchor** (the starting rows) and a **recursive part** that joins back to the CTE itself, repeated until no new rows appear.

**Problem:** list everyone under manager 1, with their level.

```sql
with recursive reports as (
    select id, name, manager_id, 1 as level
    from employees
    where manager_id = 1                      -- anchor: direct reports
  union all
    select e.id, e.name, e.manager_id, r.level + 1
    from employees e
    join reports r on e.manager_id = r.id     -- recursive step
)
select * from reports order by level, name;
```

The same shape walks category trees, folder structures, bill of materials and comment threads. Guard against cycles in bad data with a depth limit (`where r.level < 20`) or PostgreSQL's `CYCLE` clause.

## Recursive CTEs: generating series

**Problem:** daily signups for every day in January, including days with zero.

```sql
with recursive days as (
    select date '2026-01-01' as d
  union all
    select d + 1 from days where d < date '2026-01-31'
)
select days.d, count(u.id) as signups
from days
left join users u on u.created_at::date = days.d
group by days.d
order by days.d;
```

PostgreSQL also has `generate_series(date '2026-01-01', date '2026-01-31', interval '1 day')`, but the recursive version works in more databases. The key idea interviewers look for is the **left join from a complete calendar**, so missing days show as 0 instead of disappearing.

## Pivots with conditional aggregation

Turning rows into columns works in every database with `CASE` inside an aggregate:

```sql
select product_id,
       sum(case when extract(quarter from sold_at) = 1 then amount else 0 end) as q1,
       sum(case when extract(quarter from sold_at) = 2 then amount else 0 end) as q2,
       sum(case when extract(quarter from sold_at) = 3 then amount else 0 end) as q3,
       sum(case when extract(quarter from sold_at) = 4 then amount else 0 end) as q4
from sales
where sold_at >= date '2026-01-01' and sold_at < date '2027-01-01'
group by product_id;
```

PostgreSQL's `FILTER` clause is cleaner:

```sql
select count(*)                                      as total_orders,
       count(*) filter (where status = 'cancelled')  as cancelled,
       round(100.0 * count(*) filter (where status = 'cancelled') / count(*), 2) as cancel_pct
from orders;
```

Conditional aggregation solves a whole class of questions: "percentage of users who did X", "orders per status in one row", "users active in both January and February" (`having count(*) filter (where month = 1) > 0 and count(*) filter (where month = 2) > 0`).

To **unpivot** (columns to rows), use `union all` of each column, or `cross join lateral (values ...)` in PostgreSQL.

## LATERAL: top n per group

`LATERAL` lets a subquery refer to columns from tables earlier in the `FROM` clause, like a for-each loop.

**Problem:** the three most recent orders for each customer.

```sql
select c.id, c.name, o.id as order_id, o.created_at
from customers c
cross join lateral (
    select id, created_at
    from orders
    where orders.customer_id = c.id
    order by created_at desc
    limit 3
) o;
```

With an index on `orders (customer_id, created_at desc)`, this can be much faster than ranking every order with a window function, because each customer's lookup stops after three rows. The window version (`row_number() ... where rn <= 3`) is fine for most interviews; mention LATERAL as the optimisation.

## Set operations

- `union` combines results and removes duplicates; `union all` keeps them and is faster. Use `union all` unless you need de-duplication.
- `intersect` returns rows in both results; `except` (`minus` in Oracle) returns rows in the first but not the second.

**Problem:** customers who ordered in 2025 but not in 2026.

```sql
select customer_id from orders where extract(year from created_at) = 2025
except
select customer_id from orders where extract(year from created_at) = 2026;
```

## Worked problem: month-over-month growth

```sql
with m as (
    select date_trunc('month', created_at) as month, sum(amount) as revenue
    from orders
    group by 1
)
select month,
       revenue,
       lag(revenue) over (order by month) as prev,
       round(100.0 * (revenue - lag(revenue) over (order by month))
             / nullif(lag(revenue) over (order by month), 0), 1) as growth_pct
from m
order by month;
```

Note `nullif(..., 0)` to avoid division by zero, and `100.0` to force decimal division instead of integer division, two classic bugs.

## Worked problem: median per group

```sql
select department_id,
       percentile_cont(0.5) within group (order by salary) as median_salary
from employees
group by department_id;
```

`percentile_cont` interpolates; `percentile_disc` returns an actual value from the data. MySQL lacks these, so there you would rank rows with window functions and pick the middle ones.

## Interview questions

**Q:** What is a CTE and why use one?

A named subquery defined with `WITH`. It makes multi-step queries readable, testable step by step, and reusable within the query.

**Q:** How do you find all employees under a manager at any depth?

A recursive CTE: the anchor selects direct reports, and the recursive part joins employees to the CTE on `manager_id`, with a depth limit to guard against cycles.

**Q:** How do you show days with zero orders in a daily report?

Generate a complete date series (recursive CTE or `generate_series`) and left join orders to it, counting order ids.

**Q:** How do you pivot rows into columns without a PIVOT keyword?

Conditional aggregation: `sum(case when ... then value else 0 end)` per output column, or `FILTER` in PostgreSQL.

**Q:** UNION or UNION ALL?

`union all` unless you need duplicates removed, since `union` adds a sort or hash step to de-duplicate.

## Further reading

- [WITH Queries (PostgreSQL documentation)](https://www.postgresql.org/docs/current/queries-with.html) CTEs, recursion, search order and cycle detection
- [Use The Index, Luke](https://use-the-index-luke.com/) why queries like top n per group are fast or slow
