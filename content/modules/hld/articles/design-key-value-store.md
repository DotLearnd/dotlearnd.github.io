---
title: Design a distributed key-value store
summary: A walkthrough of a Dynamo-style store - partitioning with consistent hashing, replication, quorum reads and writes, the CAP trade-off, versioning and conflicts, failure detection, and the LSM-tree storage engine.
level: advanced
minutes: 15
---
"Design a key-value store like DynamoDB or Cassandra" is the classic question that gathers many distributed systems ideas into one design: partitioning, replication, consistency choices, conflict handling and failure recovery. You have met several of these pieces already. This lesson puts them together into one system and shows how the choices interact.

## Step 1: Requirements

The API is tiny:

- `put(key, value)`
- `get(key)`

Values are small (under, say, 1 MB). The hard requirements are non-functional:

- **Scale**: billions of keys, hundreds of terabytes, across hundreds of nodes; add nodes without downtime.
- **High availability**: reads and writes keep working when nodes or even a data centre fail.
- **Low latency**: single-digit milliseconds at the 99th percentile.
- **Tunable consistency**: some callers need fresh reads, others prefer availability.

## Step 2: CAP and the choice we make

In a distributed system, network partitions happen: some nodes cannot reach others. The CAP theorem says that during a partition you must choose between:

- **Consistency (C)**: every read sees the latest write, or the system returns an error.
- **Availability (A)**: every request gets a non-error response, possibly with older data.

A shopping cart, a session store or a "last seen" timestamp should stay writable during a partition: that is an **AP** design, like Amazon's Dynamo and Cassandra. A bank balance would choose **CP**. We will build an AP-leaning store with tunable consistency, and say so explicitly.

## Step 3: Partitioning with consistent hashing

One machine cannot hold everything. Split keys across nodes with **consistent hashing**:

- Hash each node onto a ring of positions, many times each (**virtual nodes**), so load spreads evenly and a big machine can take more positions.
- Hash each key onto the same ring; the key belongs to the first node clockwise.
- Adding a node takes over only the keys between it and its predecessor on the ring, roughly 1/N of the data, instead of reshuffling everything as `hash(key) % N` would.

## Step 4: Replication

Each key is stored on **N** nodes, typically N = 3: the owner and the next distinct physical nodes clockwise. This list is the key's **preference list**. Place replicas in different racks or availability zones so a single rack failure cannot lose all copies.

```flow
title: Key placement and replicas on the ring
Key for user 42 -> Node A: owner (first clockwise)
Node A -> Node B: replica 2
Node B -> Node C: replica 3
note: Nodes A, B and C sit in three different availability zones.
```

Any node can accept a request and act as the **coordinator** for that key, forwarding to the replicas. There is no single leader, which removes a single point of failure and a bottleneck.

## Step 5: Quorums

With N replicas, the coordinator waits for:

- **W** acknowledgements before a write counts as successful.
- **R** responses before returning a read.

If **R + W > N**, every read set overlaps every write set in at least one replica, so a read sees the latest successful write (given no failures that break the overlap). Common settings with N = 3:

| R | W | Effect |
|---|---|---|
| 2 | 2 | Balanced: overlapping reads and writes, tolerates one slow or failed node |
| 1 | 3 | Fast reads, slow writes that need every replica |
| 3 | 1 | Fast writes, slow reads |
| 1 | 1 | Fastest and most available; reads may be stale (eventual consistency) |

Letting callers choose R and W per request is what "tunable consistency" means. Cassandra exposes this as consistency levels like `ONE`, `QUORUM` and `ALL`.

## Step 6: Versioning and conflicts

In an AP system, two clients can update the same key on different replicas during a partition. When the partition heals, which value wins?

**Last write wins (LWW)**: attach a timestamp; keep the newest. Simple and widely used (Cassandra does this per column). The risk: clocks differ, so a "newer" write can lose to an older one, and concurrent updates silently drop one side.

**Vector clocks**: each value carries a list of (node, counter) pairs. Comparing two versions tells you whether one descends from the other or whether they are **concurrent**. Concurrent versions are kept as **siblings** and returned to the client, which merges them. Amazon's classic example: two shopping cart versions are merged by taking the union of items.

```seq
title: Concurrent writes detected with vector clocks
actors: Client 1, Node A, Node B, Client 2
Client 1 -> Node A: put cart = [book]  clock {A:1}
note: A network partition separates A and B.
Client 1 -> Node A: put cart = [book, pen]  clock {A:2}
Client 2 -> Node B: put cart = [book, mug]  clock {A:1, B:1}
note: Neither clock descends from the other, so both versions are kept.
Client 2 -> Node B: get cart after healing
Node B --> Client 2: two siblings; merged to [book, pen, mug]
```

In interviews, describe LWW as the simple default and vector clocks (or CRDTs, data types that merge automatically) for data where losing an update is unacceptable.

## Step 7: Handling failures

### Temporary failures: sloppy quorum and hinted handoff

If replica C is down when a write arrives, the coordinator writes to the next healthy node D instead, with a **hint**: "this belongs to C". When C returns, D hands the data over. Writes keep succeeding during short outages. This is called a **sloppy quorum**.

### Permanent failures and drift: anti-entropy

Replicas can drift because of missed writes. Nodes periodically compare their data with replicas using **Merkle trees**: trees of hashes over key ranges. If two nodes' root hashes match, the range is identical; if not, they compare child hashes and walk down to find exactly which keys differ, exchanging only those. This keeps comparison traffic tiny.

**Read repair** also helps: when a quorum read sees one replica return an older version, the coordinator writes the newest version back to it.

### Detecting failures: gossip

Nodes learn about each other with a **gossip protocol**: every second, each node exchanges membership and heartbeat information with a few random others. News spreads through the cluster in a few rounds without a central coordinator. A node whose heartbeat stops increasing for long enough is marked down.

## Step 8: The storage engine on each node

Each node stores its keys on local disk. Write-heavy key-value stores usually use an **LSM tree** (log-structured merge tree):

1. A write is appended to a **commit log** on disk (for durability) and inserted into an in-memory sorted table, the **memtable**.
2. When the memtable fills, it is written to disk as an immutable sorted file, an **SSTable**.
3. Reads check the memtable, then SSTables from newest to oldest. A **Bloom filter** per SSTable skips files that definitely do not contain the key.
4. **Compaction** merges SSTables in the background, dropping overwritten values and deleted keys (marked with **tombstones**).

```flow
title: LSM-tree write and read path
Write -> Commit log: append (durable)
Write -> Memtable: insert in memory
Memtable -> SSTable files: flush when full
Read -> Memtable: check first
Read -> SSTable files: newest to oldest, Bloom filters skip most
note: Background compaction merges SSTables and removes old versions.
```

LSM trees turn random writes into sequential disk writes, which is why they handle heavy write loads well. B-tree engines suit read-heavy workloads with frequent in-place updates.

## Step 9: Putting it together

- Clients send requests to any node or a client library that knows the ring.
- The coordinator finds the preference list, sends to N replicas, waits for W or R.
- Failures are masked by sloppy quorum and hinted handoff; drift fixed by read repair and Merkle-tree anti-entropy.
- Membership spreads by gossip; partitions move gradually as nodes join or leave.
- Each node runs an LSM-tree engine.

## Interview questions

**Q:** How do you partition data across nodes?

Consistent hashing with virtual nodes: keys and nodes hash onto a ring, each key belongs to the next node clockwise, and adding or removing a node moves only about 1/N of keys. Virtual nodes even out the load.

**Q:** What does R + W > N guarantee?

The set of replicas read always overlaps the set written, so a read includes at least one replica with the latest successful write. With N = 3, R = 2 and W = 2 is the usual balanced choice.

**Q:** How do you resolve conflicting writes?

Last write wins with timestamps is simplest but can lose concurrent updates and depends on clocks. Vector clocks detect truly concurrent versions and keep them as siblings for the client or a merge function, such as a union for shopping carts.

**Q:** What happens when a replica is down during a write?

With a sloppy quorum, the write goes to another healthy node with a hint naming the intended replica, and is handed back when it recovers. Read repair and Merkle-tree anti-entropy fix any remaining differences.

**Q:** Why use Merkle trees for anti-entropy?

They let two replicas compare large key ranges by exchanging hashes, walking down only the branches that differ. That finds the exact differing keys while sending very little data.

**Q:** Why do many key-value stores use LSM trees?

They turn writes into sequential appends and in-memory inserts, flushing sorted files later, which gives very high write throughput. Bloom filters and compaction keep reads reasonably fast.

## Further reading

- [Dynamo: Amazon's Highly Available Key-value Store (paper, All Things Distributed)](https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf)
- [Apache Cassandra architecture overview](https://cassandra.apache.org/doc/latest/cassandra/architecture/overview.html)
- [Designing Data-Intensive Applications resources (Martin Kleppmann)](https://dataintensive.net/)
