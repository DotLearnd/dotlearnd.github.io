---
title: Design a real-time leaderboard
summary: A walkthrough of a game or contest leaderboard - why SQL ranking queries struggle, Redis sorted sets, rank around me, ties, daily and weekly boards, sharding millions of players, and recovering from failure.
level: intermediate
minutes: 12
---
Games, coding contests and learning apps (Korkai included) show leaderboards: the top 10 players, and "you are ranked 48,213th". Scores change constantly and everyone wants their rank right now. A simple database query works for a thousand users and falls over for ten million. After this lesson you will be able to design a leaderboard that answers top-k and rank queries in milliseconds, handles ties and time windows, and scales.

## Step 1: Requirements

- Players earn points; their score updates immediately.
- Show the **top 10** (or top 100).
- Show **my rank** and the players just above and below me.
- Leaderboards for **all time**, **this week** and **today**, perhaps per country or per friend group.
- Scale: 25 million monthly players, 5 million daily, peak 20,000 score updates per second, and far more reads.
- Updates should show up within a second or two.

## Step 2: Why not just SQL?

```sql
SELECT user_id, score FROM scores ORDER BY score DESC LIMIT 10;

SELECT COUNT(*) + 1 AS rank FROM scores WHERE score > (SELECT score FROM scores WHERE user_id = 42);
```

The top-10 query is fine with an index on `score`. The rank query is the problem: it counts every row with a higher score. For a player in the middle of 25 million, that touches about 12 million index entries on every call. With thousands of rank requests per second, the database melts. Caching ranks does not help much because scores change all the time.

We need a structure where both "top k" and "rank of X" are fast: O(log n).

## Step 3: Redis sorted sets

A Redis **sorted set** stores members with a numeric score, ordered by score. Internally it uses a **skip list** plus a hash map, so:

| Operation | Command | Cost |
|---|---|---|
| Add points | `ZINCRBY board 50 user:42` | O(log n) |
| Top 10 | `ZREVRANGE board 0 9 WITHSCORES` | O(log n + 10) |
| My rank (0-based) | `ZREVRANK board user:42` | O(log n) |
| My score | `ZSCORE board user:42` | O(1) |
| Players around me | `ZREVRANGE board rank-5 rank+5` | O(log n + 11) |

25 million members at roughly 100 bytes each is about 2.5 GB, which fits in memory on one Redis node. A single node handles tens of thousands of these operations per second.

```flow
title: Leaderboard architecture
Game server -> Score service: user 42 earned 50 points
Score service -> Scores DB: append score event (durable)
Score service -> Redis sorted set: ZINCRBY board 50 user:42
Client -> Leaderboard API: top 10 and my rank
Leaderboard API -> Redis sorted set: ZREVRANGE, ZREVRANK
Leaderboard API -> Profile cache: names and avatars
note: Redis serves ranks; the database is the durable record.
```

The sorted set stores only IDs and scores. Fetch display names and avatars for the 10 to 20 IDs on screen from a profile cache.

## Step 4: Validating scores

Never let clients send "my score is 999,999". The **game server** or contest judge computes points and calls the score service. The score service checks the event (is this match real, is the amount plausible?) and applies it idempotently using the event ID, so a retried event does not add points twice.

## Step 5: Ties

Two players with 1,200 points: who ranks higher? Common rules:

- **Whoever reached it first ranks higher.** Encode this into the score: `combined = points × 10^10 + (MAX_TIME − timestamp)`. Equal points then order by earlier time. Redis scores are doubles, which represent integers exactly up to about 9 × 10^15, so keep the combined number inside that range or use a smaller time unit.
- **Shared rank** (both are 5th, next is 7th): compute with `ZCOUNT board (score +inf` to count strictly higher scores, then add 1.

State the rule out loud in an interview; interviewers like it when you notice ties.

## Step 6: Time windows

Keep one sorted set per window:

- `board:all`
- `board:week:2026-W50`
- `board:day:2026-12-13`

Each score event increments all relevant sets in one pipeline. Daily and weekly sets get an expiry a little after their period ends, so old ones clean themselves up. To show "last week's winners" after the week ends, copy the top 100 into the database as a permanent record before the set expires.

Per-country boards are just more sets: `board:week:2026-W50:IN`. Friend leaderboards are different: a player has, say, 200 friends, so fetch the friends' scores with `ZMSCORE` and sort those 200 in the API. No separate set needed.

## Step 7: Scaling beyond one node

Most leaderboards fit on one Redis node with replicas for reads and failover. If you truly need more:

### Shard by score range

Put scores 0 to 999 on shard 1, 1,000 to 9,999 on shard 2, and so on. Top 10 comes from the highest shard. A player's rank = their rank within their shard + the total size of all higher shards. Shard sizes are cached counts. The catch: score distributions shift, so ranges need rebalancing.

### Shard by user, merge for top k

Hash users across shards. For the top 10, ask every shard for its top 10 and merge, which is cheap. Exact rank is harder: ask each shard how many players have a higher score (`ZCOUNT`) and add the counts. That is a scatter-gather on every rank query, acceptable with a handful of shards.

### Approximate rank for the long tail

Nobody minds if rank 4,213,877 is really 4,213,905. For players outside the top few thousand, compute rank from a **histogram** of score buckets, refreshed every minute, and show "top 17%". Exact ranks for the top, approximate for everyone else, is a practical and well-received answer.

## Step 8: Durability and recovery

Redis is in memory. Protect the data:

- The **scores database** (or an event log in Kafka) is the source of truth. Every score event is stored durably before or alongside the Redis update.
- Redis replicas take over if the primary dies; Redis persistence (AOF or snapshots) shortens recovery.
- If Redis loses data, **rebuild** the sorted sets from the database by replaying totals. For 25 million users this takes minutes; serve a "leaderboard refreshing" message meanwhile.
- Run a periodic job that compares Redis totals with the database for a sample of users to catch drift.

## Step 9: Reads at scale

Everyone looks at the top 10, and it changes only occasionally. Cache the rendered top 10 for a second or two in the API servers or the CDN. "My rank" is per user and goes to Redis, which handles it easily. If the client polls, use an interval of several seconds, or push rank changes over a WebSocket only for players who are watching.

## Interview questions

**Q:** Why not compute ranks with SQL?

The rank query counts all players with higher scores, which for a mid-table player scans millions of index entries per request. With constant updates and many readers, that does not scale. A sorted set gives rank in O(log n).

**Q:** How do Redis sorted sets give fast rank queries?

They keep members ordered by score in a skip list with span counts, so the position of any member can be found in O(log n), and a hash map gives O(1) score lookup by member.

**Q:** How do you handle ties?

Decide the rule first. To favour whoever reached the score earlier, combine points and an inverted timestamp into one score. For shared ranks, count members with strictly higher scores and add one.

**Q:** How do you support daily and weekly leaderboards?

One sorted set per window, all updated from each score event, with expiries just after each window ends. Before expiry, store the final top results in the database for history.

**Q:** What if Redis loses its data?

The database or event log is the source of truth, so we rebuild the sorted sets from stored totals. Replicas and Redis persistence make this rare, and a periodic check compares Redis with the database.

**Q:** How would you scale to hundreds of millions of players?

Shard by user and merge per-shard top 10s for the global top, summing per-shard counts for exact rank, or shard by score range. For players far down the list, show an approximate rank or percentile from a score histogram.

## Further reading

- [Redis sorted sets](https://redis.io/docs/latest/develop/data-types/sorted-sets/)
- [Skip list (Wikipedia)](https://en.wikipedia.org/wiki/Skip_list)
- [The System Design Primer (GitHub)](https://github.com/donnemartin/system-design-primer)
