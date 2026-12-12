---
title: Concurrency bugs and how to find them
summary: The bugs that show up once code runs in parallel - data races, atomicity and order violations, deadlocks, livelock, starvation, priority inversion and the check-then-act trap - with real examples, how to reproduce them, and the tools (race detectors, thread dumps, stress tests) used to find and fix them.
level: intermediate
minutes: 16
---
Locks and semaphores are the textbook tools. Interviews, and real production incidents, are about what goes wrong when people use them. Concurrency bugs are hard because they depend on timing: the code passes a thousand runs and fails on the next, usually under load, often only in production. A study of bugs in real systems such as MySQL, Apache, Mozilla and OpenOffice found that most non-deadlock concurrency bugs fall into two simple patterns, and that knowing those patterns is the fastest way to spot them in code review. This lesson covers those patterns, the deadlock family, and how engineers actually debug them.

## Data races

A **data race** happens when two threads access the same memory at the same time, at least one writes, and nothing orders the accesses. The result depends on timing.

```python
import threading

count = 0

def worker():
    global count
    for _ in range(100_000):
        count += 1            # read, add, write: three steps, not one

threads = [threading.Thread(target=worker) for _ in range(4)]
for t in threads: t.start()
for t in threads: t.join()
print(count)                  # can be less than 400000
```

`count += 1` is a read, an add and a write. Two threads can both read 41, both write 42, and one increment vanishes. In languages like C, C++ and Go, a data race is not just a wrong number: it is undefined or unspecified behaviour, so the compiler may reorder or cache values in surprising ways. Fix with a lock, an atomic counter, or by not sharing (each thread counts locally, then combine).

## Atomicity violations

Code that **assumes a sequence of steps runs as one**, when another thread can run in between. The famous pattern is **check-then-act**:

```text
if (cache.contains(key))          // thread A checks: true
                                  // thread B removes key here
    return cache.get(key);        // thread A gets null and crashes
```

Other forms: "if the file does not exist, create it" (two creators), "if balance >= amount, withdraw" (overdraft), and lazy initialisation where two threads both build the singleton. Each check and its action must be in the same critical section, or replaced with one atomic operation such as `putIfAbsent`, `compare-and-swap`, an `INSERT ... ON CONFLICT`, or opening a file with `O_CREAT | O_EXCL`.

## Order violations

Code that **assumes A happens before B**, when nothing enforces it. Example: a thread is started that uses a field the parent sets just after starting it. Usually the parent wins; occasionally the thread reads null. Fix with explicit ordering: initialise before starting the thread, or wait on a condition variable, latch, future or channel that signals "ready".

## Deadlock, livelock and starvation

- **Deadlock:** threads wait for each other forever. Thread 1 holds lock A and wants B; thread 2 holds B and wants A. All four Coffman conditions hold. The most practical prevention is a **global lock order**: always take A before B everywhere. Lock timeouts (`tryLock`) and holding locks for as little code as possible also help.
- **Livelock:** threads keep reacting to each other and never progress, like two people stepping aside in a corridor in the same direction. Often caused by retry loops without random backoff.
- **Starvation:** a thread never gets the resource because others always win, for example readers continuously holding a reader-writer lock so a writer never gets in. Fair locks and bounded waiting fix it.
- **Priority inversion:** a high-priority task waits for a lock held by a low-priority task, which is itself pre-empted by medium-priority work. The Mars Pathfinder lander kept resetting because of exactly this until engineers enabled **priority inheritance**, which temporarily raises the lock holder's priority.

## Other traps worth naming

- **Lost wake-ups:** checking a condition and then waiting without holding the mutex, so the signal arrives in between. Always wait on a condition variable inside a `while` loop with the lock held.
- **Spurious wake-ups:** waits can return without a signal, which is another reason for the `while` loop.
- **Double-checked locking** done wrong: without proper memory ordering (`volatile` in Java, atomics in C++), another thread can see a half-constructed object.
- **Thread-unsafe libraries:** a shared date formatter, regex object or HTTP client that is not documented as thread safe.
- **Async code races too:** in event-loop code (Node.js, Python asyncio), every `await` is a point where other tasks run, so check-then-act across an `await` has the same problem.

## How to find concurrency bugs

**1. Make it fail more often.** Run the test in a loop thousands of times, add more threads than cores, add random small sleeps in suspected windows, or run on a loaded machine. A bug that reproduces one time in ten is far easier to fix than one in a million.

**2. Use a race detector.** Tools instrument memory accesses and report races even when the run happened to produce the right answer:

- Go: `go test -race` (built on ThreadSanitizer).
- C and C++: compile with `-fsanitize=thread` (ThreadSanitizer) and `-fsanitize=address`.
- Java: static analysis and tools like jcstress for concurrency stress tests.
- Rust prevents data races in safe code at compile time through ownership rules.

**3. Take thread dumps when it hangs.** A deadlock in production is a frozen process, not a crash. `jstack <pid>` (Java) prints every thread and the locks it holds and waits for, and reports detected deadlocks. For native code, attach `gdb` and run `thread apply all bt`. For Go, send `SIGQUIT` to get all goroutine stacks. Two threads each waiting on a lock the other holds is the signature.

**4. Log with care.** Adding logging changes timing and can hide the bug (a "heisenbug"). Prefer cheap counters or ring-buffer tracing, and include thread IDs.

**5. Simplify the design.** The best fix is often less sharing: immutable data, message passing through queues or channels, one owner thread per piece of state, or a database transaction that makes the steps atomic for you.

```seq
title: Diagnosing a frozen service
actors: Engineer, Process, Dump
Engineer -> Process: requests time out, CPU near zero
Engineer -> Process: jstack or gdb thread apply all bt
Process -> Dump: stacks of every thread
note: T1 holds A waits B, T2 holds B waits A
Engineer -> Engineer: fix lock order, add test
```

Low CPU with requests timing out suggests deadlock or threads blocked on I/O; high CPU with no progress suggests livelock or a spin loop.

## Interview questions

**Q:** What is a data race?

Two threads access the same memory concurrently, at least one writes, and no synchronisation orders the accesses.

**Q:** Give an example of an atomicity violation and its fix.

Check-then-act: "if key in map then use map[key]" while another thread removes the key. Put both steps under one lock or use an atomic operation like `computeIfAbsent`.

**Q:** How do you prevent deadlock in practice?

Acquire locks in one global order, hold them briefly, avoid calling unknown code while holding a lock, and use timeouts where suitable.

**Q:** What is priority inversion and how is it solved?

A high-priority task waits on a lock held by a low-priority task that medium tasks keep pre-empting. Priority inheritance raises the holder's priority until it releases the lock.

**Q:** A Java service hangs with CPU near zero. How do you investigate?

Take thread dumps with `jstack` a few seconds apart, look for threads blocked on monitors held by each other (a reported deadlock) or all waiting on the same resource, then fix the lock order or the blocking call.

## Further reading

- [OSTEP: Common Concurrency Problems](https://pages.cs.wisc.edu/~remzi/OSTEP/threads-bugs.pdf) the study of real bugs, atomicity and order violations, and deadlock
- [Go data race detector](https://go.dev/doc/articles/race_detector) how a race detector finds bugs in practice
