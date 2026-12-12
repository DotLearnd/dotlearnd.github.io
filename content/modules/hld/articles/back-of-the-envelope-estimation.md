---
title: Back-of-the-envelope estimation
summary: How to size a system in a design interview - the numbers worth memorising, turning daily users into requests per second, peak factors, storage and bandwidth maths, cache and server counts, a full worked example, and the mistakes that make estimates useless.
level: intermediate
minutes: 15
---
Early in most system design interviews, the interviewer asks "how big is this?" A quick, reasoned estimate shows whether you need one database or a hundred, whether data fits in memory, and where the bottleneck will be. Nobody expects exact numbers. They expect clear assumptions, simple arithmetic you can say out loud, and conclusions that change your design. This lesson gives you the numbers, the method and a full worked example.

## Numbers worth knowing

**Time and scale**

- One day has 86,400 seconds. Round to about 100,000 (10^5) for quick maths.
- One million requests a day is roughly 12 requests per second on average.
- One billion requests a day is roughly 12,000 requests per second.
- A month is roughly 2.5 million seconds; a year roughly 30 million.

**Data sizes**

- A character in ASCII is 1 byte; a typical UTF-8 character in English text is 1 byte too.
- A UUID is 16 bytes as binary, 36 as text.
- A typical tweet-sized text post with metadata might be about 1 KB.
- A compressed photo for the web is often a few hundred KB to a few MB; a minute of HD video is tens of MB.
- Powers of two: 2^10 ≈ a thousand (KB), 2^20 ≈ a million (MB), 2^30 ≈ a billion (GB), 2^40 ≈ a trillion (TB).

**Latency (orders of magnitude)**

- Reading from main memory: around 100 nanoseconds.
- Reading 1 MB sequentially from memory: a few microseconds to tens of microseconds.
- A random read from an SSD: tens to around a hundred microseconds.
- A round trip within one data centre: around half a millisecond.
- A round trip between continents: around 100 to 150 milliseconds.

The exact values change with hardware, so remember the ratios: memory is far faster than SSD, SSD is far faster than a network hop across the world. The interactive latency chart in the further reading shows how these numbers have shifted over the years.

## The method

1. **State assumptions** about users and behaviour, and write them down.
2. **Compute traffic:** requests per second, average and peak, split into reads and writes.
3. **Compute storage:** per item, per day, per year, including replication.
4. **Compute bandwidth:** bytes in and out per second.
5. **Compute resources:** servers, cache memory, database shards.
6. **Say what it means for the design.**

Round aggressively. 86,400 becomes 100,000; 3.7 becomes 4. Say "roughly" and keep going. An interviewer cares more about the step from numbers to decisions than about the third significant figure.

## From users to requests per second

```text
daily active users (DAU) = 10 million
each user views 20 pages a day  -> 200 million reads a day
each user posts 0.5 times a day ->   5 million writes a day

average reads per second  = 200,000,000 / 100,000 ≈ 2,000
average writes per second =   5,000,000 / 100,000 ≈ 50
peak (assume 3x average)  ≈ 6,000 reads/s and 150 writes/s
```

Traffic is not flat across the day. A peak factor of two to five is a reasonable assumption for consumer apps; events like sales or live sports can be far spikier. Say which you assume.

The read-to-write ratio (here 40:1) is one of the most useful outputs. A read-heavy system points towards caching, read replicas and CDNs. A write-heavy system points towards partitioning, queues and storage that handles many writes.

## Storage

```text
5 million posts a day x 1 KB          = 5 GB a day of post data
5 GB x 365                            ≈ 1.8 TB a year
x 3 replicas                          ≈ 5.5 TB a year
media: 10% of posts have a 500 KB image
  = 500,000 x 500 KB                  = 250 GB a day ≈ 90 TB a year before replication
```

The conclusion: text metadata fits comfortably in a sharded database or even a large single one for a while; media must go to object storage behind a CDN. Also consider indexes (often a sizeable fraction of table size), backups and how long data is kept.

## Bandwidth

```text
reads: 6,000 peak/s x 10 KB per page response ≈ 60 MB/s ≈ 480 Mbit/s
images served: if each page loads 5 images of 200 KB via CDN
  = 6,000 x 5 x 200 KB ≈ 6 GB/s at peak -> must be served by a CDN, not your origin
```

## Servers and caches

If one application server handles roughly 1,000 to 2,000 simple requests per second (an assumption; measure in real life), 6,000 peak reads need perhaps 4 to 6 servers, plus spares for failures and deploys, so plan for around 10.

For a cache, apply the 80/20 idea: a small share of items gets most of the reads. If you cache the hottest 20% of one day's read results:

```text
200 million reads a day x 10 KB = 2 TB a day of responses
20% of that ≈ 400 GB -> a cluster of cache nodes, not one machine
```

Often you cache smaller objects (the post, not the whole page), which shrinks this a lot. That is a good point to raise: estimates help you choose what to cache.

## Worked example: a URL shortener

Assumptions: 100 million new short links a month; reads are 100 times writes; links kept for 5 years; each record is about 500 bytes.

```text
writes: 100,000,000 / 2,500,000 s ≈ 40 per second
reads:  40 x 100                   ≈ 4,000 per second (peak maybe 10,000+)
records over 5 years: 100 M x 12 x 5 = 6 billion
storage: 6 billion x 500 B          = 3 TB (before replication)
key space: base62 with 7 characters = 62^7 ≈ 3.5 trillion keys, plenty for 6 billion
cache: hottest 20% of a day's reads ≈ 0.2 x 4,000 x 100,000 x 500 B ≈ 40 GB
```

Design conclusions: writes are light, reads are heavy and cacheable, 3 TB fits a few sharded database nodes, 7-character base62 keys are enough, and a cache of tens of GB catches most redirects.

## Common mistakes

- **Unit slips:** mixing bits and bytes (network speeds are often in bits), or KB and KiB. Write units on every line.
- **Forgetting the peak:** designing for the average fails at the busiest hour.
- **Forgetting replication and indexes** in storage estimates.
- **False precision:** "7,349 servers" suggests a certainty you do not have.
- **Never using the result:** every estimate should lead to a design decision, such as "so we need a CDN" or "so this fits in memory".
- **Spending ten minutes on maths:** in a 45-minute interview, aim for about five.

## Interview questions

1. **Convert 50 million requests a day to requests per second.** About 50,000,000 / 100,000 ≈ 500 on average; state a peak factor, for example 3x ≈ 1,500.
2. **How much storage do 2 million 2 KB records a day need for 3 years with 3 replicas?** 4 GB a day × ~1,100 days ≈ 4.4 TB, × 3 ≈ 13 TB.
3. **Why does the read-to-write ratio matter?** It points to caching and replicas for read-heavy systems, and to partitioning and queues for write-heavy ones.
4. **How many characters of base62 do you need for 10 billion short URLs?** 62^6 ≈ 57 billion, so 6 characters is enough; 7 leaves room to grow.
5. **Which is faster: a read from memory or a round trip across continents, and by roughly how much?** Memory, by about six orders of magnitude (around 100 ns versus about 100 ms).
6. **Your estimate says 2 TB of hot data. What does that change?** It will not fit in one cache node; shard the cache or cache smaller objects.

## Further reading

- [Interactive latency numbers by year](https://colin-scott.github.io/personal_website/research/interactive_latency.html) - how memory, disk and network latencies compare.
- [The System Design Primer](https://github.com/donnemartin/system-design-primer) - includes estimation practice and powers-of-two tables.
