---
title: Python and pandas for analysis
summary: The pandas you need for analyst take-home tasks and live rounds - loading and inspecting data, selecting and filtering, cleaning types and missing values, groupby and aggregation, merges, pivots, dates and time series, window calculations, and how each maps to the SQL you already know.
level: beginner
minutes: 17
---
SQL gets the data out; Python is where many analysts clean it, combine it with other sources, compute metrics and draw charts. Analyst and data scientist take-home assignments are usually "here is a CSV, answer these questions in a notebook", and live rounds often ask you to do in pandas what you would do in SQL. This lesson covers the pandas operations that come up again and again, with the SQL equivalent for each so you can move between them.

## Loading and inspecting

```python
import pandas as pd

orders = pd.read_csv("orders.csv", parse_dates=["created_at"])
users = pd.read_parquet("users.parquet")

orders.shape            # (rows, columns)
orders.head()           # first 5 rows
orders.info()           # column types and non-null counts
orders.describe()       # count, mean, std, min, quartiles, max for numbers
orders["status"].value_counts(dropna=False)   # frequency of each value
```

Always start here. `info()` tells you if a "number" column was read as text (dtype `object`) and how many nulls there are. `value_counts(dropna=False)` reveals typos like `"Delivered"` and `"delivered "`.

## Selecting and filtering

| Task | pandas | SQL |
|---|---|---|
| Pick columns | `df[["id", "amount"]]` | `SELECT id, amount` |
| Filter rows | `df[df["amount"] > 500]` | `WHERE amount > 500` |
| Several conditions | `df[(df.city == "Pune") & (df.amount > 500)]` | `WHERE city = 'Pune' AND amount > 500` |
| In a list | `df[df.status.isin(["paid", "shipped"])]` | `WHERE status IN (...)` |
| Sort | `df.sort_values("amount", ascending=False)` | `ORDER BY amount DESC` |
| Top n | `df.nlargest(10, "amount")` | `ORDER BY ... LIMIT 10` |
| Distinct | `df["city"].unique()` / `drop_duplicates()` | `SELECT DISTINCT` |

Use `&` and `|` with parentheses, not `and`/`or`. For readable filters, `df.query("amount > 500 and city == 'Pune'")` also works.

Use `.loc[rows, columns]` to select by labels and `.iloc` by position. When you assign to a filtered frame, use `.loc` to avoid the `SettingWithCopyWarning`:

```python
orders.loc[orders["amount"] < 0, "amount"] = 0
```

## Cleaning

```python
orders["status"] = orders["status"].str.strip().str.lower()
orders["amount"] = pd.to_numeric(orders["amount"], errors="coerce")   # bad text -> NaN
orders["city"] = orders["city"].fillna("unknown")
orders = orders.dropna(subset=["user_id"])           # rows we can't use
orders = orders.drop_duplicates(subset=["order_id"], keep="last")
orders["is_big"] = orders["amount"] >= 1000
```

Missing values in pandas are `NaN` (or `NaT` for dates, `pd.NA` for nullable types). Most aggregations skip them, just like SQL ignores NULLs in `AVG`. Decide on purpose whether to drop, fill or keep them, and say why in your write-up.

## groupby and aggregation

This is the heart of analysis and matches `GROUP BY`.

```python
by_city = (
    orders.groupby("city")
          .agg(orders=("order_id", "count"),
               revenue=("amount", "sum"),
               avg_order=("amount", "mean"),
               users=("user_id", "nunique"))
          .sort_values("revenue", ascending=False)
          .reset_index()
)
```

Named aggregation (`new_name=(column, function)`) keeps outputs readable. To filter groups afterwards (SQL `HAVING`), filter the result: `by_city[by_city.orders >= 100]`.

`transform` returns a value per original row, which is how you add group totals back onto rows, like a window function:

```python
orders["city_revenue"] = orders.groupby("city")["amount"].transform("sum")
orders["share_of_city"] = orders["amount"] / orders["city_revenue"]
```

## Merging (joins)

```python
df = orders.merge(users, on="user_id", how="left", validate="many_to_one")
```

- `how` is `"inner"`, `"left"`, `"right"` or `"outer"`, exactly like SQL joins.
- `validate="many_to_one"` raises an error if `users` has duplicate user_ids, catching the classic bug where a join silently multiplies rows and inflates revenue.
- Check row counts before and after every merge. Use `indicator=True` to see which rows matched.

To stack frames with the same columns (SQL `UNION ALL`), use `pd.concat([jan, feb])`.

## Pivots and reshaping

```python
monthly = orders.pivot_table(index=orders.created_at.dt.to_period("M"),
                             columns="city", values="amount",
                             aggfunc="sum", fill_value=0)
long = monthly.reset_index().melt(id_vars="created_at", var_name="city", value_name="revenue")
```

`pivot_table` turns rows into columns (a cross-tab); `melt` does the reverse into "long" format, which most plotting libraries prefer. `pd.crosstab(df.plan, df.churned, normalize="index")` gives churn rate per plan in one line.

## Dates and time series

```python
orders["day"] = orders["created_at"].dt.date
orders["week"] = orders["created_at"].dt.to_period("W").dt.start_time
orders["hour"] = orders["created_at"].dt.hour

daily = orders.set_index("created_at").resample("D")["amount"].sum()
daily_7d = daily.rolling(7).mean()             # 7-day moving average
growth = daily.pct_change()                     # day-over-day change
```

`resample` groups by calendar periods (days, weeks, months) and fills empty periods, which `groupby` on a date column does not. Watch time zones: convert with `.dt.tz_convert("Asia/Kolkata")` before grouping by local day.

## Window-style calculations

| SQL | pandas |
|---|---|
| `ROW_NUMBER() OVER (PARTITION BY user ORDER BY created_at)` | `df.sort_values("created_at").groupby("user_id").cumcount() + 1` |
| `LAG(amount)` | `df.groupby("user_id")["amount"].shift(1)` |
| `SUM(amount) OVER (... ROWS UNBOUNDED PRECEDING)` | `df.groupby("user_id")["amount"].cumsum()` |
| `RANK()` | `df.groupby("city")["amount"].rank(method="min", ascending=False)` |

A typical task, days between a user's orders:

```python
orders = orders.sort_values(["user_id", "created_at"])
orders["gap_days"] = orders.groupby("user_id")["created_at"].diff().dt.days
```

## A mini analysis: weekly retention cohorts

```python
first = orders.groupby("user_id")["created_at"].min().dt.to_period("W").rename("cohort")
o = orders.join(first, on="user_id")
o["week"] = o["created_at"].dt.to_period("W")
o["age"] = (o["week"] - o["cohort"]).apply(lambda d: d.n)
cohorts = o.pivot_table(index="cohort", columns="age", values="user_id", aggfunc="nunique")
retention = cohorts.div(cohorts[0], axis=0).round(3)
```

Each row is a signup week, each column weeks since first order, each cell the share of that cohort still ordering. This exact table comes up in take-homes.

## Performance and habits

- Prefer vectorised operations (`df.a * df.b`) over loops and `apply` with Python functions.
- Use `category` dtype for repeated strings to save memory; read only needed columns with `usecols`.
- For data that does not fit in memory, push work into SQL, or use Polars or DuckDB.
- Keep a clean notebook: load, clean, analyse, conclude. State assumptions and end with the answer in plain words.

## Interview questions

**Q:** How do you do SQL's GROUP BY with HAVING in pandas?

`groupby(...).agg(...)`, then filter the resulting frame, for example `res[res["orders"] >= 100]`.

**Q:** A merge made total revenue jump. What happened and how do you prevent it?

The right table had duplicate keys, so rows multiplied. Check uniqueness first or use `validate="many_to_one"`, and compare row counts.

**Q:** What is the difference between agg and transform?

`agg` returns one row per group; `transform` returns a value for every original row, aligned to it, like a window function.

**Q:** How would you compute a 7-day moving average of daily revenue?

Set the timestamp as index, `resample("D").sum()`, then `.rolling(7).mean()`.

**Q:** How do you find each user's previous order amount?

Sort by user and time, then `groupby("user_id")["amount"].shift(1)`.

## Further reading

- [10 minutes to pandas](https://pandas.pydata.org/docs/user_guide/10min.html) the official quick tour of the core operations
- [OpenIntro Statistics (free textbook)](https://www.openintro.org/book/os/) the statistics behind the numbers you compute
