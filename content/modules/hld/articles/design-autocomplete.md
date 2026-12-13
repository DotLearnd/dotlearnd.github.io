---
title: Design search autocomplete
summary: A walkthrough of type-ahead suggestions - the trie with cached top results per prefix, building it offline from query logs, serving under 100 ms, sharding by prefix, and keeping suggestions fresh and safe.
level: intermediate
minutes: 13
---
You type "how to m" and the search box offers "how to make pancakes", "how to meditate", "how to make money online". These suggestions must appear while you type, in well under a tenth of a second, for every keystroke of hundreds of millions of users. After this lesson you will be able to design the data structure, the offline pipeline that feeds it, and the serving path that keeps it fast.

## Step 1: Requirements

- As the user types, show the **top 5 to 10 completions** for the current prefix.
- Ranked mainly by **popularity** (how often people searched that query), possibly personalised.
- **Latency**: under 100 ms end to end, so the lookup itself must take a few milliseconds.
- **Scale**: say 10 million daily active users, 10 searches each, about 20 characters per search. If we query on every keystroke, that is 10M × 10 × 20 = 2 billion lookups a day, about 23,000 per second on average and perhaps 70,000 at peak.
- **Freshness**: trending queries should appear within minutes to hours, not weeks.
- **Safety**: no offensive or harmful suggestions.

## Step 2: The data structure

A **trie** (prefix tree) stores strings so that each node represents a prefix. The path from the root through `t`, `r`, `e` leads to the node for "tre", whose descendants are every query starting with "tre".

The naive way to find the top 5 completions of "tre" is to walk to that node and then search its whole subtree, collecting every complete query and its count, then sorting. For a short prefix like "t" that subtree holds millions of queries. Too slow.

The key trick: **store the top k completions at every node**. Then a lookup is just "walk the prefix, return the list stored there", which costs O(length of prefix).

```flow
title: Trie with top results cached at each node
root -> t: top: [twitter, translate, ...]
t -> tr: top: [translate, train times, ...]
tr -> tre: top: [trending, tree house, ...]
note: Each node keeps its own top 5, so answering "tre" never searches the subtree.
```

The cost is memory and slower updates, since a query's count change can affect the lists of every prefix of that query. That is why we build the trie offline and treat it as read-only while serving.

```python
class Node:
    __slots__ = ("kids", "top")
    def __init__(self):
        self.kids, self.top = {}, []

def build(counts, k=5):
    root = Node()
    for query, n in counts.items():
        node = root
        for ch in query:
            node = node.kids.setdefault(ch, Node())
            node.top.append((n, query))
    stack = [root]
    while stack:                      # keep only the best k at each node
        node = stack.pop()
        node.top = [q for _, q in sorted(node.top, reverse=True)[:k]]
        stack.extend(node.kids.values())
    return root

def suggest(root, prefix):
    node = root
    for ch in prefix:
        node = node.kids.get(ch)
        if node is None:
            return []
    return node.top
```

```cpp
#include <algorithm>
#include <map>
#include <memory>
#include <string>
#include <vector>
using namespace std;

struct Node {
    map<char, unique_ptr<Node>> kids;
    vector<pair<long, string>> top;
};

void insert(Node* root, const string& q, long n, size_t k = 5) {
    Node* node = root;
    for (char c : q) {
        auto& child = node->kids[c];
        if (!child) child = make_unique<Node>();
        node = child.get();
        node->top.push_back({n, q});
        sort(node->top.rbegin(), node->top.rend());
        if (node->top.size() > k) node->top.pop_back();
    }
}

vector<string> suggest(Node* root, const string& prefix) {
    Node* node = root;
    for (char c : prefix) {
        auto it = node->kids.find(c);
        if (it == node->kids.end()) return {};
        node = it->second.get();
    }
    vector<string> out;
    for (auto& [n, q] : node->top) out.push_back(q);
    return out;
}
```

```java
import java.util.*;

class Node {
    Map<Character, Node> kids = new HashMap<>();
    List<Map.Entry<Long, String>> top = new ArrayList<>();
}

static void insert(Node root, String q, long n, int k) {
    Node node = root;
    for (char c : q.toCharArray()) {
        node = node.kids.computeIfAbsent(c, x -> new Node());
        node.top.add(Map.entry(n, q));
        node.top.sort((a, b) -> Long.compare(b.getKey(), a.getKey()));
        if (node.top.size() > k) node.top.remove(k);
    }
}

static List<String> suggest(Node root, String prefix) {
    Node node = root;
    for (char c : prefix.toCharArray()) {
        node = node.kids.get(c);
        if (node == null) return List.of();
    }
    List<String> out = new ArrayList<>();
    for (var e : node.top) out.add(e.getValue());
    return out;
}
```

```javascript
class Node { constructor() { this.kids = new Map(); this.top = []; } }

function insert(root, query, count, k = 5) {
  let node = root;
  for (const ch of query) {
    if (!node.kids.has(ch)) node.kids.set(ch, new Node());
    node = node.kids.get(ch);
    node.top.push([count, query]);
    node.top.sort((a, b) => b[0] - a[0]);
    if (node.top.length > k) node.top.pop();
  }
}

function suggest(root, prefix) {
  let node = root;
  for (const ch of prefix) {
    node = node.kids.get(ch);
    if (!node) return [];
  }
  return node.top.map(([, q]) => q);
}
```

> **Tip:** Interviewers often ask "why not just search the subtree?". Answer with the cost for a one-letter prefix, then explain caching top k per node.

## Step 3: Two paths, offline and online

Separate building the data from serving it.

```flow
title: Data collection and serving paths
Search servers -> Query log stream: user searched "tree house"
Query log stream -> Aggregator: counts per query per hour
Aggregator -> Trie builder: weighted counts
Trie builder -> Object storage: new trie snapshot
Object storage -> Suggestion servers: load snapshot
Browser -> Suggestion servers: GET /suggest?q=tre
note: Building happens every hour or so; serving only reads an in-memory trie.
```

### Data collection

Every completed search is logged to a stream such as Kafka. An aggregator counts queries per time window. To keep recent trends important, use **weighted counts** that decay with age: a search today counts more than one last month. For example, multiply each day's count by 0.9 for every day of age and add them up.

Filter as you aggregate: drop queries searched by very few users (long-tail noise and possible personal information), and drop anything on a blocklist.

### Building

A batch job (Spark, or a simple job for smaller data) builds the trie from the aggregated counts, computes top k per node, and writes a **serialised snapshot** to object storage. This might run every hour or every day.

### Serving

Suggestion servers load the latest snapshot into memory and answer lookups from it. When a new snapshot is ready, a server loads it alongside the old one and swaps a pointer atomically, so requests never see a half-built trie.

## Step 4: Scale and storage

How big is the trie? Suppose we keep the top 100 million queries averaging 20 characters. Shared prefixes compress this a lot, but with top-5 lists per node it can still reach tens of gigabytes. Options:

- **Store only the top N queries** (for example, those searched at least a few times in the last month).
- **Cap prefix length** at, say, 30 characters; longer prefixes rarely need suggestions.
- **Shard by prefix**: route `a` to `f` to one group of servers and `g` to `m` to another. Uneven, since more queries start with `s` than with `x`, so split by measured traffic rather than by letter count, for example `s` alone on its own shard group.
- **Replicate** each shard for read throughput and availability.

An alternative to a custom trie: a key-value store where the key is the prefix and the value is the top-k list. `"tre" → ["trending", "tree house", ...]`. Simple to build and serve with Redis or a similar store, at the cost of storing one entry per prefix.

## Step 5: Keeping it fast

- **Debounce on the client**: send a request only after the user pauses for, say, 100 ms, instead of on literally every keystroke. This cuts traffic sharply.
- **Browser caching**: suggestions for a prefix change slowly; let the browser cache `/suggest?q=tre` for an hour with `Cache-Control`.
- **CDN or edge caching** for very common short prefixes.
- **Return early from the client cache**: if "tre" returned 5 results, filtering them locally for "tree" can give instant results while the request is in flight.

## Step 6: Freshness for trending queries

Hourly rebuilds miss news that breaks now. Add a small **real-time layer**: a streaming job counts queries over the last few minutes and detects sudden spikes. Spiking queries are kept in a small, frequently updated structure and merged with the trie's results at serving time. Most suggestions come from the stable trie; the trending layer adds what just took off.

## Step 7: Personalisation and safety

- **Personalisation**: blend global top results with the user's own recent searches and their location or language. Keep the personal part small and fast, perhaps from a per-user list in a cache, and merge at serving time.
- **Safety**: apply blocklists both when building and at serving time, so a newly flagged phrase disappears immediately without waiting for the next build. Some suggestions about people or sensitive topics need extra rules.

## Interview questions

**Q:** Why store top results at every trie node?

Without it, a short prefix like "a" would require scanning a subtree of millions of queries. Caching top k per node makes each lookup just a walk down the prefix, which is a few microseconds, at the cost of more memory and offline rebuilds.

**Q:** How do you keep suggestions fresh without rebuilding the trie constantly?

Rebuild the main trie periodically from aggregated, time-weighted query counts, and add a small streaming layer that detects trending queries in the last few minutes. Merge both at serving time.

**Q:** How do you shard the trie?

By prefix range, balanced by measured traffic rather than by alphabet, since some starting letters are far more common. Each shard is replicated for throughput and availability.

**Q:** How do you reduce load from querying on every keystroke?

Debounce on the client so requests go out only after a short pause, cache prefix responses in the browser and at the edge, and filter the last results locally while the next request is in flight.

**Q:** How do you swap in a new trie without downtime?

Load the new snapshot into memory beside the current one, then swap a reference atomically. In-flight requests finish on the old trie, new ones use the new trie, and the old one is freed.

**Q:** How do you keep offensive or private suggestions out?

Drop queries searched by very few distinct users, which removes most personal data, apply blocklists during the build, and apply them again at serving time so new entries take effect immediately.

## Further reading

- [Trie (Wikipedia)](https://en.wikipedia.org/wiki/Trie)
- [How Google autocomplete works (Google blog)](https://blog.google/products/search/how-google-autocomplete-works-search/)
- [The System Design Primer (GitHub)](https://github.com/donnemartin/system-design-primer)
