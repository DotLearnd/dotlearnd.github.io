---
title: Search systems and inverted indexes
summary: How full-text search works under the hood, why databases struggle with it, how an inverted index and relevance ranking work, and how to keep a search cluster in sync with your main database.
level: intermediate
minutes: 13
---
"Add a search bar" sounds small, but it changes a design. A query like `WHERE title LIKE '%running shoes%'` scans every row and still cannot rank results or forgive a typo. Real search uses a different data structure, the inverted index, usually run in a separate system such as Elasticsearch or OpenSearch. After this lesson you will be able to explain how an inverted index works, how results are ranked, how the search cluster stays in sync with the database, and how it scales.

## Why the database is not enough

Take a shop with 50 million products. A user types "red running shoes".

- `LIKE '%running%'` cannot use a normal B-tree index, because the word could be anywhere in the text. Every query scans 50 million rows.
- It matches "running" but not "run" or "runs".
- It returns matches in no useful order. A product titled "Red running shoes" should beat one that mentions "running" once in a long description.
- A typo like "runing" finds nothing.

Search needs three things a plain table lacks: fast lookup by word, relevance ranking, and text processing that understands words.

## The inverted index

A book's index at the back lists each word and the pages it appears on. An inverted index is exactly that, for documents.

Start with three tiny documents:

| ID | Text |
|---|---|
| 1 | Red running shoes |
| 2 | Blue running jacket |
| 3 | Red leather shoes |

Build a map from each word to the documents containing it:

| Term | Postings (document IDs) |
|---|---|
| red | 1, 3 |
| running | 1, 2 |
| shoes | 1, 3 |
| blue | 2 |
| jacket | 2 |
| leather | 3 |

Now the query "red shoes" becomes: look up `red` → {1, 3}, look up `shoes` → {1, 3}, intersect → {1, 3}. Two dictionary lookups and a list intersection, no matter how many documents exist. Posting lists are kept sorted, so intersecting them is a fast merge.

Real indexes also store, for each posting, how many times the term appears and at which positions. Positions make phrase queries like `"running shoes"` possible: the words must sit next to each other.

```python
from collections import defaultdict

def build_index(docs):
    index = defaultdict(set)
    for doc_id, text in docs.items():
        for word in text.lower().split():
            index[word].add(doc_id)
    return index

def search(index, query):
    sets = [index.get(w, set()) for w in query.lower().split()]
    return set.intersection(*sets) if sets else set()
```

```cpp
#include <map>
#include <set>
#include <sstream>
#include <string>
using namespace std;

map<string, set<int>> buildIndex(const map<int, string>& docs) {
    map<string, set<int>> index;
    for (auto& [id, text] : docs) {
        istringstream in(text);
        string w;
        while (in >> w) index[w].insert(id);
    }
    return index;
}
```

```java
import java.util.*;

static Map<String, Set<Integer>> buildIndex(Map<Integer, String> docs) {
    Map<String, Set<Integer>> index = new HashMap<>();
    for (var e : docs.entrySet())
        for (String w : e.getValue().toLowerCase().split("\\s+"))
            index.computeIfAbsent(w, k -> new TreeSet<>()).add(e.getKey());
    return index;
}
```

```javascript
function buildIndex(docs) {
  const index = new Map();
  for (const [id, text] of Object.entries(docs)) {
    for (const w of text.toLowerCase().split(/\s+/)) {
      if (!index.has(w)) index.set(w, new Set());
      index.get(w).add(Number(id));
    }
  }
  return index;
}
```

## Text analysis

Before words go into the index, an **analyser** cleans them. The same analyser runs on queries, so both sides match.

1. **Tokenise**: split text into words. "Wi-Fi 6E router" might become `wi`, `fi`, `6e`, `router`.
2. **Lowercase**: `Red` and `red` become the same.
3. **Remove stop words** (sometimes): very common words like "the" and "a".
4. **Stem or lemmatise**: `running`, `runs` and `ran` all become `run`.
5. **Synonyms**: `tv` also indexes as `television`.

Typo tolerance comes from **fuzzy matching**: allow terms within an edit distance of 1 or 2, so "runing" still matches "running". Autocomplete uses prefix structures, covered in its own design lesson.

## Ranking results

Finding matches is half the job; ordering them is the other half. The classic scoring idea is **TF-IDF**, refined in the formula most engines use today, **BM25**:

- **Term frequency (TF)**: a document that mentions "shoes" five times is probably more about shoes than one that mentions it once. BM25 caps this effect so repeating a word 100 times does not win.
- **Inverse document frequency (IDF)**: rare words matter more. If "leather" is in 1 percent of products and "red" in 30 percent, matching "leather" says more.
- **Length normalisation**: a match in a short title counts for more than a match buried in a 3,000-word description.

Real products blend text relevance with business signals: popularity, ratings, recency, stock, the user's location. Field boosts help too: a match in the title might count three times more than a match in the description. Modern systems often add a second step where a machine learning model re-ranks the top few hundred results.

> **Tip:** In an interview, naming BM25 plus "boost by popularity and recency" is enough. Then move on to the architecture.

## Architecture: search beside the database

The database stays the **source of truth**. The search cluster is a **derived copy** built for queries. Writes go to the database first; changes flow to the search index.

```flow
title: Keeping the search index in sync
App server -> Database: UPDATE product 42
Database -> Change stream: row changed (CDC)
Change stream -> Indexer: event for product 42
Indexer -> Search cluster: reindex product 42
User -> App server: search "red shoes"
App server -> Search cluster: query
note: Search may lag the database by a second or two. That is normally fine.
```

Ways to sync:

- **Change data capture (CDC)**: read the database's change log (for example with Debezium) and publish row changes to a queue like Kafka. Reliable and decoupled; the usual best answer.
- **Dual writes**: the app writes to the database and the index. Simple but risky: if the second write fails you get silent drift.
- **Periodic batch rebuild**: reindex everything nightly. Good as a safety net alongside CDC, too stale on its own.

Search results usually return IDs and a few display fields. If the page needs exact live data such as price and stock, fetch those from the database or cache by ID.

## Scaling a search cluster

Engines like Elasticsearch split an index into **shards**, each a self-contained inverted index over part of the documents.

- A query goes to a coordinator, which sends it to every shard. Each shard returns its top results, and the coordinator merges them. This is called **scatter-gather**.
- Each shard has **replicas** on other machines, for failover and to spread read load.
- More shards mean more parallelism for large data, but every query touches every shard, so too many small shards add overhead.

Indexing is also optimised: new documents are written to small in-memory segments that become searchable after a **refresh** (often about one second), then merged into larger segments in the background. That is why search is described as near-real-time.

## When to use what

| Need | Use |
|---|---|
| Exact lookup by ID or email | Database index |
| Filter by price range and category | Database, or search engine filters |
| Free-text search with ranking and typos | Search engine |
| Small app, a few thousand rows | Postgres full-text search is often enough |

Postgres has built-in full-text search with `tsvector` and GIN indexes. For a modest app it saves running a separate cluster, and saying so shows judgment.

## Interview questions

**Q:** What is an inverted index?

A map from each term to the sorted list of documents containing it, often with counts and positions. A query looks up each term's list and intersects or merges them, so lookup cost depends on the query terms, not the total number of documents.

**Q:** Why not use SQL LIKE for search?

A leading wildcard cannot use a B-tree index, so every query scans the table. It also cannot rank by relevance, handle word forms or forgive typos. A search engine solves all of these.

**Q:** How do you keep Elasticsearch in sync with your database?

Treat the database as the source of truth and stream its changes with change data capture into a queue, where an indexer updates the search index. I would add a periodic full reindex to repair any drift. Dual writes from the app are simpler but can silently diverge.

**Q:** How are search results ranked?

Text relevance with BM25, which rewards term frequency with a cap, rare terms and short fields. Then business signals such as popularity, rating and recency are blended in, and the top results may be re-ranked by a learned model.

**Q:** How does a search cluster scale?

The index is split into shards that each hold part of the documents, with replicas for failover and read throughput. Queries scatter to all shards and the coordinator merges each shard's top results.

**Q:** When would you not add a separate search engine?

When data is small or search is simple, Postgres full-text search with a GIN index avoids running and syncing another cluster. I would move to Elasticsearch or OpenSearch when relevance tuning, scale or features like fuzzy matching become important.

## Further reading

- [Elasticsearch guide (Elastic docs)](https://www.elastic.co/guide/en/elasticsearch/reference/current/index.html)
- [PostgreSQL full text search](https://www.postgresql.org/docs/current/textsearch.html)
- [Introduction to Information Retrieval (free online book, Stanford)](https://nlp.stanford.edu/IR-book/)
