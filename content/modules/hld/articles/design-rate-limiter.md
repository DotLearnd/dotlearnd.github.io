---
title: Design a rate limiter
summary: A full walkthrough of a distributed rate limiter - requirements, where it sits, the token bucket, sliding window and other algorithms, a Redis-based design with atomic scripts, and the trade-offs interviewers probe.
level: intermediate
minutes: 14
---
A rate limiter caps how many requests a client can make in a time window: 100 requests per minute per API key, 5 login attempts per hour per account, 10 OTP messages per day per phone number. It protects services from overload, stops abuse, and controls cost. It is also a favourite interview question because it is small enough to finish in 45 minutes yet touches algorithms, distributed state and failure handling. This lesson walks through it the way you would in an interview.

## Step 1: Requirements

Ask before designing:

- **What do we limit by?** API key, user ID, IP address, or a combination. Assume API key for an external API, with IP limits for unauthenticated endpoints.
- **What rules?** Different limits per endpoint and plan: free tier 100 per minute, paid 1,000 per minute; `/login` far stricter.
- **Scale?** Say 10 million users, peak 500,000 requests per second across many API servers.
- **Accuracy?** Is a small overshoot acceptable? Usually yes: letting 102 through instead of 100 is fine; blocking good users is worse.
- **Latency?** The check sits on every request, so it must add only a millisecond or two.
- **What happens when limited?** Return HTTP 429 Too Many Requests with headers telling the client when to retry.

Non-functional: highly available (the limiter must not take the API down), low latency, limits apply across all servers, not per server.

## Step 2: Where does it sit?

Three options:

1. **In the client.** Easy to bypass. Never the only defence.
2. **Inside each service.** Works, but every team reimplements it.
3. **In the API gateway or as middleware in front of services.** One place, applied to every request. This is the usual answer.

```flow
title: Rate limiter at the gateway
Client -> API gateway: POST /v1/orders (key abc)
API gateway -> Redis: check and count abc for /orders
Redis -> API gateway: allowed, 37 left
API gateway -> Order service: forward request
note: If not allowed, the gateway returns 429 right away and the service never sees the request.
```

The rules (limits per plan and endpoint) live in a config store and are cached in each gateway node's memory, refreshed every few seconds.

## Step 3: Choose an algorithm

### Fixed window counter

Keep a counter per client per minute: `rl:abc:2026-12-13T10:05`. Increment on each request; reject past 100. Expire the key after the minute.

Simple and cheap, but it has an edge problem. A client can send 100 requests at 10:05:59 and 100 more at 10:06:00: 200 requests in 2 seconds, double the intended rate.

### Sliding window log

Store the timestamp of every request in a sorted set. On each request, remove entries older than 60 seconds, count what is left, and allow if under the limit. Exactly accurate, but memory grows with the limit: a 10,000-per-hour limit stores 10,000 timestamps per client.

### Sliding window counter

Keep fixed-window counts for the current and previous minute, and weight the previous one by how much of it still overlaps the last 60 seconds.

Example: limit 100 per minute. It is 10:06:15, so 25% of the current minute has passed. Previous minute had 80 requests, current has 30. Estimated count = 30 + 80 × 0.75 = 90. Allowed. Two counters per client, very close to exact, and no edge burst. A strong default.

### Token bucket

Each client has a bucket holding up to `capacity` tokens. Tokens refill at a steady `rate`, say 10 per second. Each request takes one token; if the bucket is empty, reject.

- Allows short **bursts** up to the capacity, then holds clients to the average rate. Real traffic is bursty, so this feels fair.
- Only two numbers per client: tokens left and last refill time.
- Used by AWS API Gateway and Stripe, among others.

**Leaky bucket** is related: requests join a queue that drains at a fixed rate. It smooths traffic to a constant output, useful in front of something that cannot handle bursts at all.

| Algorithm | Memory per client | Bursts | Accuracy |
|---|---|---|---|
| Fixed window | 1 counter | Up to 2× at edges | Rough |
| Sliding log | One entry per request | None | Exact |
| Sliding counter | 2 counters | Smoothed | Near-exact |
| Token bucket | 2 numbers | Allowed up to capacity | Exact for its model |

In an interview, pick token bucket or sliding window counter and explain why.

### Token bucket in code

```python
import time

class TokenBucket:
    def __init__(self, capacity, rate):
        self.capacity, self.rate = capacity, rate
        self.tokens, self.last = capacity, time.monotonic()

    def allow(self):
        now = time.monotonic()
        self.tokens = min(self.capacity, self.tokens + (now - self.last) * self.rate)
        self.last = now
        if self.tokens >= 1:
            self.tokens -= 1
            return True
        return False
```

```cpp
#include <algorithm>
#include <chrono>

class TokenBucket {
    double capacity, rate, tokens;
    std::chrono::steady_clock::time_point last;
public:
    TokenBucket(double c, double r) : capacity(c), rate(r), tokens(c), last(std::chrono::steady_clock::now()) {}
    bool allow() {
        auto now = std::chrono::steady_clock::now();
        double secs = std::chrono::duration<double>(now - last).count();
        tokens = std::min(capacity, tokens + secs * rate);
        last = now;
        if (tokens >= 1) { tokens -= 1; return true; }
        return false;
    }
};
```

```java
public class TokenBucket {
    private final double capacity, rate;
    private double tokens;
    private long last = System.nanoTime();

    public TokenBucket(double capacity, double rate) {
        this.capacity = capacity; this.rate = rate; this.tokens = capacity;
    }

    public synchronized boolean allow() {
        long now = System.nanoTime();
        tokens = Math.min(capacity, tokens + (now - last) / 1e9 * rate);
        last = now;
        if (tokens >= 1) { tokens -= 1; return true; }
        return false;
    }
}
```

```javascript
class TokenBucket {
  constructor(capacity, rate) {
    this.capacity = capacity; this.rate = rate;
    this.tokens = capacity; this.last = performance.now();
  }
  allow() {
    const now = performance.now();
    this.tokens = Math.min(this.capacity, this.tokens + ((now - this.last) / 1000) * this.rate);
    this.last = now;
    if (this.tokens >= 1) { this.tokens -= 1; return true; }
    return false;
  }
}
```

## Step 4: Make it distributed

The code above works on one server. With 200 gateway nodes, each node's own bucket would allow 200 times the limit. The count must be shared.

Use **Redis** (or a Redis-compatible store): in-memory, sub-millisecond, and built for counters with expiry.

### The race condition

Two nodes handle requests from the same key at the same moment. Both read "99 used", both decide "allowed", both write 100. The client got 101. Read-then-write from the app is not safe.

Fixes:

- For fixed windows, `INCR` is atomic: each node gets back a distinct value. `INCR key` then `EXPIRE key 60` on the first increment.
- For token bucket or sliding counter, run the whole read-compute-write as a **Lua script** inside Redis. Redis runs each script atomically, so no other command interleaves.

```text
-- token bucket, run atomically in Redis
local tokens = tonumber(redis.call('HGET', KEYS[1], 'tokens') or ARGV[1])
local last   = tonumber(redis.call('HGET', KEYS[1], 'last') or ARGV[3])
local now, cap, rate = tonumber(ARGV[3]), tonumber(ARGV[1]), tonumber(ARGV[2])
tokens = math.min(cap, tokens + (now - last) * rate)
local allowed = tokens >= 1
if allowed then tokens = tokens - 1 end
redis.call('HSET', KEYS[1], 'tokens', tokens, 'last', now)
redis.call('EXPIRE', KEYS[1], 3600)
return allowed and 1 or 0
```

### Scaling Redis

500,000 checks per second is too much for one Redis node to do comfortably. Use **Redis Cluster**, which shards keys across nodes by hash. Each client's key lives on exactly one shard, so its count is consistent without cross-node coordination. Add replicas for failover.

### Latency tricks

- Keep rules cached in gateway memory, so only the counter check needs a network hop.
- For very high-volume keys, a node can take a **batch of tokens locally** (say 10 at a time) and refill from Redis, trading a little accuracy for far fewer round trips.

## Step 5: Responses and headers

Tell clients where they stand so well-behaved ones slow down:

```http
HTTP/1.1 429 Too Many Requests
Retry-After: 12
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 0
X-RateLimit-Reset: 1797150372
```

Clients should back off with jitter rather than retry instantly.

## Step 6: Failure handling

What if Redis is unreachable?

- **Fail open**: allow requests. The API stays up, but is unprotected for a while.
- **Fail closed**: reject requests. Safe against abuse, but a Redis blip becomes a full outage.

Most public APIs fail open for general limits, with a local per-node limiter as a rough backstop. Security-sensitive limits, such as login attempts or OTP sends, may fail closed. Saying "it depends on the endpoint, and here is how I would decide" is the answer interviewers want.

## Step 7: Extras worth mentioning

- **Multiple limits at once**: per second and per day, per key and per IP. A request must pass all.
- **Multi-region**: keeping one global count across regions adds cross-region latency. Usually each region enforces its own share of the limit, accepting some overshoot.
- **Monitoring**: track 429s per client and per rule; a spike may mean abuse or a too-strict rule after a release.
- **Rules changes** without deploys, through the config store.

## Interview questions

**Q:** Which algorithm would you use and why?

Token bucket: it allows short bursts up to the bucket size while holding clients to the average rate, and needs only two numbers per client. If I wanted smooth limits without bursts, the sliding window counter gives near-exact results with two counters.

**Q:** What is the problem with a fixed window counter?

Bursts at window edges. A client can use the full limit at the end of one window and again at the start of the next, sending double the limit in a short span.

**Q:** How do you avoid race conditions with a shared Redis counter?

Avoid read-then-write from the app. Use atomic commands like INCR for simple counters, or a Lua script that reads, computes and writes in one atomic step inside Redis.

**Q:** What happens if Redis goes down?

I would choose per endpoint: fail open for ordinary API limits so the product stays up, with a rough local limiter as backup, and fail closed for security-sensitive limits like login or OTP. I would alert on Redis failures either way.

**Q:** Where should the rate limiter live?

At the API gateway or as shared middleware, so every request is checked once, before it reaches services. Client-side limits are easy to bypass and per-service limits duplicate work.

**Q:** How do you tell clients they are being limited?

Return 429 with Retry-After and rate limit headers showing the limit, remaining requests and reset time, so clients can back off instead of retrying immediately.

## Further reading

- [Scaling your API with rate limiters (Stripe engineering blog)](https://stripe.com/blog/rate-limiters)
- [429 Too Many Requests (MDN)](https://developer.mozilla.org/en-US/docs/Web/HTTP/Status/429)
- [Redis INCR command docs, including the rate limiter pattern](https://redis.io/docs/latest/commands/incr/)
