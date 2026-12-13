---
title: Design a web crawler
summary: A walkthrough of a crawler that fetches billions of pages - the URL frontier, politeness per host, DNS and fetching, deduplicating URLs and content with Bloom filters and fingerprints, and avoiding traps.
level: advanced
minutes: 14
---
Search engines, price trackers, archive services and AI training pipelines all start with a crawler: a system that downloads web pages, finds links in them, and downloads those too. The idea fits in a loop of ten lines. Doing it for billions of pages without hammering any website, re-downloading the same thing twice, or getting stuck forever is what makes it a strong interview question. After this lesson you will be able to design one and explain each part's trade-offs.

## The core loop

```python
from collections import deque

def crawl(seeds, fetch, extract_links, limit):
    frontier, seen = deque(seeds), set(seeds)
    while frontier and len(seen) < limit:
        url = frontier.popleft()
        page = fetch(url)
        for link in extract_links(page, base=url):
            if link not in seen:
                seen.add(link)
                frontier.append(link)
```

```cpp
#include <deque>
#include <string>
#include <unordered_set>
#include <vector>
using namespace std;

template <typename Fetch, typename Extract>
void crawl(vector<string> seeds, Fetch fetch, Extract extract, size_t limit) {
    deque<string> frontier(seeds.begin(), seeds.end());
    unordered_set<string> seen(seeds.begin(), seeds.end());
    while (!frontier.empty() && seen.size() < limit) {
        string url = frontier.front(); frontier.pop_front();
        auto page = fetch(url);
        for (auto& link : extract(page, url))
            if (seen.insert(link).second) frontier.push_back(link);
    }
}
```

```java
import java.util.*;
import java.util.function.*;

static void crawl(List<String> seeds, Function<String, String> fetch,
                  BiFunction<String, String, List<String>> extract, int limit) {
    Deque<String> frontier = new ArrayDeque<>(seeds);
    Set<String> seen = new HashSet<>(seeds);
    while (!frontier.isEmpty() && seen.size() < limit) {
        String url = frontier.poll();
        String page = fetch.apply(url);
        for (String link : extract.apply(page, url))
            if (seen.add(link)) frontier.add(link);
    }
}
```

```javascript
async function crawl(seeds, fetchPage, extractLinks, limit) {
  const frontier = [...seeds];
  const seen = new Set(seeds);
  while (frontier.length && seen.size < limit) {
    const url = frontier.shift();
    const page = await fetchPage(url);
    for (const link of extractLinks(page, url)) {
      if (!seen.has(link)) { seen.add(link); frontier.push(link); }
    }
  }
}
```

This is breadth-first search over the web graph. Everything else in the design is about making this loop fast, polite and robust at scale.

## Step 1: Requirements

- **Purpose**: say, building a search index. We store page HTML for later processing.
- **Scale**: 1 billion pages per month.
- **Politeness**: never overload a website; obey `robots.txt`.
- **Freshness**: re-crawl pages that change often (news) more than pages that rarely change.
- **Robustness**: survive bad HTML, slow servers, infinite link traps and huge files.
- Only HTML for now.

Estimate: 1 billion pages a month is about 400 pages per second on average; plan for about 800 at peak. At an average 500 KB per page, that is 500 TB a month of raw HTML, so compress and store it in object storage.

## Step 2: High-level design

```flow
title: Web crawler architecture
Seed URLs -> URL frontier
URL frontier -> Fetcher workers: next URL (polite)
Fetcher workers -> DNS cache: resolve host
Fetcher workers -> Websites: HTTP GET
Fetcher workers -> Content store: compressed HTML
Fetcher workers -> Parser: page
Parser -> Content dedup: seen this content?
Parser -> URL filter and dedup: new links
URL filter and dedup -> URL frontier: unseen URLs
```

## Step 3: The URL frontier

The frontier is more than a queue. It must decide **what to crawl next** (priority) and **when each host may be hit again** (politeness).

### Priority

Not all pages are equal. A popular site's home page matters more than page 900 of a forum. Assign a priority from signals like PageRank-style link counts, how often the page changed before, and how important the site is. Use several **front queues**, one per priority level; a selector pulls more often from higher priority queues.

### Politeness

A thousand fetchers grabbing the next URLs could easily all hit `example.com` at once. The fix:

- Route URLs into **back queues, one per host** (or per group of hosts).
- Each back queue has a **next allowed time**. A fetcher may only take from a host's queue once that time has passed, then sets it to now plus a delay (say 1 to 10 seconds, or whatever `Crawl-delay` in `robots.txt` asks).
- Keep a min-heap of hosts ordered by next allowed time; a fetcher pops the host that is ready soonest.

Each host is effectively served by one fetcher at a time, which keeps load on any single site low.

### Storage

Billions of URLs do not fit in memory. Keep the frontier on disk (for example in a distributed log or key-value store) with in-memory buffers at the head and tail of each queue. Partition the whole frontier by host hash across crawler machines, so all URLs for a host live on one machine and politeness stays local.

## Step 4: robots.txt

Before crawling a host, fetch `https://host/robots.txt` and cache it for a day or so. It lists paths crawlers may not visit, and sometimes a crawl delay. Check every URL against the cached rules. Respecting it is both ethical and practical: ignoring it gets your crawler blocked.

## Step 5: Fetching

- **DNS** lookups can take tens of milliseconds and many resolvers are slow under load. Run a local **DNS cache** with sensible expiry.
- Use **asynchronous I/O** so one machine keeps hundreds of connections open at once; most time is spent waiting on the network.
- Set **timeouts** and a **maximum page size** (say 10 MB). Some servers drip bytes forever.
- Follow redirects, but cap the chain.
- Record status codes: a 404 removes the URL; a 5xx retries later; a 429 or 503 means slow down for that host.

## Step 6: Deduplicating URLs

The same page appears under many URLs: `HTTP://Example.com/a/../b?utm_source=x#top` is the same as `https://example.com/b`. First **normalise**: lowercase the scheme and host, remove default ports, resolve `..`, drop fragments, sort query parameters, strip known tracking parameters.

Then check "have we seen this URL?". With billions of URLs, a plain hash set needs hundreds of gigabytes. Options:

- A distributed key-value store of URL hashes (8 bytes each), partitioned by host.
- A **Bloom filter**: a bit array with several hash functions. It answers "definitely not seen" or "probably seen" using about 10 bits per URL for a 1% false-positive rate. One billion URLs need only about 1.2 GB. A false positive means we occasionally skip a new URL, which a crawler can accept.

## Step 7: Deduplicating content

Around a quarter to a third of the web is duplicate or near-duplicate content: mirrors, printer versions, the same article on syndication sites.

- **Exact duplicates**: hash the page body (for example with SHA-256) and check a store of hashes.
- **Near duplicates**: pages that differ only in an ad or a date. Use a fingerprint like **SimHash**, where similar documents produce fingerprints that differ in only a few bits. Pages within, say, 3 bits are treated as copies.

Skip storing and parsing duplicates, and do not follow their links again.

## Step 8: Traps and junk

- **Spider traps**: a calendar with a "next month" link forever, or URLs that grow like `/a/a/a/a/...`. Cap URL length, cap path depth, and cap the number of pages crawled per host per day.
- **Session IDs in URLs** create endless unique URLs for the same content; strip known patterns during normalisation.
- **Low-quality or spam sites**: score and down-rank them so they get little crawl budget.

## Step 9: Freshness and re-crawling

A crawler is never done. Track each page's last crawl time and how often its content changed. Pages that changed every visit get a short re-crawl interval; pages that never change get longer ones. Use conditional requests (`If-Modified-Since` or `ETag`) so unchanged pages return a cheap 304 Not Modified.

## Step 10: Scaling and fault tolerance

- **Partition by host**: each crawler node owns a range of host hashes, holding those hosts' frontier queues, robots rules and politeness timers. This avoids cross-node coordination for politeness.
- **Checkpoint** the frontier state regularly so a crashed node resumes rather than restarts.
- **Separate stages** with queues: fetching, parsing and indexing scale independently.
- **Geographic placement**: crawl from regions close to the sites to cut latency.

## Interview questions

**Q:** How do you make sure the crawler does not overload a single website?

Route URLs into per-host queues with a next-allowed-time, so each host is fetched by one worker at a time with a delay between requests, and honour robots.txt and Crawl-delay. Back off further when a host returns 429 or 503.

**Q:** How do you avoid crawling the same URL twice?

Normalise URLs first, then check a seen set. At billions of URLs, a Bloom filter or a partitioned store of URL hashes keeps memory manageable; a Bloom filter's occasional false positive just skips a page.

**Q:** How do you detect duplicate pages under different URLs?

Hash the content for exact duplicates, and use a similarity fingerprint like SimHash for near duplicates, treating fingerprints that differ in only a few bits as the same page.

**Q:** What is a spider trap and how do you handle it?

A site structure that generates endless URLs, like infinite calendars or repeating path segments. Cap URL length and depth, limit pages per host per day, and strip session IDs during normalisation.

**Q:** How do you decide what to re-crawl?

Track how often each page changed between visits and set its re-crawl interval accordingly, with priority from importance. Conditional requests with ETag or If-Modified-Since make checking unchanged pages cheap.

**Q:** How would you partition work across many crawler machines?

Partition by host hash, so all URLs, robots rules and politeness timers for a host live on one node. That keeps politeness decisions local and avoids coordination between machines.

## Further reading

- [Introduction to Information Retrieval, chapter 20: Web crawling (Stanford, free)](https://nlp.stanford.edu/IR-book/html/htmledition/web-crawling-and-indexes-1.html)
- [How Google interprets robots.txt (Google Search Central)](https://developers.google.com/search/docs/crawling-indexing/robots/robots_txt)
- [Bloom filter (Wikipedia)](https://en.wikipedia.org/wiki/Bloom_filter)
