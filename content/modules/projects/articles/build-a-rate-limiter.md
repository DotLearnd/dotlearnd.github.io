---
title: Build a rate limiter
summary: Build the piece of code that says "slow down" to a busy client. You write a fixed-window counter, see why it lets bursts through, replace it with a token bucket, keep one bucket per client, and put it in front of a web server that answers 429 with Retry-After.
level: intermediate
minutes: 25
---
Every public API limits how often a client may call it: to stop one user from starving the rest, to slow down password guessing, and to keep costs predictable. In this project you build a rate limiter from scratch and then put it in front of the URL shortener from the first project. On the way you meet the two ideas interviewers expect you to compare, the **fixed window** and the **token bucket**, and you learn why a limiter that works on one server needs more thought on ten.

As before, each checkpoint has a goal, hints and checks. The full reference solution in four languages is near the end.

## What you will build

- A `FixedWindow` counter: at most `limit` requests per `window` seconds.
- A `TokenBucket`: bursts up to `capacity`, refilled at `rate` tokens a second.
- A `Limiter` that keeps one bucket per client key (an IP address, a user ID or an API key) and forgets clients who have gone quiet.
- A web server that answers `429 Too Many Requests` with a `Retry-After` header when a client is over its limit.

```flow
title: Where the limiter sits
Client -> Limiter: request from 10.0.0.7
Limiter -> Bucket for 10.0.0.7: take one token
Bucket for 10.0.0.7 -> Limiter: allowed or wait 0.4 s
Limiter -> App: allowed, pass it on
Limiter -> Client: 429 and Retry-After when empty
```

## Starter code

```python
# ratelimit.py: fill in each TODO, then run the checks at the bottom
class FixedWindow:
    def __init__(self, limit, window):
        self.limit, self.window = limit, window

    def allow(self, now):
        """True if a request at time now is allowed. TODO (checkpoint 1)."""
        raise NotImplementedError

class TokenBucket:
    def __init__(self, capacity, rate, now=0.0):
        self.capacity, self.rate = capacity, rate

    def take(self, now):
        """Return (allowed, remaining, retry_after_seconds). TODO (checkpoint 2)."""
        raise NotImplementedError

class Limiter:
    def __init__(self, capacity, rate, idle=60):
        self.capacity, self.rate, self.idle = capacity, rate, idle

    def check(self, key, now):
        """Same answer as TokenBucket.take, for this key's bucket. TODO (checkpoint 3)."""
        raise NotImplementedError

    def cleanup(self, now):
        """Forget keys not seen for more than idle seconds. TODO (checkpoint 3)."""
        raise NotImplementedError

if __name__ == "__main__":
    fw = FixedWindow(limit=3, window=10)
    assert [fw.allow(t) for t in (0, 1, 2, 3)] == [True, True, True, False]
    assert fw.allow(10)
    b = TokenBucket(capacity=2, rate=1)
    assert b.take(0)[0] and b.take(0)[0] and not b.take(0)[0]
    assert b.take(1)[0]
    print("all checks passed")
```

Time is passed in as `now` for the same reason as in the shortener: your checks can jump to any moment instantly.

## Checkpoint 1: the fixed window

**Goal:** allow at most `limit` requests in each window of `window` seconds.

Number the windows: the window for time `now` is `now // window`. Keep the current window number and a count. When a request arrives in a new window, reset the count to zero. Allow the request if the count is below the limit, and add one.

This is the simplest limiter and it is often good enough, but it has a known flaw. With a limit of 3 per 10 seconds, a client can send 3 requests at second 9.9 and 3 more at second 10.0. Both windows are within their limit, yet 6 requests arrived in a tenth of a second: **twice the limit, at the boundary**.

**Checks:** with `limit=3, window=10`, requests at seconds 0, 1, 2, 3 give allow, allow, allow, deny; second 9.9 is still denied; second 10 is allowed again. Three requests at second 9 and three at second 10 are all allowed, which shows the boundary problem.

## Checkpoint 2: the token bucket

**Goal:** smooth limits that still allow short bursts.

Picture a bucket that holds up to `capacity` tokens and refills at `rate` tokens per second. Every request takes one token. If the bucket is empty, the request is refused. A client that has been quiet has a full bucket and can burst; a client that keeps hammering is held to `rate` requests a second.

You do not need a timer that adds tokens. Refill **lazily**: when a request arrives, work out how much time passed since the last update, add `elapsed × rate` tokens, cap at `capacity`, and remember the time. This is O(1) per request and needs only two numbers per client: tokens and the last update time.

When the bucket is empty, tell the client how long to wait: it needs `1 - tokens` more tokens, which takes `(1 - tokens) / rate` seconds. That number becomes the `Retry-After` header later.

**Checks:** with `capacity=3, rate=1`, three requests at second 0 are allowed, and the fourth is refused with a wait of 1.0 seconds. At second 0.5 the wait is 0.5. At second 1 one request is allowed. After a long pause the bucket is full again, but never fuller than 3.

> **Common mistake:** refilling without the cap. A client that sleeps for an hour would come back with 3,600 tokens and flood you.

## Checkpoint 3: one bucket per client

**Goal:** each client gets its own limit, and memory does not grow forever.

Keep a dictionary from key to bucket. Create a full bucket the first time you see a key. Over a day you may see millions of keys, so add `cleanup(now)` that deletes buckets not used for `idle` seconds. Removing an idle bucket is safe as long as `idle` is at least `capacity / rate`: by then the bucket would have refilled anyway, so a fresh full one is the same thing.

Which key to use matters:

- **IP address** works without accounts, but many people can share one address (an office, a mobile network), and one attacker can use many.
- **User ID or API key** is fairer and harder to dodge, but only works after sign-in.
- Many services use both: a loose limit per IP for anonymous traffic and a tighter, fairer one per account.

**Checks:** with `capacity=2, rate=1`, `alice` is allowed twice and refused the third time at second 0, while `bob` is still allowed. `cleanup(100)` with `idle=60` removes both.

## Checkpoint 4: answer 429 on the web

**Goal:** put the limiter in front of the URL shortener's server.

Subclass the shortener's request handler. Before handling a request, ask the limiter about the client's address. If it says no, answer `429 Too Many Requests` with `Retry-After` in whole seconds, rounded **up** so a well-behaved client does not retry a moment too early.

Use `time.monotonic()` for `now`, not `time.time()`. The wall clock can jump when the computer syncs its time, and a jump backwards would hand out free tokens or a negative wait. A monotonic clock only moves forward.

```python
# limited_server.py: run from the folder that holds the shortener project's server.py
import json
import math
import time
from http.server import HTTPServer
from server import Handler                 # the shortener's handler
from ratelimit import Limiter

limiter = Limiter(capacity=5, rate=1)      # bursts of 5, then 1 request a second

class LimitedHandler(Handler):
    def over_limit(self):
        allowed, remaining, retry_after = limiter.check(self.client_address[0], time.monotonic())
        if allowed:
            return False
        body = json.dumps({"error": "too many requests"}).encode()
        self.send_response(429)
        self.send_header("Retry-After", str(math.ceil(retry_after)))
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)
        return True

    def do_GET(self):
        if not self.over_limit():
            super().do_GET()

    def do_POST(self):
        if not self.over_limit():
            super().do_POST()

if __name__ == "__main__":
    HTTPServer(("localhost", 8000), LimitedHandler).serve_forever()
```

Try it with a quick loop. The first five requests get through (404 here, because the code does not exist, which is fine), then the limiter steps in:

```bash
for i in 1 2 3 4 5 6 7; do curl -s -o /dev/null -w "%{http_code} " localhost:8000/x; done; echo
# 404 404 404 404 404 429 429
```

Good APIs also send headers on **allowed** responses, so clients can slow down before they hit the wall. The IETF is standardising `RateLimit-Limit`, `RateLimit-Remaining` and `RateLimit-Reset` style headers; many APIs already send a version of them. Adding them is a stretch goal.

## Checkpoint 5: more than one server

**Goal:** understand what breaks when you run several copies of the server.

With two servers behind a load balancer, each has its own dictionary of buckets, so a client gets **twice** the limit. The usual fix is to keep the counters in a shared store such as Redis, which every server talks to. A fixed window there is two commands, run together so they cannot interleave:

```text
INCR    rl:10.0.0.7:2833      # 2833 is the window number, now // 60; returns the new count
EXPIRE  rl:10.0.0.7:2833 60   # the key deletes itself when the window is over
```

If the count is above the limit, refuse. A token bucket in Redis needs a read, a calculation and a write as one step, which is done with a small Lua script that Redis runs atomically. Another option is to accept slightly loose limits: each server keeps local buckets with a share of the limit, which avoids a network call per request.

## Reference solution

The full logic from checkpoints 1 to 3, with a demo that runs every check. All four versions print the same lines.

```python
class FixedWindow:
    def __init__(self, limit, window):
        self.limit, self.window = limit, window
        self.current, self.count = None, 0

    def allow(self, now):
        w = int(now // self.window)
        if w != self.current:                  # a new window: start counting again
            self.current, self.count = w, 0
        if self.count < self.limit:
            self.count += 1
            return True
        return False

class TokenBucket:
    def __init__(self, capacity, rate, now=0.0):
        self.capacity, self.rate = capacity, rate
        self.tokens, self.updated = float(capacity), now

    def take(self, now):
        # lazy refill, capped at capacity
        self.tokens = min(self.capacity, self.tokens + (now - self.updated) * self.rate)
        self.updated = now
        if self.tokens >= 1:
            self.tokens -= 1
            return True, int(self.tokens), 0.0
        return False, 0, (1 - self.tokens) / self.rate

class Limiter:
    def __init__(self, capacity, rate, idle=60):
        self.capacity, self.rate, self.idle = capacity, rate, idle
        self.buckets = {}                      # key -> TokenBucket

    def check(self, key, now):
        if key not in self.buckets:
            self.buckets[key] = TokenBucket(self.capacity, self.rate, now)
        return self.buckets[key].take(now)

    def cleanup(self, now):
        for key in [k for k, b in self.buckets.items() if now - b.updated > self.idle]:
            del self.buckets[key]

def show(result):
    allowed, remaining, retry_after = result
    return f"allowed, {remaining} left" if allowed else f"refused, wait {retry_after:.1f}s"

fw = FixedWindow(limit=3, window=10)
print("fixed:", " ".join("yes" if fw.allow(t) else "no" for t in (0, 1, 2, 3, 9.9, 10)))
burst = FixedWindow(limit=3, window=10)
print("boundary burst allowed:", sum(burst.allow(t) for t in (9, 9, 9, 10, 10, 10)))

b = TokenBucket(capacity=3, rate=1, now=0)
for t in (0, 0, 0, 0, 0.5, 1, 10, 10, 10, 10):
    print(f"bucket at {t}:", show(b.take(t)))

lim = Limiter(capacity=2, rate=1, idle=60)
for key in ("alice", "alice", "alice", "bob"):
    print(key + ":", show(lim.check(key, 0)))
lim.cleanup(100)
print("clients after cleanup:", len(lim.buckets))
```

```cpp
#include <cmath>
#include <cstdio>
#include <iostream>
#include <map>
#include <string>
#include <tuple>
#include <vector>
using namespace std;

class FixedWindow {
    int limit; double window; long long current = -1; int count = 0;
public:
    FixedWindow(int limit, double window) : limit(limit), window(window) {}
    bool allow(double now) {
        long long w = (long long)floor(now / window);
        if (w != current) { current = w; count = 0; }      // a new window: start counting again
        if (count < limit) { ++count; return true; }
        return false;
    }
};

struct Result { bool allowed; int remaining; double retryAfter; };

class TokenBucket {
public:
    double capacity, rate, tokens, updated;
    TokenBucket(double capacity = 1, double rate = 1, double now = 0)
        : capacity(capacity), rate(rate), tokens(capacity), updated(now) {}
    Result take(double now) {
        tokens = min(capacity, tokens + (now - updated) * rate);   // lazy refill, capped
        updated = now;
        if (tokens >= 1) { tokens -= 1; return {true, (int)tokens, 0.0}; }
        return {false, 0, (1 - tokens) / rate};
    }
};

class Limiter {
    double capacity, rate, idle;
public:
    map<string, TokenBucket> buckets;                     // key -> bucket
    Limiter(double capacity, double rate, double idle = 60) : capacity(capacity), rate(rate), idle(idle) {}
    Result check(const string& key, double now) {
        auto it = buckets.find(key);
        if (it == buckets.end()) it = buckets.emplace(key, TokenBucket(capacity, rate, now)).first;
        return it->second.take(now);
    }
    void cleanup(double now) {
        for (auto it = buckets.begin(); it != buckets.end();)
            it = (now - it->second.updated > idle) ? buckets.erase(it) : next(it);
    }
};

string show(const Result& r) {
    char buf[64];
    if (r.allowed) snprintf(buf, sizeof buf, "allowed, %d left", r.remaining);
    else snprintf(buf, sizeof buf, "refused, wait %.1fs", r.retryAfter);
    return buf;
}

string fmt(double t) { char buf[16]; snprintf(buf, sizeof buf, "%g", t); return buf; }

int main() {
    FixedWindow fw(3, 10);
    cout << "fixed:";
    for (double t : {0.0, 1.0, 2.0, 3.0, 9.9, 10.0}) cout << " " << (fw.allow(t) ? "yes" : "no");
    cout << "\n";
    FixedWindow burst(3, 10);
    int allowed = 0;
    for (double t : {9.0, 9.0, 9.0, 10.0, 10.0, 10.0}) allowed += burst.allow(t);
    cout << "boundary burst allowed: " << allowed << "\n";

    TokenBucket b(3, 1, 0);
    for (double t : {0.0, 0.0, 0.0, 0.0, 0.5, 1.0, 10.0, 10.0, 10.0, 10.0})
        cout << "bucket at " << fmt(t) << ": " << show(b.take(t)) << "\n";

    Limiter lim(2, 1, 60);
    for (string key : {"alice", "alice", "alice", "bob"}) cout << key << ": " << show(lim.check(key, 0)) << "\n";
    lim.cleanup(100);
    cout << "clients after cleanup: " << lim.buckets.size() << "\n";
}
```

```java
import java.util.*;

public class Main {
    static class FixedWindow {
        final int limit; final double window; long current = -1; int count = 0;
        FixedWindow(int limit, double window) { this.limit = limit; this.window = window; }
        boolean allow(double now) {
            long w = (long) Math.floor(now / window);
            if (w != current) { current = w; count = 0; }   // a new window: start counting again
            if (count < limit) { count++; return true; }
            return false;
        }
    }

    record Result(boolean allowed, int remaining, double retryAfter) {}

    static class TokenBucket {
        final double capacity, rate; double tokens, updated;
        TokenBucket(double capacity, double rate, double now) {
            this.capacity = capacity; this.rate = rate; this.tokens = capacity; this.updated = now;
        }
        Result take(double now) {
            tokens = Math.min(capacity, tokens + (now - updated) * rate);   // lazy refill, capped
            updated = now;
            if (tokens >= 1) { tokens -= 1; return new Result(true, (int) tokens, 0.0); }
            return new Result(false, 0, (1 - tokens) / rate);
        }
    }

    static class Limiter {
        final double capacity, rate, idle;
        final Map<String, TokenBucket> buckets = new HashMap<>();        // key -> bucket
        Limiter(double capacity, double rate, double idle) { this.capacity = capacity; this.rate = rate; this.idle = idle; }
        Result check(String key, double now) {
            return buckets.computeIfAbsent(key, k -> new TokenBucket(capacity, rate, now)).take(now);
        }
        void cleanup(double now) { buckets.values().removeIf(b -> now - b.updated > idle); }
    }

    static String show(Result r) {
        return r.allowed() ? "allowed, " + r.remaining() + " left"
                           : String.format(Locale.ROOT, "refused, wait %.1fs", r.retryAfter());
    }

    static String fmt(double t) { return t == Math.floor(t) ? String.valueOf((long) t) : String.valueOf(t); }

    public static void main(String[] args) {
        FixedWindow fw = new FixedWindow(3, 10);
        StringBuilder line = new StringBuilder("fixed:");
        for (double t : new double[]{0, 1, 2, 3, 9.9, 10}) line.append(fw.allow(t) ? " yes" : " no");
        System.out.println(line);
        FixedWindow burst = new FixedWindow(3, 10);
        int allowed = 0;
        for (double t : new double[]{9, 9, 9, 10, 10, 10}) if (burst.allow(t)) allowed++;
        System.out.println("boundary burst allowed: " + allowed);

        TokenBucket b = new TokenBucket(3, 1, 0);
        for (double t : new double[]{0, 0, 0, 0, 0.5, 1, 10, 10, 10, 10})
            System.out.println("bucket at " + fmt(t) + ": " + show(b.take(t)));

        Limiter lim = new Limiter(2, 1, 60);
        for (String key : new String[]{"alice", "alice", "alice", "bob"}) System.out.println(key + ": " + show(lim.check(key, 0)));
        lim.cleanup(100);
        System.out.println("clients after cleanup: " + lim.buckets.size());
    }
}
```

```javascript
class FixedWindow {
    constructor(limit, window) { this.limit = limit; this.window = window; this.current = null; this.count = 0; }
    allow(now) {
        const w = Math.floor(now / this.window);
        if (w !== this.current) { this.current = w; this.count = 0; }   // a new window: start counting again
        if (this.count < this.limit) { this.count++; return true; }
        return false;
    }
}

class TokenBucket {
    constructor(capacity, rate, now = 0) {
        this.capacity = capacity; this.rate = rate; this.tokens = capacity; this.updated = now;
    }
    take(now) {
        this.tokens = Math.min(this.capacity, this.tokens + (now - this.updated) * this.rate);   // lazy refill, capped
        this.updated = now;
        if (this.tokens >= 1) { this.tokens -= 1; return [true, Math.floor(this.tokens), 0]; }
        return [false, 0, (1 - this.tokens) / this.rate];
    }
}

class Limiter {
    constructor(capacity, rate, idle = 60) {
        this.capacity = capacity; this.rate = rate; this.idle = idle;
        this.buckets = new Map();                                      // key -> bucket
    }
    check(key, now) {
        if (!this.buckets.has(key)) this.buckets.set(key, new TokenBucket(this.capacity, this.rate, now));
        return this.buckets.get(key).take(now);
    }
    cleanup(now) {
        for (const [key, b] of this.buckets) if (now - b.updated > this.idle) this.buckets.delete(key);
    }
}

const show = ([allowed, remaining, retryAfter]) =>
    allowed ? `allowed, ${remaining} left` : `refused, wait ${retryAfter.toFixed(1)}s`;

const fw = new FixedWindow(3, 10);
console.log('fixed:', [0, 1, 2, 3, 9.9, 10].map(t => (fw.allow(t) ? 'yes' : 'no')).join(' '));
const burst = new FixedWindow(3, 10);
console.log('boundary burst allowed:', [9, 9, 9, 10, 10, 10].filter(t => burst.allow(t)).length);

const b = new TokenBucket(3, 1, 0);
for (const t of [0, 0, 0, 0, 0.5, 1, 10, 10, 10, 10]) console.log(`bucket at ${t}:`, show(b.take(t)));

const lim = new Limiter(2, 1, 60);
for (const key of ['alice', 'alice', 'alice', 'bob']) console.log(key + ':', show(lim.check(key, 0)));
lim.cleanup(100);
console.log('clients after cleanup:', lim.buckets.size);
```

## Stretch goals

- **Sliding window log.** Keep each client's request times in a queue and drop the ones older than the window. It is exact, with no boundary burst, but uses memory per request. Compare it with your token bucket.
- **Sliding window counter.** Keep only this window's and the last window's counts, and weight the old one by how much of it still overlaps. Nearly exact, two numbers per client.
- **Rate limit headers.** Send remaining requests and reset time on every allowed response.
- **Different limits per route.** Creating links is more expensive than following them, so give `POST /shorten` a tighter bucket.
- **Thread safety.** `HTTPServer` handles one request at a time, but `ThreadingHTTPServer` does not. Add a lock around each bucket and show that two threads cannot both take the last token.

## Interview questions

**Q:** Compare the fixed window and the token bucket.

A fixed window counts requests per clock window. It is simple and cheap but lets through up to twice the limit around a window boundary. A token bucket refills smoothly, allows short bursts up to its capacity and holds long-run traffic to its rate, using two numbers per client. I pick the token bucket unless I need the simplest possible shared counter.

**Q:** How does the token bucket refill without a background timer?

It refills lazily. On each request it adds elapsed time times the rate, caps the total at the capacity and records the time. The result is the same as a timer adding tokens, at O(1) cost and with no thread.

**Q:** What should the server return when a client is over its limit?

`429 Too Many Requests` with a `Retry-After` header that says how many seconds to wait, rounded up. A clear body helps too. On allowed requests I also send how many requests remain, so polite clients can slow down early.

**Q:** Your limiter works on one server. What changes with ten servers behind a load balancer?

Each server would hold its own counters, so a client could get ten times the limit. I would keep counters in a shared store such as Redis and update them atomically, with INCR and EXPIRE for a fixed window or a Lua script for a token bucket. If the extra network hop is too slow, each server can enforce a share of the limit locally and accept that the total is approximate.

**Q:** Which key would you rate limit on?

It depends on who the clients are. IP addresses work for anonymous traffic but are shared by many people behind one network and easy to rotate for attackers. User IDs or API keys are fairer and harder to dodge. Often I use both: a loose per-IP limit before sign-in and a tighter per-account limit after.

**Q:** Why use a monotonic clock in the limiter?

The wall clock can be adjusted backwards or forwards by time sync. A backwards jump could produce negative elapsed time and odd results, and a forwards jump could hand out a burst of free tokens. A monotonic clock only increases, which is what elapsed-time maths needs.

## Further reading

- [Token bucket on Wikipedia](https://en.wikipedia.org/wiki/Token_bucket): the algorithm and where it comes from in networking.
- [429 Too Many Requests on MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Status/429): the status code and an example response.
- [Retry-After on MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Retry-After): the header that tells clients how long to wait.
- [Redis INCR](https://redis.io/docs/latest/commands/incr/): the command behind shared fixed-window counters, with a rate limiter example.
