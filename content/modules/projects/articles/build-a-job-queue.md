---
title: Build a job queue
summary: Build the background worker system behind every "we'll email you when it's ready". You write a queue that hands out jobs in time order, retries failures with exponential backoff, buries hopeless jobs in a dead letter list, takes back jobs from workers that crash, and then make it durable in SQLite with several worker processes.
level: intermediate
minutes: 30
---
When you sign up for a site, the welcome email is not sent while you wait. The web server writes a small note, "send a welcome email to Asha", into a **job queue** and answers you at once. A separate **worker** process picks up the note and does the slow part. If the email service is down, the worker tries again later. This pattern is everywhere: resizing photos, sending receipts, building reports, charging a card on the 1st of the month.

In this project you build one. First in memory, where you can control time and test every corner case in a second, then on disk with SQLite so jobs survive a restart and several workers can share the load. On the way you meet the ideas interviewers ask about: **at-least-once delivery**, **leases** (also called visibility timeouts), **exponential backoff with jitter**, **dead letter queues** and **idempotency**.

Each checkpoint has a goal, hints and checks. The full reference solution in four languages is near the end.

## What you will build

- A `Queue` that hands out jobs in order of when they may run, including jobs scheduled for later.
- Idempotency keys, so the same job added twice is stored once.
- Retries with exponential backoff, and a dead letter list for jobs that keep failing.
- Leases, so a job whose worker crashed is given to another worker, and a late worker cannot finish a job that has moved on.
- A durable version in SQLite, run by two worker processes at once.

```flow
title: The life of a job
Web server -> Queue: enqueue send welcome email
Queue -> Worker: reserve, with a lease of 30 s
Worker -> Queue: complete, job is done
Worker -> Queue: fail, retry after a backoff
Queue -> Dead letter list: out of attempts
```

## Starter code

```python
# jobqueue.py: fill in each TODO, then run the checks at the bottom
class Lease:
    """What a worker gets back for one try at one job."""
    def __init__(self, id, kind, payload, attempt):
        self.id, self.kind, self.payload, self.attempt = id, kind, payload, attempt

class Queue:
    def __init__(self, lease=30, base_delay=1, max_delay=60):
        self.lease, self.base_delay, self.max_delay = lease, base_delay, max_delay
        self.dead = []                     # ids of jobs that ran out of attempts

    def enqueue(self, kind, payload, now, max_attempts=3, key=None, delay=0):
        """Add a job that may run from now + delay. Return its id. TODO (checkpoint 1)."""
        raise NotImplementedError

    def cancel(self, id):
        """Cancel a job that has not started. TODO (checkpoint 1)."""
        raise NotImplementedError

    def reserve(self, now):
        """Hand out the ready job with the earliest run time, or None. TODO (checkpoints 1 and 3)."""
        raise NotImplementedError

    def complete(self, id, attempt):
        """Mark the job done. TODO (checkpoints 1 and 3)."""
        raise NotImplementedError

    def backoff(self, attempts):
        """Seconds to wait before the next try. TODO (checkpoint 2)."""
        raise NotImplementedError

    def fail(self, id, attempt, now, error):
        """Schedule a retry, or move the job to the dead list. TODO (checkpoint 2)."""
        raise NotImplementedError

    def retry_dead(self, id, now):
        """Give a dead job a fresh set of attempts. TODO (checkpoint 2)."""
        raise NotImplementedError

if __name__ == "__main__":
    q = Queue(lease=10, base_delay=2, max_delay=30)
    first = q.enqueue("email", "hi asha", now=0)
    q.enqueue("report", "weekly", now=0, delay=5)
    ravi = q.enqueue("email", "hi ravi", now=0, key="ravi")
    assert q.enqueue("email", "hi ravi", now=1, key="ravi") == ravi
    j = q.reserve(0)
    assert (j.id, j.attempt) == (first, 1) and q.complete(j.id, j.attempt)
    j = q.reserve(0)
    assert j.id == ravi and q.fail(j.id, j.attempt, 0, "timeout")
    assert q.reserve(1) is None                    # the retry waits 2 seconds
    assert q.reserve(2).attempt == 2
    assert (q.backoff(1), q.backoff(3), q.backoff(10)) == (2, 8, 30)

    q = Queue(lease=10)
    q.enqueue("report", "weekly", now=0)
    lost = q.reserve(0)                            # this worker never comes back
    assert q.reserve(5) is None
    assert q.reserve(12) is None                   # lease ended at 10, retry at 12 + 1
    again = q.reserve(13)
    assert again.attempt == 2
    assert not q.complete(lost.id, lost.attempt) and q.complete(again.id, again.attempt)

    q = Queue()
    promo = q.enqueue("sms", "promo", now=0, delay=50)
    assert q.cancel(promo) and q.reserve(60) is None
    boom = q.enqueue("email", "boom", now=0, max_attempts=2)
    q.fail(boom, q.reserve(0).attempt, 0, "error")
    q.fail(boom, q.reserve(1).attempt, 1, "error")
    assert q.dead == [boom] and q.reserve(100) is None
    assert q.retry_dead(boom, 100) and q.reserve(100).attempt == 1
    print("all checks passed")
```

Time is passed in as `now` so your checks can jump straight to second 60 without waiting a minute. The real worker in checkpoint 4 passes the clock's time instead.

## Checkpoint 1: hand out jobs in time order

**Goal:** `enqueue` stores a job, and `reserve` hands out the ready job whose run time is earliest.

Give each job an ID, a state and a run time `run_at = now + delay`. The states are `ready`, `running`, `done`, `dead` and `cancelled`. A job with a delay is a **scheduled job**: "send the reminder in 24 hours" is just a job whose run time is tomorrow.

To find the earliest ready job quickly, keep `(run_at, id)` pairs in a **min-heap**. `reserve(now)` looks at the top: if its run time is still in the future, nothing is ready, because everything else in the heap is later still. Otherwise pop it, mark the job `running`, add one to its `attempts` and return a `Lease` with the attempt number. Adding and taking jobs costs O(log n), even with a million waiting. Using the ID as the second part of the pair means two jobs with the same run time come out in the order they were added.

Now **cancel**. Removing an item from the middle of a heap is awkward, so do not. Mark the job `cancelled` and leave its pair in the heap. When `reserve` pops a pair whose job is no longer `ready`, it skips it and pops the next. This is called **lazy deletion**, and you met the same idea in the key-value store's expiry.

Last, **idempotency keys**. Web requests get retried: the user double-clicks, or the browser resends after a timeout. If the sign-up handler enqueues "welcome email" each time, Ravi gets two emails. Let the caller pass a key such as `signup-ravi`. Keep a map from key to job ID, and when the key is already there, return the existing ID and add nothing.

**Checks:** a job added with `delay=5` is not handed out at second 0. Two enqueues with the key `ravi` return the same ID. A cancelled job is never handed out, even long after its run time.

## Checkpoint 2: retry with backoff, then give up

**Goal:** a failed job runs again later, waiting longer each time, and a job that keeps failing ends up in a dead letter list.

When a worker calls `fail`, look at how many attempts the job has used. If it still has attempts left, put it back as `ready` with a later run time. How much later? If the email service is down, retrying every second just adds load to a service that is already struggling. **Exponential backoff** doubles the wait each time: with a base of 2 seconds, the waits are 2, 4, 8, 16 seconds, capped at `max_delay` so a job never waits for days.

The formula is `min(max_delay, base_delay × 2^(attempts − 1))`.

If the job has used all its attempts, mark it `dead`, keep the last error, and add its ID to the **dead letter list**. A dead job is not lost. Someone can read the error, fix the bug or the bad data, and call `retry_dead` to give it a fresh set of attempts. Without a dead letter list, a job that can never succeed (an email address that does not exist, say) would retry forever and waste every worker's time.

> **Common mistake:** retrying with no limit. A job that can never succeed is called a **poison message**. With unlimited retries, a few of them can keep every worker busy forever.

There is one more problem. Suppose the email service goes down for a minute and 10,000 jobs fail at the same moment. With plain backoff, all 10,000 retry at exactly second 2, then second 6, then second 14: the service comes back and is knocked over again. This is a **thundering herd**. The fix is **jitter**: wait a random time between 0 and the backoff instead of exactly the backoff. The retries spread out evenly. The in-memory queue skips jitter so the checks are predictable; the real worker in checkpoint 4 uses it.

**Checks:** with `base_delay=2`, a job that fails at second 0 is not ready at second 1 and is ready at second 2. `backoff(1)`, `backoff(3)` and `backoff(10)` are 2, 8 and 30 with `max_delay=30`. A job with `max_attempts=2` that fails twice is in `dead`, and after `retry_dead` it runs again as attempt 1.

## Checkpoint 3: workers that vanish

**Goal:** a job whose worker crashed goes back to the queue, and the crashed worker cannot finish it later.

A worker can die halfway through a job: the machine restarts, the process runs out of memory, someone deploys new code. The queue never hears `complete` or `fail`. If the job stayed `running` forever, it would never happen.

So a reserved job comes with a **lease**: the worker may hold it for `lease` seconds. Record `lease_until = now + lease`. At the start of each `reserve`, look at the running jobs, and treat any whose lease has run out as a failure with the error `lease expired`: retry it or bury it, exactly as in checkpoint 2. Amazon SQS calls this the **visibility timeout**. Scanning the running jobs is cheap because there are only as many as you have workers.

Now picture a worker that was not dead, only slow. Its lease ran out, the job went to a second worker, and then the first worker finishes and calls `complete`. Which result counts? This is why `reserve` returns the attempt number and `complete` and `fail` take it back. If the job's current attempt is not the one the caller holds, refuse. The slow worker gets `False` and knows its result was not recorded.

This has a consequence you should be able to explain in an interview. The slow worker may already have sent the email before it found out. A queue with leases gives **at-least-once delivery**: every job runs, but some may run twice. There is no cheap way to promise exactly once, because the worker can always crash after doing the work and before reporting it. So the work itself must be **idempotent**, safe to repeat. A payment job passes a payment ID that the payment provider uses to ignore duplicates; an email job records "welcome email sent to user 42" and checks it first.

> **Common mistake:** a lease shorter than the job. If resizing a video takes two minutes and the lease is 30 seconds, every video is processed by four workers. Set the lease well above the longest normal run, or let a worker extend its lease while it is still busy.

**Checks:** with `lease=10`, a job reserved at second 0 is not handed out again at second 5. At second 12 its lease has ended, and with the default backoff of 1 second it comes back at second 13 as attempt 2. The first worker's `complete` is refused and the second worker's is accepted.

## Checkpoint 4: survive restarts with several workers

**Goal:** jobs are stored on disk, and two worker processes share them without ever taking the same job.

An in-memory queue loses every job when the process stops. Real queues keep jobs in a database (or a broker such as RabbitMQ, Amazon SQS or Redis). Here you use SQLite, which comes with Python. Each job is a row, and every operation from the checkpoints becomes one `UPDATE`.

The important line is `claim`. Two workers must never get the same job, and the classic bug is to `SELECT` a ready job and then `UPDATE` it in a second statement: both workers can read the same row before either updates it. Instead, one statement finds the job and takes it, and `RETURNING` hands the row back. SQLite runs one write at a time, so this is safe. In PostgreSQL, the same idea is written `SELECT ... FOR UPDATE SKIP LOCKED`, which lets many workers claim different rows at the same moment.

```python
# worker.py: a durable job queue in SQLite with any number of worker processes
#   python3 worker.py add email "welcome asha" [idempotency-key]
#   python3 worker.py work A        (run a worker called A; Ctrl+C to stop)
#   python3 worker.py drain A       (work until nothing is ready or running)
#   python3 worker.py stats
import os
import random
import sqlite3
import sys
import time

DB, LEASE, BASE_DELAY, MAX_DELAY = "jobs.db", 30, 1, 60

def connect():
    db = sqlite3.connect(DB, timeout=10, isolation_level=None)   # autocommit: each statement is atomic
    db.execute("PRAGMA journal_mode=WAL")                         # readers do not block the writer
    db.execute("""CREATE TABLE IF NOT EXISTS jobs (
        id INTEGER PRIMARY KEY,
        kind TEXT NOT NULL,
        payload TEXT NOT NULL,
        idem_key TEXT UNIQUE,
        state TEXT NOT NULL DEFAULT 'ready',
        run_at REAL NOT NULL,
        attempts INTEGER NOT NULL DEFAULT 0,
        max_attempts INTEGER NOT NULL DEFAULT 3,
        lease_until REAL,
        last_error TEXT)""")
    db.execute("CREATE INDEX IF NOT EXISTS jobs_ready ON jobs(state, run_at)")
    return db

def add(db, kind, payload, key=None, delay=0):
    # a repeated idempotency key hits the UNIQUE index and is ignored
    db.execute("INSERT OR IGNORE INTO jobs(kind, payload, idem_key, run_at) VALUES (?, ?, ?, ?)",
               (kind, payload, key, time.time() + delay))

def claim(db, now):
    # jobs whose worker vanished: retry them, or bury them if they are out of attempts
    db.execute("""UPDATE jobs SET last_error = 'lease expired', run_at = ?,
                  state = CASE WHEN attempts >= max_attempts THEN 'dead' ELSE 'ready' END
                  WHERE state = 'running' AND lease_until <= ?""", (now, now))
    # one statement picks and takes a job, so two workers can never get the same one
    return db.execute("""UPDATE jobs SET state = 'running', attempts = attempts + 1, lease_until = ?
        WHERE id = (SELECT id FROM jobs WHERE state = 'ready' AND run_at <= ?
                    ORDER BY run_at, id LIMIT 1)
        RETURNING id, kind, payload, attempts, max_attempts""", (now + LEASE, now)).fetchone()

def finish(db, job_id, attempt):
    # the attempt check refuses a late worker whose lease already ran out
    cur = db.execute("UPDATE jobs SET state = 'done' WHERE id = ? AND attempts = ? AND state = 'running'",
                     (job_id, attempt))
    return cur.rowcount == 1

def failed(db, job_id, attempt, max_attempts, error):
    if attempt >= max_attempts:
        db.execute("UPDATE jobs SET state = 'dead', last_error = ? WHERE id = ? AND attempts = ?",
                   (error, job_id, attempt))
        return "dead"
    delay = random.uniform(0, min(MAX_DELAY, BASE_DELAY * 2 ** (attempt - 1)))   # full jitter
    db.execute("UPDATE jobs SET state = 'ready', run_at = ?, last_error = ? WHERE id = ? AND attempts = ?",
               (time.time() + delay, error, job_id, attempt))
    return f"retry in {delay:.1f}s"

def handle(kind, payload):
    """Your real work goes here. It must be safe to run twice for the same job."""
    if "boom" in payload:
        raise RuntimeError("always fails")
    if "flaky" in payload and random.random() < 0.5:
        raise RuntimeError("temporary error")
    time.sleep(0.05)

def work(name, drain=False):
    db = connect()
    while True:
        job = claim(db, time.time())
        if job is None:
            left = db.execute("SELECT COUNT(*) FROM jobs WHERE state IN ('ready', 'running')").fetchone()[0]
            if drain and left == 0:
                return
            time.sleep(0.2)
            continue
        job_id, kind, payload, attempt, max_attempts = job
        try:
            handle(kind, payload)
            ok = finish(db, job_id, attempt)
            print(f"{name} pid {os.getpid()}: job {job_id} {payload} attempt {attempt}: "
                  + ("done" if ok else "too late, someone else has it"), flush=True)
        except Exception as e:
            outcome = failed(db, job_id, attempt, max_attempts, str(e))
            print(f"{name}: job {job_id} {payload} attempt {attempt}: {e}, {outcome}", flush=True)

if __name__ == "__main__":
    cmd = sys.argv[1]
    if cmd == "add":
        add(connect(), sys.argv[2], sys.argv[3], sys.argv[4] if len(sys.argv) > 4 else None)
    elif cmd in ("work", "drain"):
        work(sys.argv[2], drain=cmd == "drain")
    elif cmd == "stats":
        for row in connect().execute("SELECT state, COUNT(*) FROM jobs GROUP BY state ORDER BY state"):
            print(*row)
        for row in connect().execute("SELECT id, payload, last_error FROM jobs WHERE state = 'dead'"):
            print("dead:", *row)
```

An expired lease in this version becomes ready at once rather than after a backoff, since the job has already waited a whole lease. `finish` and `failed` only change a row whose attempt number matches, which is the same late-worker guard as checkpoint 3, written as a `WHERE` clause.

Try it. Add 20 jobs, one with an idempotency key twice, one that fails half the time and one that always fails, then start two workers:

```bash
for i in $(seq 1 20); do python3 worker.py add email "user$i"; done
python3 worker.py add email "signup ravi" signup-ravi
python3 worker.py add email "signup ravi" signup-ravi
python3 worker.py add email "flaky one"
python3 worker.py add email "boom"
python3 worker.py drain A & python3 worker.py drain B & wait
python3 worker.py stats
```

You should see lines like these, with the two workers taking turns:

```text
A pid 6735: job 22 signup ravi attempt 1: done
A: job 24 boom attempt 1: always fails, retry in 0.6s
B: job 24 boom attempt 2: always fails, retry in 0.5s
A: job 24 boom attempt 3: always fails, dead
dead 1
done 22
dead: 24 boom always fails
```

**Checks:** `signup ravi` runs once. No job ID appears twice with `done`. `boom` shows three attempts on either worker and ends as dead. Stop a worker with Ctrl+C in the middle of a job and the other worker picks that job up once its lease runs out.

## Reference solution

The full logic from checkpoints 1 to 3, with a demo that walks through every case: a scheduled job, an idempotency key, a cancel, three failures, a crashed worker and a dead job brought back. All four versions print the same lines.

```python
import heapq

class Job:
    def __init__(self, id, kind, payload, run_at, max_attempts):
        self.id, self.kind, self.payload = id, kind, payload
        self.run_at, self.max_attempts = run_at, max_attempts
        self.attempts, self.state = 0, "ready"
        self.lease_until, self.error = 0, ""

class Lease:
    """What a worker gets back: a copy, so the queue can tell old attempts from new."""
    def __init__(self, job):
        self.id, self.kind, self.payload, self.attempt = job.id, job.kind, job.payload, job.attempts

class Queue:
    def __init__(self, lease=30, base_delay=1, max_delay=60):
        self.lease, self.base_delay, self.max_delay = lease, base_delay, max_delay
        self.jobs = {}                     # id -> Job
        self.keys = {}                     # idempotency key -> id
        self.ready = []                    # heap of (run_at, id); cancelled jobs leave stale entries
        self.running = set()
        self.dead = []
        self.next_id = 1

    def enqueue(self, kind, payload, now, max_attempts=3, key=None, delay=0):
        if key is not None and key in self.keys:
            return self.keys[key]          # same key: same job, nothing new
        job = Job(self.next_id, kind, payload, now + delay, max_attempts)
        self.next_id += 1
        self.jobs[job.id] = job
        if key is not None:
            self.keys[key] = job.id
        heapq.heappush(self.ready, (job.run_at, job.id))
        return job.id

    def cancel(self, id):
        job = self.jobs.get(id)
        if job is None or job.state != "ready":
            return False
        job.state = "cancelled"            # its heap entry is skipped later
        return True

    def backoff(self, attempts):
        return min(self.max_delay, self.base_delay * 2 ** (attempts - 1))

    def _retry_or_bury(self, job, now, error):
        job.error = error
        self.running.discard(job.id)
        if job.attempts >= job.max_attempts:
            job.state = "dead"
            self.dead.append(job.id)
        else:
            job.state = "ready"
            job.run_at = now + self.backoff(job.attempts)
            heapq.heappush(self.ready, (job.run_at, job.id))

    def reserve(self, now):
        for id in sorted(self.running):    # a lease that ran out means the worker vanished
            job = self.jobs[id]
            if job.lease_until <= now:
                self._retry_or_bury(job, now, "lease expired")
        while self.ready and self.ready[0][0] <= now:
            run_at, id = heapq.heappop(self.ready)
            job = self.jobs[id]
            if job.state != "ready":
                continue                   # stale entry: the job was cancelled
            job.state, job.attempts = "running", job.attempts + 1
            job.lease_until = now + self.lease
            self.running.add(id)
            return Lease(job)
        return None

    def _current(self, id, attempt):
        job = self.jobs.get(id)
        if job is None or job.state != "running" or job.attempts != attempt:
            return None                    # unknown, finished, or a newer attempt owns it
        return job

    def complete(self, id, attempt):
        job = self._current(id, attempt)
        if job is None:
            return False
        job.state = "done"
        self.running.discard(id)
        return True

    def fail(self, id, attempt, now, error):
        job = self._current(id, attempt)
        if job is None:
            return False
        self._retry_or_bury(job, now, error)
        return True

    def retry_dead(self, id, now):
        job = self.jobs.get(id)
        if job is None or job.state != "dead":
            return False
        self.dead.remove(id)
        job.state, job.attempts, job.run_at = "ready", 0, now
        heapq.heappush(self.ready, (now, id))
        return True

    def stats(self):
        names = ("ready", "running", "done", "dead", "cancelled")
        return ", ".join(f"{n} {sum(j.state == n for j in self.jobs.values())}" for n in names)

q = Queue(lease=10, base_delay=2, max_delay=30)
a = q.enqueue("email", "welcome asha", now=0)
b = q.enqueue("email", "welcome ravi", now=0, key="signup-ravi")
again = q.enqueue("email", "welcome ravi", now=1, key="signup-ravi")
c = q.enqueue("report", "weekly totals", now=0, delay=5)
d = q.enqueue("sms", "promo", now=0, delay=50)
print("ids:", a, b, again, c, d)
print("cancel promo:", q.cancel(d))

def take(now):
    lease = q.reserve(now)
    if lease is None:
        print(f"t={now}: nothing ready")
    else:
        print(f"t={now}: job {lease.id} {lease.kind} '{lease.payload}' attempt {lease.attempt}")
    return lease

j = take(0); q.complete(j.id, j.attempt)
j = take(0); q.fail(j.id, j.attempt, 0, "smtp timeout")      # retry at 0 + 2
take(1)
j = take(2); q.fail(j.id, j.attempt, 2, "smtp timeout")      # retry at 2 + 4
lost = take(5)                                               # this worker crashes
j = take(6); q.fail(j.id, j.attempt, 6, "smtp timeout")      # third failure: dead
print("dead jobs:", len(q.dead), "first:", q.dead[0], "error:", q.jobs[b].error)
take(16)                                                     # report's lease ended at 15
j = take(18)
print("late worker completes:", q.complete(lost.id, lost.attempt))
print("new worker completes:", q.complete(j.id, j.attempt))
print("error before retry:", q.jobs[c].error)
print("retry dead:", q.retry_dead(b, 20))
j = take(20); q.complete(j.id, j.attempt)
take(60)
print("stats:", q.stats())
```

```cpp
#include <algorithm>
#include <cstdio>
#include <functional>
#include <map>
#include <optional>
#include <queue>
#include <set>
#include <string>
#include <utility>
#include <vector>
using namespace std;

struct Job {
    int id; string kind, payload; long long runAt; int maxAttempts;
    int attempts = 0; string state = "ready"; long long leaseUntil = 0; string error;
};

struct Lease { int id; string kind, payload; int attempt; };

class Queue {
    long long lease, baseDelay, maxDelay;
    map<string, int> keys;                                // idempotency key -> id
    priority_queue<pair<long long, int>, vector<pair<long long, int>>,
                   greater<pair<long long, int>>> ready;  // stale entries for cancelled jobs
    set<int> running;
    int nextId = 1;

    void retryOrBury(Job& job, long long now, const string& error) {
        job.error = error;
        running.erase(job.id);
        if (job.attempts >= job.maxAttempts) {
            job.state = "dead";
            dead.push_back(job.id);
        } else {
            job.state = "ready";
            job.runAt = now + backoff(job.attempts);
            ready.push({job.runAt, job.id});
        }
    }

    Job* current(int id, int attempt) {
        auto it = jobs.find(id);
        if (it == jobs.end() || it->second.state != "running" || it->second.attempts != attempt)
            return nullptr;
        return &it->second;
    }

public:
    map<int, Job> jobs;
    vector<int> dead;

    Queue(long long lease, long long baseDelay, long long maxDelay)
        : lease(lease), baseDelay(baseDelay), maxDelay(maxDelay) {}

    int enqueue(const string& kind, const string& payload, long long now,
                int maxAttempts = 3, const string& key = "", long long delay = 0) {
        if (!key.empty() && keys.count(key)) return keys[key];
        Job job{nextId++, kind, payload, now + delay, maxAttempts};
        jobs[job.id] = job;
        if (!key.empty()) keys[key] = job.id;
        ready.push({job.runAt, job.id});
        return job.id;
    }

    bool cancel(int id) {
        auto it = jobs.find(id);
        if (it == jobs.end() || it->second.state != "ready") return false;
        it->second.state = "cancelled";
        return true;
    }

    long long backoff(int attempts) const {
        return min(maxDelay, baseDelay * (1LL << (attempts - 1)));
    }

    optional<Lease> reserve(long long now) {
        vector<int> ids(running.begin(), running.end());  // set iterates in order
        for (int id : ids) {
            Job& job = jobs[id];
            if (job.leaseUntil <= now) retryOrBury(job, now, "lease expired");
        }
        while (!ready.empty() && ready.top().first <= now) {
            int id = ready.top().second;
            ready.pop();
            Job& job = jobs[id];
            if (job.state != "ready") continue;          // stale entry
            job.state = "running";
            job.attempts += 1;
            job.leaseUntil = now + lease;
            running.insert(id);
            return Lease{id, job.kind, job.payload, job.attempts};
        }
        return nullopt;
    }

    bool complete(int id, int attempt) {
        Job* job = current(id, attempt);
        if (!job) return false;
        job->state = "done";
        running.erase(id);
        return true;
    }

    bool fail(int id, int attempt, long long now, const string& error) {
        Job* job = current(id, attempt);
        if (!job) return false;
        retryOrBury(*job, now, error);
        return true;
    }

    bool retryDead(int id, long long now) {
        auto it = jobs.find(id);
        if (it == jobs.end() || it->second.state != "dead") return false;
        dead.erase(find(dead.begin(), dead.end(), id));
        it->second.state = "ready";
        it->second.attempts = 0;
        it->second.runAt = now;
        ready.push({now, id});
        return true;
    }

    string stats() const {
        string out;
        for (string n : {"ready", "running", "done", "dead", "cancelled"}) {
            int count = 0;
            for (auto& [id, job] : jobs) count += job.state == n;
            if (!out.empty()) out += ", ";
            out += n + " " + to_string(count);
        }
        return out;
    }
};

Queue q(10, 2, 30);
const char* yes(bool v) { return v ? "True" : "False"; }

optional<Lease> take(long long now) {
    auto lease = q.reserve(now);
    if (!lease) printf("t=%lld: nothing ready\n", now);
    else printf("t=%lld: job %d %s '%s' attempt %d\n", now, lease->id, lease->kind.c_str(),
                lease->payload.c_str(), lease->attempt);
    return lease;
}

int main() {
    int a = q.enqueue("email", "welcome asha", 0);
    int b = q.enqueue("email", "welcome ravi", 0, 3, "signup-ravi");
    int again = q.enqueue("email", "welcome ravi", 1, 3, "signup-ravi");
    int c = q.enqueue("report", "weekly totals", 0, 3, "", 5);
    int d = q.enqueue("sms", "promo", 0, 3, "", 50);
    printf("ids: %d %d %d %d %d\n", a, b, again, c, d);
    printf("cancel promo: %s\n", yes(q.cancel(d)));

    auto j = take(0); q.complete(j->id, j->attempt);
    j = take(0); q.fail(j->id, j->attempt, 0, "smtp timeout");
    take(1);
    j = take(2); q.fail(j->id, j->attempt, 2, "smtp timeout");
    auto lost = take(5);
    j = take(6); q.fail(j->id, j->attempt, 6, "smtp timeout");
    printf("dead jobs: %zu first: %d error: %s\n", q.dead.size(), q.dead[0], q.jobs[b].error.c_str());
    take(16);
    j = take(18);
    printf("late worker completes: %s\n", yes(q.complete(lost->id, lost->attempt)));
    printf("new worker completes: %s\n", yes(q.complete(j->id, j->attempt)));
    printf("error before retry: %s\n", q.jobs[c].error.c_str());
    printf("retry dead: %s\n", yes(q.retryDead(b, 20)));
    j = take(20); q.complete(j->id, j->attempt);
    take(60);
    printf("stats: %s\n", q.stats().c_str());
}
```

```java
import java.util.*;

class Job {
    final int id; final String kind, payload; long runAt; final int maxAttempts;
    int attempts = 0; String state = "ready"; long leaseUntil = 0; String error = "";
    Job(int id, String kind, String payload, long runAt, int maxAttempts) {
        this.id = id; this.kind = kind; this.payload = payload;
        this.runAt = runAt; this.maxAttempts = maxAttempts;
    }
}

record Lease(int id, String kind, String payload, int attempt) {}

class JobQueue {
    private final long lease, baseDelay, maxDelay;
    final Map<Integer, Job> jobs = new HashMap<>();
    private final Map<String, Integer> keys = new HashMap<>();    // idempotency key -> id
    private final PriorityQueue<long[]> ready = new PriorityQueue<>(  // {runAt, id}; stale entries for cancelled jobs
        (x, y) -> x[0] != y[0] ? Long.compare(x[0], y[0]) : Long.compare(x[1], y[1]));
    private final TreeSet<Integer> running = new TreeSet<>();
    final List<Integer> dead = new ArrayList<>();
    private int nextId = 1;

    JobQueue(long lease, long baseDelay, long maxDelay) {
        this.lease = lease; this.baseDelay = baseDelay; this.maxDelay = maxDelay;
    }

    int enqueue(String kind, String payload, long now, int maxAttempts, String key, long delay) {
        if (key != null && keys.containsKey(key)) return keys.get(key);
        Job job = new Job(nextId++, kind, payload, now + delay, maxAttempts);
        jobs.put(job.id, job);
        if (key != null) keys.put(key, job.id);
        ready.add(new long[]{job.runAt, job.id});
        return job.id;
    }

    boolean cancel(int id) {
        Job job = jobs.get(id);
        if (job == null || !job.state.equals("ready")) return false;
        job.state = "cancelled";
        return true;
    }

    long backoff(int attempts) { return Math.min(maxDelay, baseDelay * (1L << (attempts - 1))); }

    private void retryOrBury(Job job, long now, String error) {
        job.error = error;
        running.remove(job.id);
        if (job.attempts >= job.maxAttempts) {
            job.state = "dead";
            dead.add(job.id);
        } else {
            job.state = "ready";
            job.runAt = now + backoff(job.attempts);
            ready.add(new long[]{job.runAt, job.id});
        }
    }

    Lease reserve(long now) {
        for (int id : new ArrayList<>(running)) {
            Job job = jobs.get(id);
            if (job.leaseUntil <= now) retryOrBury(job, now, "lease expired");
        }
        while (!ready.isEmpty() && ready.peek()[0] <= now) {
            Job job = jobs.get((int) ready.poll()[1]);
            if (!job.state.equals("ready")) continue;    // stale entry
            job.state = "running";
            job.attempts += 1;
            job.leaseUntil = now + lease;
            running.add(job.id);
            return new Lease(job.id, job.kind, job.payload, job.attempts);
        }
        return null;
    }

    private Job current(int id, int attempt) {
        Job job = jobs.get(id);
        if (job == null || !job.state.equals("running") || job.attempts != attempt) return null;
        return job;
    }

    boolean complete(int id, int attempt) {
        Job job = current(id, attempt);
        if (job == null) return false;
        job.state = "done";
        running.remove(id);
        return true;
    }

    boolean fail(int id, int attempt, long now, String error) {
        Job job = current(id, attempt);
        if (job == null) return false;
        retryOrBury(job, now, error);
        return true;
    }

    boolean retryDead(int id, long now) {
        Job job = jobs.get(id);
        if (job == null || !job.state.equals("dead")) return false;
        dead.remove(Integer.valueOf(id));
        job.state = "ready"; job.attempts = 0; job.runAt = now;
        ready.add(new long[]{now, id});
        return true;
    }

    String stats() {
        List<String> parts = new ArrayList<>();
        for (String n : List.of("ready", "running", "done", "dead", "cancelled")) {
            long count = jobs.values().stream().filter(j -> j.state.equals(n)).count();
            parts.add(n + " " + count);
        }
        return String.join(", ", parts);
    }
}

public class Main {
    static final JobQueue q = new JobQueue(10, 2, 30);
    static String yes(boolean v) { return v ? "True" : "False"; }

    static Lease take(long now) {
        Lease lease = q.reserve(now);
        if (lease == null) System.out.println("t=" + now + ": nothing ready");
        else System.out.println("t=" + now + ": job " + lease.id() + " " + lease.kind() + " '"
                                + lease.payload() + "' attempt " + lease.attempt());
        return lease;
    }

    public static void main(String[] args) {
        int a = q.enqueue("email", "welcome asha", 0, 3, null, 0);
        int b = q.enqueue("email", "welcome ravi", 0, 3, "signup-ravi", 0);
        int again = q.enqueue("email", "welcome ravi", 1, 3, "signup-ravi", 0);
        int c = q.enqueue("report", "weekly totals", 0, 3, null, 5);
        int d = q.enqueue("sms", "promo", 0, 3, null, 50);
        System.out.println("ids: " + a + " " + b + " " + again + " " + c + " " + d);
        System.out.println("cancel promo: " + yes(q.cancel(d)));

        Lease j = take(0); q.complete(j.id(), j.attempt());
        j = take(0); q.fail(j.id(), j.attempt(), 0, "smtp timeout");
        take(1);
        j = take(2); q.fail(j.id(), j.attempt(), 2, "smtp timeout");
        Lease lost = take(5);
        j = take(6); q.fail(j.id(), j.attempt(), 6, "smtp timeout");
        System.out.println("dead jobs: " + q.dead.size() + " first: " + q.dead.get(0)
                           + " error: " + q.jobs.get(b).error);
        take(16);
        j = take(18);
        System.out.println("late worker completes: " + yes(q.complete(lost.id(), lost.attempt())));
        System.out.println("new worker completes: " + yes(q.complete(j.id(), j.attempt())));
        System.out.println("error before retry: " + q.jobs.get(c).error);
        System.out.println("retry dead: " + yes(q.retryDead(b, 20)));
        j = take(20); q.complete(j.id(), j.attempt());
        take(60);
        System.out.println("stats: " + q.stats());
    }
}
```

```javascript
class MinHeap {                            // of [runAt, id] pairs
  constructor() { this.a = []; }
  get size() { return this.a.length; }
  top() { return this.a[0]; }
  less(x, y) { return x[0] < y[0] || (x[0] === y[0] && x[1] < y[1]); }
  push(v) {
    const a = this.a; a.push(v);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this.less(a[i], a[p])) break;
      [a[i], a[p]] = [a[p], a[i]]; i = p;
    }
  }
  pop() {
    const a = this.a, top = a[0], last = a.pop();
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < a.length && this.less(a[l], a[m])) m = l;
        if (r < a.length && this.less(a[r], a[m])) m = r;
        if (m === i) break;
        [a[i], a[m]] = [a[m], a[i]]; i = m;
      }
    }
    return top;
  }
}

class Queue {
  constructor({ lease = 30, baseDelay = 1, maxDelay = 60 } = {}) {
    Object.assign(this, { lease, baseDelay, maxDelay });
    this.jobs = new Map();                 // id -> job
    this.keys = new Map();                 // idempotency key -> id
    this.ready = new MinHeap();            // cancelled jobs leave stale entries
    this.running = new Set();
    this.dead = [];
    this.nextId = 1;
  }

  enqueue(kind, payload, now, { maxAttempts = 3, key = null, delay = 0 } = {}) {
    if (key !== null && this.keys.has(key)) return this.keys.get(key);
    const job = { id: this.nextId++, kind, payload, runAt: now + delay, maxAttempts,
                  attempts: 0, state: 'ready', leaseUntil: 0, error: '' };
    this.jobs.set(job.id, job);
    if (key !== null) this.keys.set(key, job.id);
    this.ready.push([job.runAt, job.id]);
    return job.id;
  }

  cancel(id) {
    const job = this.jobs.get(id);
    if (!job || job.state !== 'ready') return false;
    job.state = 'cancelled';
    return true;
  }

  backoff(attempts) { return Math.min(this.maxDelay, this.baseDelay * 2 ** (attempts - 1)); }

  retryOrBury(job, now, error) {
    job.error = error;
    this.running.delete(job.id);
    if (job.attempts >= job.maxAttempts) {
      job.state = 'dead';
      this.dead.push(job.id);
    } else {
      job.state = 'ready';
      job.runAt = now + this.backoff(job.attempts);
      this.ready.push([job.runAt, job.id]);
    }
  }

  reserve(now) {
    for (const id of [...this.running].sort((x, y) => x - y)) {
      const job = this.jobs.get(id);
      if (job.leaseUntil <= now) this.retryOrBury(job, now, 'lease expired');
    }
    while (this.ready.size && this.ready.top()[0] <= now) {
      const [, id] = this.ready.pop();
      const job = this.jobs.get(id);
      if (job.state !== 'ready') continue;           // stale entry
      job.state = 'running'; job.attempts += 1;
      job.leaseUntil = now + this.lease;
      this.running.add(id);
      return { id, kind: job.kind, payload: job.payload, attempt: job.attempts };
    }
    return null;
  }

  current(id, attempt) {
    const job = this.jobs.get(id);
    if (!job || job.state !== 'running' || job.attempts !== attempt) return null;
    return job;
  }

  complete(id, attempt) {
    const job = this.current(id, attempt);
    if (!job) return false;
    job.state = 'done';
    this.running.delete(id);
    return true;
  }

  fail(id, attempt, now, error) {
    const job = this.current(id, attempt);
    if (!job) return false;
    this.retryOrBury(job, now, error);
    return true;
  }

  retryDead(id, now) {
    const job = this.jobs.get(id);
    if (!job || job.state !== 'dead') return false;
    this.dead.splice(this.dead.indexOf(id), 1);
    Object.assign(job, { state: 'ready', attempts: 0, runAt: now });
    this.ready.push([now, id]);
    return true;
  }

  stats() {
    const all = [...this.jobs.values()];
    return ['ready', 'running', 'done', 'dead', 'cancelled']
      .map(n => `${n} ${all.filter(j => j.state === n).length}`).join(', ');
  }
}

const q = new Queue({ lease: 10, baseDelay: 2, maxDelay: 30 });
const a = q.enqueue('email', 'welcome asha', 0);
const b = q.enqueue('email', 'welcome ravi', 0, { key: 'signup-ravi' });
const again = q.enqueue('email', 'welcome ravi', 1, { key: 'signup-ravi' });
const c = q.enqueue('report', 'weekly totals', 0, { delay: 5 });
const d = q.enqueue('sms', 'promo', 0, { delay: 50 });
console.log('ids:', a, b, again, c, d);
const yes = v => (v ? 'True' : 'False');
console.log('cancel promo:', yes(q.cancel(d)));

function take(now) {
  const lease = q.reserve(now);
  if (lease === null) console.log(`t=${now}: nothing ready`);
  else console.log(`t=${now}: job ${lease.id} ${lease.kind} '${lease.payload}' attempt ${lease.attempt}`);
  return lease;
}

let j = take(0); q.complete(j.id, j.attempt);
j = take(0); q.fail(j.id, j.attempt, 0, 'smtp timeout');
take(1);
j = take(2); q.fail(j.id, j.attempt, 2, 'smtp timeout');
const lost = take(5);
j = take(6); q.fail(j.id, j.attempt, 6, 'smtp timeout');
console.log('dead jobs:', q.dead.length, 'first:', q.dead[0], 'error:', q.jobs.get(b).error);
take(16);
j = take(18);
console.log('late worker completes:', yes(q.complete(lost.id, lost.attempt)));
console.log('new worker completes:', yes(q.complete(j.id, j.attempt)));
console.log('error before retry:', q.jobs.get(c).error);
console.log('retry dead:', yes(q.retryDead(b, 20)));
j = take(20); q.complete(j.id, j.attempt);
take(60);
console.log('stats:', q.stats());
```

JavaScript has no built-in heap, so that version includes a small one. In Java the class is called `JobQueue` because `java.util.Queue` already exists.

## Stretch goals

- **Priorities.** Add a priority to each job and order the heap by `(priority, run_at, id)`, so password reset emails jump ahead of newsletters.
- **Lease extension.** Add `extend(id, attempt, now)` so a long job can keep its lease while it is still working, often called a heartbeat.
- **Recurring jobs.** Add `every(kind, payload, seconds)` that enqueues the next run each time one completes, and make sure a slow run does not create two copies.
- **A web dashboard.** Serve counts by state and the dead letter list with its errors, with a button that calls `retry_dead`.
- **Postgres.** Port `claim` to PostgreSQL with `FOR UPDATE SKIP LOCKED` and run ten workers.

## Interview questions

**Q:** Why put work in a queue instead of doing it in the web request?

The user gets an answer straight away instead of waiting for slow work. The work survives a crash because it is stored, failures are retried without the user resending anything, and you can add workers when the queue grows without touching the web servers. A burst of sign-ups simply makes the queue longer for a while instead of overloading the email service.

**Q:** What does at-least-once delivery mean, and how do you live with it?

Every job runs, but some may run more than once. A worker can do the work and then crash before reporting success, and its lease runs out, so another worker repeats it. Exactly once is not possible in general, so I make the handlers idempotent: they carry an ID that the downstream service uses to ignore duplicates, or they record that the work was done and check that first.

**Q:** What is a visibility timeout or lease, and how do you choose its length?

When a worker takes a job, the job is hidden from other workers for the lease time. If the worker does not finish or fail it in time, the job becomes visible again so a crashed worker does not lose it. It should be comfortably longer than the slowest normal run, otherwise healthy jobs are run twice. For long jobs the worker extends the lease while it works.

**Q:** Why use exponential backoff with jitter for retries?

Backoff stops retries from hammering a service that is already failing, by doubling the wait each time up to a cap. Jitter randomises each wait, so thousands of jobs that failed at the same moment do not all retry at the same moment and knock the service over again when it recovers.

**Q:** What is a dead letter queue for?

It holds jobs that failed their maximum number of attempts, with the last error. That stops poison messages from retrying forever and using up workers, and keeps the jobs so someone can look at why they failed, fix the cause and replay them.

**Q:** How do several workers avoid taking the same job from a database table?

The claim must be a single atomic step. In SQLite I use one `UPDATE` with a subquery and `RETURNING`. In PostgreSQL, `SELECT ... FOR UPDATE SKIP LOCKED` locks the chosen row and makes other workers skip it rather than wait. A separate select and then update lets two workers read the same row first, which is the bug to avoid.

## Further reading

- [Exponential backoff and jitter on the AWS Architecture Blog](https://aws.amazon.com/blogs/architecture/exponential-backoff-and-jitter/): why full jitter spreads retries best.
- [Amazon SQS visibility timeout](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-visibility-timeout.html): the lease idea in a real queue service.
- [Amazon SQS dead-letter queues](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-dead-letter-queues.html): how a managed queue handles poison messages.
- [SQLite RETURNING clause](https://www.sqlite.org/lang_returning.html): getting the claimed row back from the same statement.
- [PostgreSQL SELECT locking clauses](https://www.postgresql.org/docs/current/sql-select.html#SQL-FOR-UPDATE-SHARE): FOR UPDATE and SKIP LOCKED.
- [Python heapq](https://docs.python.org/3/library/heapq.html): the min-heap used for run times.
