---
title: Generating unique IDs at scale
summary: Why auto-increment breaks once you shard, and how UUIDs, ticket servers, range allocation and Snowflake-style IDs trade off size, ordering and coordination.
level: intermediate
minutes: 11
---
Every order, message and tweet needs an ID. On one database, `AUTO_INCREMENT` hands them out and you never think about it. Split the data across 50 shards and run hundreds of app servers, and suddenly "give me the next number" is a hard distributed systems problem. After this lesson you will be able to list the requirements for an ID scheme, compare the main approaches, and design a Snowflake-style generator on a whiteboard.

## What do we need from an ID?

Ask these questions first, in the interview too:

1. **Unique** across every server and shard. Non-negotiable.
2. **Size**: does it fit in a 64-bit integer? Smaller IDs make smaller indexes and faster joins.
3. **Sortable by time**? If IDs roughly follow creation order, "latest 20 messages" is just `ORDER BY id DESC LIMIT 20`, and B-tree inserts land at the end of the index instead of all over it.
4. **Generated without coordination**? Every network call to an ID service adds latency and a possible failure.
5. **Hard to guess**? Public IDs like `/orders/1001` invite people to try `/orders/1002`.
6. **Throughput**: thousands or millions per second?

No scheme wins on all six. You pick by which matter most.

## Option 1: database auto-increment

Fine on one database. With sharding it breaks: shard A and shard B would both hand out 1, 2, 3.

A classic patch: give each shard a different starting point and a step equal to the number of shards. With 4 shards, shard 1 uses 1, 5, 9, shard 2 uses 2, 6, 10, and so on. It works until you add a fifth shard and the pattern no longer fits. IDs also leak your volume: a competitor who places an order today and next week can estimate how many you sold.

## Option 2: UUIDs

A UUID is 128 bits. Version 4 is random: 122 random bits, so the chance of two colliding is negligible even across billions of IDs. Any server can make one with no coordination.

Downsides:

- **Twice the size** of a 64-bit integer, which grows every index and foreign key.
- **Random order**: inserts scatter across the B-tree, causing page splits and poor cache use. At high write rates this hurts.
- Not sortable by time.

**UUID version 7** fixes the ordering problem: the first 48 bits are a millisecond timestamp, the rest random. It is still 128 bits but inserts land near the end of the index and IDs sort by creation time. If you want UUIDs, say v7.

## Option 3: a ticket server

Run one dedicated database whose only job is handing out numbers from an auto-increment table. Every app server asks it for an ID.

Simple, compact and ordered. But it is a single point of failure and a network hop on every insert. Running two ticket servers, one giving odd numbers and one even, adds redundancy at the cost of strict ordering.

## Option 4: range allocation

Instead of asking for one ID at a time, each app server asks a coordinator for a **block**, say 1,000 IDs. The coordinator records "server 7 has 50,001 to 51,000" in a strongly consistent store such as ZooKeeper, etcd or a database row with a transaction. The server then hands out IDs from memory until the block runs out.

```seq
title: Range allocation
actors: App server, Coordinator
App server -> Coordinator: give me a block
Coordinator -> Coordinator: next_start = 51001 (atomic update)
Coordinator --> App server: 50001 to 51000
App server -> App server: hand out 50001, 50002, ... from memory
note: Only one network call per 1,000 IDs. If the server crashes, its unused IDs are skipped, which is fine.
```

This is how many URL shorteners get collision-free counters. IDs are compact and roughly ordered, though IDs from different servers interleave out of time order.

## Option 5: Snowflake IDs

Twitter's Snowflake design packs a timestamp, a machine number and a counter into one 64-bit integer. No coordination is needed per ID.

| Bits | Field | Meaning |
|---|---|---|
| 1 | Sign | Always 0, so the number is positive |
| 41 | Timestamp | Milliseconds since a custom epoch; about 69 years of range |
| 10 | Machine ID | Up to 1,024 generators |
| 12 | Sequence | Up to 4,096 IDs per millisecond per machine |

That is over 4 million IDs per second per machine, all sortable by time, all fitting in a `BIGINT`.

```python
import time, threading

class Snowflake:
    EPOCH = 1735689600000  # 2025-01-01 in ms

    def __init__(self, machine_id):
        assert 0 <= machine_id < 1024
        self.machine = machine_id
        self.seq = 0
        self.last = -1
        self.lock = threading.Lock()

    def next_id(self):
        with self.lock:
            now = int(time.time() * 1000)
            if now < self.last:
                raise RuntimeError("clock moved backwards")
            if now == self.last:
                self.seq = (self.seq + 1) & 4095
                if self.seq == 0:          # used up this millisecond
                    while now <= self.last:
                        now = int(time.time() * 1000)
            else:
                self.seq = 0
            self.last = now
            return ((now - self.EPOCH) << 22) | (self.machine << 12) | self.seq
```

```cpp
#include <chrono>
#include <cstdint>
#include <mutex>
#include <stdexcept>

class Snowflake {
    static constexpr int64_t EPOCH = 1735689600000LL;
    int64_t machine, seq = 0, last = -1;
    std::mutex m;
    static int64_t nowMs() {
        using namespace std::chrono;
        return duration_cast<milliseconds>(system_clock::now().time_since_epoch()).count();
    }
public:
    explicit Snowflake(int64_t id) : machine(id) {}
    int64_t next() {
        std::lock_guard<std::mutex> g(m);
        int64_t now = nowMs();
        if (now < last) throw std::runtime_error("clock moved backwards");
        if (now == last) {
            seq = (seq + 1) & 4095;
            if (seq == 0) while ((now = nowMs()) <= last) {}
        } else seq = 0;
        last = now;
        return ((now - EPOCH) << 22) | (machine << 12) | seq;
    }
};
```

```java
public class Snowflake {
    private static final long EPOCH = 1735689600000L;
    private final long machine;
    private long seq = 0, last = -1;

    public Snowflake(long machine) { this.machine = machine; }

    public synchronized long next() {
        long now = System.currentTimeMillis();
        if (now < last) throw new IllegalStateException("clock moved backwards");
        if (now == last) {
            seq = (seq + 1) & 4095;
            if (seq == 0) while ((now = System.currentTimeMillis()) <= last) {}
        } else seq = 0;
        last = now;
        return ((now - EPOCH) << 22) | (machine << 12) | seq;
    }
}
```

```javascript
class Snowflake {
  static EPOCH = 1735689600000n;
  constructor(machine) { this.machine = BigInt(machine); this.seq = 0n; this.last = -1n; }
  next() {
    let now = BigInt(Date.now());
    if (now < this.last) throw new Error('clock moved backwards');
    if (now === this.last) {
      this.seq = (this.seq + 1n) & 4095n;
      if (this.seq === 0n) while ((now = BigInt(Date.now())) <= this.last) {}
    } else this.seq = 0n;
    this.last = now;
    return ((now - Snowflake.EPOCH) << 22n) | (this.machine << 12n) | this.seq;
  }
}
```

### The two hard parts

**Assigning machine IDs.** Two generators with the same machine ID will produce duplicates. Hand IDs out from a coordination service such as ZooKeeper when a node starts, or derive them from a stable source like a Kubernetes StatefulSet ordinal.

**Clocks going backwards.** NTP can step a server's clock back. If the generator keeps going, it may repeat timestamps and produce duplicates. The safe responses are to refuse to generate (as above) until the clock catches up, or to wait out short drifts and alert on long ones.

> **Common mistake:** Saying Snowflake IDs are strictly ordered. They are only roughly ordered across machines, because each machine's clock is slightly different. Within one machine they increase.

## Choosing

| Scheme | Size | Time-sortable | Coordination | Guessable |
|---|---|---|---|---|
| Auto-increment | 64-bit | Yes | Single database | Very |
| UUID v4 | 128-bit | No | None | No |
| UUID v7 | 128-bit | Yes | None | Hard |
| Ticket server | 64-bit | Yes | Every ID | Very |
| Range allocation | 64-bit | Roughly | Per block | Fairly |
| Snowflake | 64-bit | Roughly | At startup | Somewhat |

Good defaults to say aloud: Snowflake for high-volume internal IDs like messages and posts; UUID v7 when you want zero setup; and never expose sequential IDs publicly where guessing would matter. You can always keep an internal numeric ID and show users a random public token.

## Interview questions

**Q:** Why not use auto-increment once the database is sharded?

Each shard would generate the same numbers. Offsets and steps per shard work but make adding shards awkward, and sequential IDs reveal business volume and are easy to guess.

**Q:** Explain the Snowflake ID layout.

A 64-bit integer: 1 sign bit, 41 bits of milliseconds since a custom epoch, 10 bits of machine ID and 12 bits of per-millisecond sequence. That gives time-sortable IDs, up to 1,024 machines and 4,096 IDs per millisecond per machine, with no coordination per ID.

**Q:** What happens if a server's clock goes backwards?

The generator could reuse timestamps and create duplicates. It should detect that the current time is below the last timestamp used and refuse or wait until the clock passes it, and alert if the gap is large.

**Q:** UUIDs or Snowflake?

UUIDs need no setup but are 128 bits, and v4 ones insert randomly into indexes. Snowflake IDs are half the size and time-sortable but need machine ID assignment and clock care. For high write volume I would pick Snowflake or UUID v7.

**Q:** Why does ID ordering affect database performance?

B-tree indexes stay compact when new keys go at the end. Random IDs land all over the tree, causing page splits and evicting hot pages from memory, which slows inserts at scale.

## Further reading

- [Snowflake source and design notes (Twitter, GitHub)](https://github.com/twitter-archive/snowflake)
- [RFC 9562: Universally Unique IDentifiers, including UUID version 7](https://www.rfc-editor.org/rfc/rfc9562)
- [The System Design Primer (GitHub)](https://github.com/donnemartin/system-design-primer)
