---
title: Concurrency and thread safety in low-level design
summary: How to make LLD answers safe when many threads use them - race conditions, locks and their scope, atomic operations, thread-safe collections, producer-consumer with queues, a thread-safe singleton, a parking lot and rate limiter under load, deadlock rules, and what to say in interviews.
level: advanced
minutes: 17
---
Many low-level design questions end with a follow-up: "Now two hundred users book at once. Is your design still correct?" A parking lot that hands out the same spot twice, or a ticket system that sells one seat to two people, is a bug interviewers love to find. This lesson shows the common concurrency problems in LLD answers and the standard tools for fixing them, with Java examples because Java's concurrency library is a frequent interview topic.

## The core problem: check-then-act

Most LLD race conditions follow one shape: read some state, decide, then write. If another thread changes the state between your read and your write, the decision is wrong.

```java
// Not thread safe: two threads can both see the spot as free
public Spot park(Vehicle v) {
    Spot spot = findFreeSpot(v.size());   // check
    if (spot != null) {
        spot.assign(v);                   // act
    }
    return spot;
}
```

Thread A and thread B both call `findFreeSpot` and get spot 12. Both assign their vehicle. One car has no space. The fix is to make the check and the act a single atomic step from the point of view of other threads.

## Tool 1: locks

The simplest fix is a lock around the critical section.

```java
private final Object lock = new Object();

public Spot park(Vehicle v) {
    synchronized (lock) {
        Spot spot = findFreeSpot(v.size());
        if (spot != null) spot.assign(v);
        return spot;
    }
}
```

This is correct but serialises every parking request across the whole lot. Discuss the trade-off and improvements:

- **Finer-grained locks:** one lock per floor or per spot type, so cars of different sizes do not wait on each other.
- **Per-spot locking with tryLock:** scan for a free spot, try to lock it, re-check it is still free, then assign.
- **Keep the critical section small:** do slow work (printing a ticket, sending an email) outside the lock.

`ReentrantLock` offers more than `synchronized`: `tryLock` with a timeout, fairness options and multiple condition variables. `ReadWriteLock` lets many readers proceed together while writers get exclusive access, which suits read-heavy data such as a configuration cache.

## Tool 2: atomic variables and compare-and-set

For a single counter or reference, atomic classes avoid locks entirely. They use the processor's compare-and-set (CAS) instruction: "change the value from X to Y only if it is still X".

```java
private final AtomicInteger freeSpots = new AtomicInteger(100);

public boolean reserveOne() {
    while (true) {
        int current = freeSpots.get();
        if (current == 0) return false;
        if (freeSpots.compareAndSet(current, current - 1)) return true;
        // another thread changed it; loop and try again
    }
}
```

Atomic types are fast for single values but do not help when an invariant spans several fields. Then you need a lock, or a design where one object owns all the related state.

## Tool 3: thread-safe collections

Do not share a plain `HashMap` or `ArrayList` between threads that write. Use:

- `ConcurrentHashMap` for shared maps. Its `computeIfAbsent`, `merge` and `compute` methods perform check-then-act atomically per key.
- `CopyOnWriteArrayList` for lists that are read often and changed rarely, such as a list of event listeners.
- `BlockingQueue` implementations (`ArrayBlockingQueue`, `LinkedBlockingQueue`) for handing work between threads.

```java
private final ConcurrentHashMap<String, AtomicInteger> hitsByUser = new ConcurrentHashMap<>();

public int recordHit(String userId) {
    return hitsByUser.computeIfAbsent(userId, k -> new AtomicInteger()).incrementAndGet();
}
```

A classic mistake is `if (!map.containsKey(k)) map.put(k, v);` on a `ConcurrentHashMap`. Each call is safe, but the pair is not atomic. Use `putIfAbsent` or `computeIfAbsent`.

## Producer and consumer

Many designs have one part producing work and another consuming it: an order service and a notification sender, a logger and a disk writer. A bounded blocking queue between them is the standard answer. Producers block (or fail fast) when the queue is full, which gives natural back-pressure.

```python
import queue, threading

jobs = queue.Queue(maxsize=100)

def producer():
    for i in range(1000):
        jobs.put(f"email-{i}")   # blocks when the queue is full
    jobs.put(None)              # signal: no more work

def consumer():
    while True:
        job = jobs.get()
        if job is None:
            break
        print("sending", job)

threading.Thread(target=producer).start()
consumer()
```

In Java, an `ExecutorService` with a fixed thread pool wraps the same idea: you submit tasks, and a set number of worker threads run them from an internal queue.

## Thread-safe singleton

Singletons appear in many LLD answers (a logger, a configuration store, an ID generator). The lazy version below is broken under concurrency, because two threads may create two instances.

```java
// Broken under concurrency
public static Config get() {
    if (instance == null) instance = new Config();
    return instance;
}
```

Safe options, in order of simplicity:

1. **Eager initialisation:** `private static final Config INSTANCE = new Config();`.
2. **Holder class idiom:** a nested static class holds the instance; the JVM initialises it on first use, safely.
3. **Enum singleton:** `enum Config { INSTANCE; }`, which also handles serialisation.
4. **Double-checked locking** with a `volatile` field, which works but is easy to get wrong.

Mention `volatile` if you use the fourth option: without it, another thread might see a partly constructed object.

## Worked example: a rate limiter

A token bucket rate limiter allows a burst of requests, then refills over time. Per-user buckets live in a concurrent map; each bucket protects its own state.

```java
class TokenBucket {
    private final long capacity;
    private final double refillPerNano;
    private double tokens;
    private long lastRefill;

    TokenBucket(long capacity, double refillPerSecond) {
        this.capacity = capacity;
        this.refillPerNano = refillPerSecond / 1_000_000_000.0;
        this.tokens = capacity;
        this.lastRefill = System.nanoTime();
    }

    synchronized boolean tryAcquire() {
        long now = System.nanoTime();
        tokens = Math.min(capacity, tokens + (now - lastRefill) * refillPerNano);
        lastRefill = now;
        if (tokens >= 1) { tokens -= 1; return true; }
        return false;
    }
}
```

Each bucket has its own lock, so users do not block each other. In an interview, add that a limiter shared across many servers needs a shared store such as Redis with an atomic script, because in-process locks only protect one machine.

## Deadlocks and how to avoid them

A deadlock happens when two threads each hold a lock the other needs. The classic example is a bank transfer that locks the source account and then the destination, while another transfer locks them in the opposite order.

Rules that prevent it:

- **Lock ordering:** always acquire locks in a global order, for example by account id.
- **Timeouts:** use `tryLock` with a timeout and back off.
- **Fewer locks:** hold one lock at a time where you can, and never call unknown code (callbacks, listeners) while holding a lock.

Also know the related terms: **livelock** (threads keep reacting to each other without progress) and **starvation** (a thread never gets the lock, often fixed with fair locks).

## What to say in the interview

When the follow-up comes, structure your answer:

1. Name the shared state and the invariant ("a spot is assigned to at most one vehicle").
2. Point to the check-then-act steps that can race.
3. Choose a tool: lock with a small scope, atomic CAS, a concurrent collection, or a single-owner design behind a queue.
4. Discuss contention and how to reduce it (finer locks, sharding state).
5. Mention what changes across several servers (database constraints, row locks, optimistic versioning, distributed locks).

For booking systems in particular, mention a database-level guarantee: a unique constraint on (show_id, seat_id), or `SELECT ... FOR UPDATE`, or an optimistic version column. In-memory locks alone do not protect a service running on several machines.

## Interview questions

1. **Two users book the same seat at the same time. How does your design stop a double booking?** A lock or atomic operation around check-and-assign in memory, and a unique constraint or row lock in the database for multi-server safety.
2. **What is the difference between synchronized and ReentrantLock?** Both give mutual exclusion; ReentrantLock adds tryLock with timeouts, fairness and multiple conditions, but must be unlocked in a finally block.
3. **Why is `if (!map.containsKey(k)) map.put(k, v)` unsafe on a ConcurrentHashMap?** The two calls are separately safe but not atomic together; use putIfAbsent or computeIfAbsent.
4. **How do you make a singleton thread-safe?** Eager initialisation, the holder class idiom, an enum, or double-checked locking with volatile.
5. **How do you prevent deadlock in a transfer between two accounts?** Always lock accounts in a fixed order, such as by id, or use tryLock with timeouts.
6. **When would you use an AtomicInteger instead of a lock?** For a single value updated with compare-and-set; use locks when an invariant spans several fields.

## Further reading

- [Oracle Java tutorial: concurrency](https://docs.oracle.com/javase/tutorial/essential/concurrency/) - threads, synchronisation, locks and concurrent collections.
- [Python docs: queue](https://docs.python.org/3/library/queue.html) - thread-safe queues for producer-consumer designs.
