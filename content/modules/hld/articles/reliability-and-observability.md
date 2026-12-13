---
title: Reliability and observability
summary: How systems stay up when parts fail - timeouts, retries with backoff, circuit breakers, redundancy and graceful degradation - and how metrics, logs, traces and SLOs tell you when something is wrong.
level: intermediate
minutes: 14
---
In a large system something is always broken: a disk, a network link, a bad deploy, a slow dependency. Reliability is not about preventing every failure. It is about failures staying small, and about knowing quickly when they happen. Interviewers increasingly ask "what happens when X fails?" and "how would you know?". After this lesson you will be able to answer both with specific techniques, and to talk about availability in numbers.

## Availability in numbers

Availability is the share of time a service works. The "nines" turn into allowed downtime:

| Availability | Downtime per year | Per 30-day month |
|---|---|---|
| 99% | about 3.65 days | about 7.2 hours |
| 99.9% | about 8.8 hours | about 43 minutes |
| 99.99% | about 53 minutes | about 4.3 minutes |
| 99.999% | about 5.3 minutes | about 26 seconds |

Two rules of thumb:

- **Components in series multiply.** If a request needs the gateway (99.95%), the app (99.9%) and the database (99.95%), the best you can expect is roughly 0.9995 × 0.999 × 0.9995 ≈ 99.8%. Every extra hard dependency lowers availability.
- **Redundant copies in parallel help.** Two independent copies each at 99% fail together only 1% × 1% = 0.01% of the time, giving 99.99%, as long as failures really are independent.

## SLIs, SLOs and SLAs

- **SLI (indicator)**: a measured number, such as "share of requests that returned successfully in under 300 ms".
- **SLO (objective)**: the target for that number, such as "99.9% over 28 days".
- **SLA (agreement)**: a promise to customers with consequences, usually looser than the SLO, such as refunds below 99.5%.

The gap between 100% and the SLO is the **error budget**. A 99.9% SLO allows 0.1% of requests to fail. If the team has spent the budget this month, it slows down risky releases and fixes reliability; if budget remains, it can ship faster. This turns "how reliable should we be?" from an argument into a number.

## Failing safely: timeouts

Picture a checkout service that calls a recommendation service. Recommendations become slow, answering in 30 seconds. Checkout threads wait, pile up, and run out. Now checkout is down too, because of a feature nobody needed in order to pay.

The first defence is a **timeout** on every network call. Pick it from the dependency's normal latency: if its 99th percentile is 120 ms, a 300 ms timeout is reasonable. Never rely on library defaults, which are often infinite or minutes long.

## Retries, backoff and jitter

Many failures are brief: a dropped packet, a server restarting. Retrying often succeeds. Done carelessly, retries make outages worse.

- **Retry only safe operations.** Reads are safe. Writes are safe only if they are **idempotent**: doing them twice has the same effect as once. Make writes idempotent with an idempotency key the server remembers.
- **Exponential backoff**: wait 100 ms, then 200, 400, 800. A struggling service gets room to recover.
- **Jitter**: add randomness to each wait. Without it, thousands of clients that failed at the same moment all retry at the same moment, a **thundering herd**.
- **Cap retries** at 2 or 3, and cap the total time.

```python
import random, time

def call_with_retry(fn, attempts=3, base=0.1, cap=2.0):
    for i in range(attempts):
        try:
            return fn()
        except TransientError:
            if i == attempts - 1:
                raise
            delay = min(cap, base * 2 ** i)
            time.sleep(random.uniform(0, delay))   # "full jitter"
```

```cpp
#include <algorithm>
#include <chrono>
#include <random>
#include <thread>

template <typename F>
auto callWithRetry(F fn, int attempts = 3, double base = 0.1, double cap = 2.0) {
    std::mt19937 rng(std::random_device{}());
    for (int i = 0;; ++i) {
        try { return fn(); }
        catch (const TransientError&) {
            if (i == attempts - 1) throw;
            double delay = std::min(cap, base * (1 << i));
            std::uniform_real_distribution<double> d(0, delay);
            std::this_thread::sleep_for(std::chrono::duration<double>(d(rng)));
        }
    }
}
```

```java
static <T> T callWithRetry(java.util.function.Supplier<T> fn, int attempts) throws InterruptedException {
    double base = 0.1, cap = 2.0;
    for (int i = 0; ; i++) {
        try { return fn.get(); }
        catch (TransientException e) {
            if (i == attempts - 1) throw e;
            double delay = Math.min(cap, base * Math.pow(2, i));
            Thread.sleep((long) (Math.random() * delay * 1000));
        }
    }
}
```

```javascript
async function callWithRetry(fn, attempts = 3, base = 100, cap = 2000) {
  for (let i = 0; ; i++) {
    try { return await fn(); }
    catch (err) {
      if (!err.transient || i === attempts - 1) throw err;
      const delay = Math.min(cap, base * 2 ** i);
      await new Promise(r => setTimeout(r, Math.random() * delay));
    }
  }
}
```

> **Common mistake:** Retrying at every layer. If the app retries 3 times, the service it calls retries 3 times, and that service's database client retries 3 times, one user request can become 27 calls against the failing database. Retry at one layer, usually the edge closest to the user.

## Circuit breakers

If a dependency is clearly down, even well-behaved retries waste time and add load. A **circuit breaker** wraps the call and tracks failures:

- **Closed**: calls go through normally. If the failure rate passes a threshold, say 50% over the last 20 calls, it trips.
- **Open**: calls fail immediately without touching the dependency, for a cool-off period such as 30 seconds.
- **Half-open**: a few trial calls go through. If they succeed, close; if not, open again.

```flow
title: Circuit breaker states
Closed -> Open: failure rate above threshold
Open -> Half-open: cool-off timer ends
Half-open -> Closed: trial calls succeed
Half-open -> Open: trial call fails
```

Failing fast keeps your threads free and gives the dependency room to recover.

## Bulkheads and graceful degradation

**Bulkheads** isolate resources so one bad dependency cannot sink everything, like watertight compartments in a ship. Give each dependency its own connection pool or thread pool; if recommendations hang, only their small pool fills up.

**Graceful degradation** means deciding in advance what to show when a part is down. Checkout without recommendations is fine. A product page with cached prices from a minute ago is fine. A feed showing popular posts instead of a personalised ranking is fine. In interviews, separate the **critical path** (must work: log in, pay) from **nice-to-have** features that can switch off.

**Load shedding** is degradation under overload: when the queue is too long, reject low-priority requests early with a 429 or 503, rather than letting every request slow down until all of them time out.

## Redundancy and failover

- Run every stateless service as several copies across **availability zones** (separate data centres in one region).
- Replicate databases; promote a replica automatically if the primary fails. Know your **RPO** (how much data you can lose: the replication lag) and **RTO** (how long recovery takes).
- For the highest availability, run in **multiple regions**, active-passive (one serves, one waits) or active-active (both serve, harder because of data conflicts).
- Avoid hidden single points: one DNS provider, one config service, one person who knows how to deploy.

## Observability: knowing what is wrong

Monitoring answers "is it broken?". Observability answers "why?". Three kinds of signal work together.

| Signal | What it is | Good for |
|---|---|---|
| Metrics | Numbers over time: request rate, error rate, latency percentiles, CPU | Dashboards and alerts; cheap to keep |
| Logs | Timestamped records of events, ideally structured JSON | Details of one failure |
| Traces | The path of one request across services, with timing per step | Finding which hop is slow |

For services, watch the **four golden signals**: latency, traffic, errors and saturation (how full a resource is). Track latency as **percentiles** (p50, p95, p99), not averages. An average of 80 ms can hide that 1 in 100 users waits 4 seconds.

A **trace** follows a request ID through every service. Each service records a **span** with its start time and duration and passes the trace ID onward in a header. Tools such as OpenTelemetry, Jaeger and Grafana Tempo put the spans together, so you can see that a 2-second checkout spent 1.8 seconds waiting on the tax service.

### Alerting well

- Alert on **symptoms users feel** (error rate, latency SLO burn) rather than every cause (CPU at 80%).
- Every page to an on-call engineer should need a human to act. Noisy alerts get ignored.
- Link alerts to **runbooks**: short notes on what to check and what to do.

## Learning from failures

After an incident, teams write a **blameless postmortem**: what happened, the timeline, the impact, the root causes and the follow-up fixes. "Blameless" means asking why the system let a person make the mistake, not who made it. Mentioning postmortems signals you have worked on real systems.

## Interview questions

**Q:** A downstream service becomes slow and your service starts failing too. How do you prevent this?

Put a timeout on every call based on the dependency's normal latency, isolate it with its own connection pool, and wrap it in a circuit breaker that fails fast once errors pass a threshold. Then degrade gracefully, for example by hiding that feature or serving cached data.

**Q:** Why add jitter to retries?

Without jitter, clients that failed together retry together, creating synchronized spikes that keep the service down. Random delays spread retries out so the service can recover.

**Q:** What is the difference between an SLO and an SLA?

An SLO is an internal target for a measured indicator, such as 99.9% of requests succeeding under 300 ms. An SLA is an external promise with penalties, usually set looser than the SLO so the team has a safety margin.

**Q:** Why measure p99 latency rather than average latency?

Averages hide the slow tail. If 1% of requests take 4 seconds, the average can still look fine while many users, often your heaviest users, have a bad experience.

**Q:** What is the availability of three services in series, each at 99.9%?

About 0.999³ ≈ 99.7%. Each hard dependency in the request path lowers overall availability, which is why we add redundancy and make non-critical calls optional.

**Q:** How do metrics, logs and traces differ?

Metrics are cheap numbers over time for dashboards and alerts. Logs record details of individual events. Traces show one request's path across services with timings, which pinpoints the slow or failing hop.

## Further reading

- [Site Reliability Engineering book (Google, free online)](https://sre.google/sre-book/table-of-contents/)
- [Timeouts, retries and backoff with jitter (Amazon Builders' Library)](https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/)
- [OpenTelemetry documentation](https://opentelemetry.io/docs/)
