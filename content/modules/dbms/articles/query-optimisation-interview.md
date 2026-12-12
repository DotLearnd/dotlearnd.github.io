---
title: Query optimisation for interviews and real systems
summary: How to make a slow query fast - reading EXPLAIN ANALYZE, sargable predicates, why functions on columns kill indexes, keyset versus OFFSET pagination, the N+1 query problem, join algorithms, statistics and VACUUM, partitioning and when to denormalise - with before and after examples.
level: advanced
minutes: 17
---
"This query takes 8 seconds. How would you speed it up?" is a favourite question for backend and data engineers because it tests understanding, not memorisation. The indexes lesson covered how B-trees work. This lesson is about the method: measure, read the plan, find the expensive step, fix the query or the schema, and measure again. Examples use PostgreSQL; the ideas apply to MySQL, SQL Server and others.

## Step 1: measure with EXPLAIN ANALYZE

`EXPLAIN` shows the planner's chosen plan and cost estimates. `EXPLAIN ANALYZE` runs the query and shows real times and row counts. Add `BUFFERS` to see how much data was read.

```sql
explain (analyze, buffers)
select * from orders
where customer_id = 42 and created_at >= now() - interval '30 days';
```

```text
Seq Scan on orders  (cost=0.00..185432.10 rows=12 width=96)
                    (actual time=0.031..812.554 rows=9 loops=1)
  Filter: ((customer_id = 42) AND (created_at >= ...))
  Rows Removed by Filter: 4999991
  Buffers: shared read=60432
Execution Time: 812.6 ms
```

What to read:

- **Node types:** `Seq Scan` reads the whole table; `Index Scan` or `Index Only Scan` uses an index; `Bitmap Heap Scan` combines index results.
- **Rows removed by filter:** 5 million rows read to return 9. That is the problem.
- **Estimated versus actual rows:** a big mismatch (estimated 10, actual 500,000) means bad statistics and probably a bad plan.
- **The most expensive node:** look at actual time; fix that first.

The fix here is a composite index matching the filter:

```sql
create index concurrently idx_orders_customer_created
    on orders (customer_id, created_at);
```

After it, the plan becomes an `Index Scan` reading a handful of pages, in well under a millisecond. `concurrently` builds the index without blocking writes on a live table.

## Write sargable predicates

A predicate is **sargable** (search-argument-able) when the database can use an index for it. Wrapping the indexed column in a function or calculation usually is not.

| Slow (not sargable) | Fast (sargable) |
|---|---|
| `where date(created_at) = '2026-12-01'` | `where created_at >= '2026-12-01' and created_at < '2026-12-02'` |
| `where lower(email) = 'a@x.com'` | store emails lowercased, or create an index on `lower(email)` |
| `where amount * 1.18 > 1000` | `where amount > 1000 / 1.18` |
| `where name like '%sharma'` | full-text or trigram index, or reverse the design |
| `where cast(user_id as text) = '42'` | compare with the right type: `where user_id = 42` |

Implicit type conversions (comparing a text column with a number) are a hidden version of the same problem.

## Select only what you need

- `select *` drags every column, defeating **index-only scans** and sending more data over the network. Name columns.
- Filter early. Push conditions into the query rather than filtering in application code.
- Use `exists` instead of `count(*) > 0` when you only need to know whether a row exists; it can stop at the first match.

## Pagination: OFFSET versus keyset

```sql
-- page 5000 with OFFSET: the database still reads and discards 100,000 rows
select id, title from posts order by created_at desc, id desc
limit 20 offset 100000;
```

**Keyset (seek) pagination** remembers where the last page ended:

```sql
select id, title, created_at from posts
where (created_at, id) < ('2026-11-30 10:15:00', 98231)   -- values from the last row of the previous page
order by created_at desc, id desc
limit 20;
```

With an index on `(created_at, id)`, every page costs the same, no matter how deep. It also avoids skipped or repeated rows when new posts arrive. Trade-off: you cannot jump straight to page 5000, which most infinite-scroll feeds do not need.

## The N+1 query problem

An ORM loop that loads 100 orders and then, for each, runs a query for its customer sends 101 queries.

```text
SELECT * FROM orders WHERE status = 'pending' LIMIT 100;   -- 1 query
SELECT * FROM customers WHERE id = 17;                      -- repeated 100 times
SELECT * FROM customers WHERE id = 23;
...
```

Each query is fast, but round trips add up to seconds. Fixes: a join, or one batched query (`where id in (...)`), which ORMs call eager loading (`select_related`/`prefetch_related` in Django, `include` in Prisma, `JOIN FETCH` in JPA). Spot it in logs by many near-identical queries per request.

## Joins and the planner

The planner chooses among three join algorithms:

- **Nested loop:** for each row on one side, look up matches on the other. Great when one side is small and the other has an index on the join key.
- **Hash join:** build a hash table from the smaller side, probe it with the larger. Good for large unsorted inputs with equality joins.
- **Merge join:** both sides sorted on the key, walked together. Good when inputs are already ordered (for example via indexes).

You rarely force a choice. Instead, make sure join keys are indexed where nested loops are expected, statistics are current, and the filtered sides are small.

## Statistics, VACUUM and bloat

The planner relies on **statistics** about each column (row counts, common values, distribution). After big data loads or deletes, run `ANALYZE` (autovacuum usually does it). PostgreSQL's MVCC leaves dead row versions after updates and deletes; **VACUUM** reclaims them. A table that is updated heavily without vacuuming gets **bloated** and slow. Check `pg_stat_user_tables` for dead tuples and last vacuum times.

## Bigger structural fixes

- **Partitioning:** split a huge table by date or tenant so queries scan only relevant partitions and old data can be dropped instantly.
- **Materialised views or summary tables:** precompute expensive aggregates for dashboards, refreshed on a schedule.
- **Denormalisation:** store a derived value (an order's total, a post's comment count) to avoid repeated joins or counts, accepting the work of keeping it in sync.
- **Read replicas and caching:** move read traffic away from the primary, cache hot results in Redis.
- **Connection pooling** (PgBouncer): too many connections themselves slow a database.

## A method to say out loud

1. Reproduce and measure with `EXPLAIN ANALYZE` on realistic data.
2. Find the most expensive node; check estimated versus actual rows.
3. Fix the query (sargable predicates, fewer columns, no N+1, keyset pagination).
4. Add or adjust an index that matches filter and sort order, checking the write cost.
5. Refresh statistics; check for bloat.
6. If still slow, change structure: partitioning, precomputation, caching.
7. Measure again and monitor in production (slow query log, `pg_stat_statements`).

## Interview questions

**Q:** How do you start investigating a slow query?

Run `EXPLAIN ANALYZE` on realistic data, find the most expensive step, and compare estimated with actual row counts.

**Q:** Why is `where date(created_at) = '2026-12-01'` slow even with an index on created_at?

The function on the column prevents using the index; rewrite it as a range on the raw column.

**Q:** Why does OFFSET pagination get slower for deep pages, and what is the alternative?

The database must read and discard all skipped rows; keyset pagination filters from the last seen key using an index, so every page costs the same.

**Q:** What is the N+1 query problem?

Loading a list and then running one extra query per item; fix it with a join or batched eager loading.

**Q:** EXPLAIN shows the planner estimated 10 rows but got 500,000. What does that suggest?

Stale or insufficient statistics leading to a bad plan; run `ANALYZE` and check data distribution.

## Further reading

- [Using EXPLAIN (PostgreSQL documentation)](https://www.postgresql.org/docs/current/using-explain.html) how to read plans, costs and actual times
- [Use The Index, Luke](https://use-the-index-luke.com/) indexing and query tuning for developers across databases
