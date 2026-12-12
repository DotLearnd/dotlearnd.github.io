---
title: SQL versus NoSQL and the main database types
summary: When to use a relational database and when another model fits better - document, key-value, wide-column, graph, search, time-series and vector databases, what ACID and BASE mean, schema-on-write versus schema-on-read, and a practical way to answer "which database would you choose?" in interviews.
level: beginner
minutes: 15
---
"Would you use SQL or NoSQL for this?" comes up in DBMS viva rounds, backend interviews and every system design round. Weak answers say "NoSQL because it scales". Strong answers start from the data and the queries, know what each family of database is good and bad at, and usually end with "a relational database, plus X for this one access pattern". This lesson gives you that map.

## What a relational database gives you

Relational databases (PostgreSQL, MySQL, SQL Server, Oracle, SQLite) store data in tables with a fixed schema and let you query it with SQL.

- **Joins** across tables, so data is stored once and combined when read.
- **Constraints** (primary keys, foreign keys, unique, check) that keep data valid.
- **ACID transactions:** a transfer of money either fully happens or not at all, even with crashes and concurrent users.
- **A flexible query language:** you can ask questions you did not plan for when designing the schema.
- **Mature tooling:** backups, replication, monitoring, decades of knowledge.

Modern relational databases also store JSON, run full-text search and scale to very large sizes with read replicas and partitioning. For most applications, a relational database is the right default.

## ACID and BASE

**ACID** describes transaction guarantees:

- **Atomicity:** all or nothing.
- **Consistency:** every transaction moves the database from one valid state to another (constraints hold).
- **Isolation:** concurrent transactions do not see each other's half-finished work (to the chosen isolation level).
- **Durability:** once committed, it survives crashes.

**BASE** describes many distributed NoSQL systems: **Basically Available, Soft state, Eventually consistent**. They favour availability and partition tolerance, accepting that replicas may briefly disagree. Many NoSQL databases now offer stronger, tunable consistency and even transactions, so the line is blurrier than it used to be.

## The NoSQL families

| Type | Data model | Examples | Good for | Weak at |
|---|---|---|---|---|
| Document | JSON-like documents, nested fields | MongoDB, Couchbase, Firestore | Data read as one unit (a product with variants), varied attributes | Many-to-many relationships, cross-document joins |
| Key-value | Key → value | Redis, DynamoDB, Memcached | Caching, sessions, counters, lookups by ID at huge scale | Queries by anything other than the key |
| Wide-column | Rows with flexible columns, partitioned by key | Cassandra, HBase, ScyllaDB | Massive write-heavy data like events, IoT, messages | Ad-hoc queries; you design tables per query |
| Graph | Nodes and edges | Neo4j, Amazon Neptune | Relationships many hops deep: social graphs, fraud rings, recommendations | Bulk aggregations over everything |

Three more specialised kinds you will meet:

- **Search engines** (Elasticsearch, OpenSearch): full-text search, relevance ranking, filtering and aggregations over text and logs. Usually a secondary index fed from the main database.
- **Time-series databases** (InfluxDB, TimescaleDB, Prometheus): metrics and sensor data with time-based compression, downsampling and retention.
- **Vector databases and indexes** (pgvector, Pinecone, Milvus, Qdrant): store embeddings and find the most similar ones, the core of semantic search and RAG for LLM apps.

## Schema-on-write versus schema-on-read

- **Schema-on-write (relational):** the database enforces the structure when you insert. Bad data is rejected early.
- **Schema-on-read (document stores, data lakes):** you can store documents with different shapes; the application must handle the variations when reading.

"Schemaless" does not mean no schema; it means the schema lives in your code, and every reader must cope with old and new shapes. That is flexible early on and painful later if unmanaged.

## Modelling: normalise or embed

In a relational database you **normalise**: customers, orders and order items in separate tables, joined by keys.

In a document database you often **embed** what you read together:

```json
{
  "_id": "order_9001",
  "customer": { "id": "c_42", "name": "Asha" },
  "items": [
    { "sku": "TSHIRT-M", "qty": 2, "price": 499 },
    { "sku": "CAP", "qty": 1, "price": 299 }
  ],
  "status": "shipped"
}
```

Reading an order is one fetch. But if the customer's name changes, every copy in old orders keeps the old one (which may be what you want for orders, and not for profiles). Embed what is owned by the parent and read together; reference what is shared or updated independently.

In wide-column stores like Cassandra, you design **one table per query**: if you need "messages in a chat ordered by time" and "messages by user", you store the data twice, partitioned differently. Writes are cheap; reads by the partition key are fast; anything else is not supported well.

## Scaling: the real story

- Relational databases scale **reads** easily with replicas and caching, and handle a lot more data and traffic than people expect on a single large machine.
- Scaling **writes** beyond one primary needs **sharding** (splitting data by a key across servers), which relational systems can do (Vitess, Citus, distributed SQL like CockroachDB, YugabyteDB, Spanner) but with more effort.
- Many NoSQL systems were designed to shard from day one, so horizontal scaling is built in, at the cost of query flexibility.

## How to choose in an interview

Walk through these questions out loud:

1. **What are the entities and relationships?** Lots of relationships and joins favour relational; isolated aggregates read as a whole favour documents.
2. **What are the main queries?** Lookups by key, range scans by time, full-text search, graph traversal, or ad-hoc analytics?
3. **What consistency do you need?** Money and inventory need transactions; a like counter can be eventually consistent.
4. **What is the scale and read/write ratio?** Millions of writes per second of append-only events suggest wide-column; a typical app does not need it.
5. **What does the team know?** Operating a database well matters more than picking the trendiest one.

**Example answer for an e-commerce site:** PostgreSQL for users, orders, payments and inventory (relationships and transactions); Redis for sessions, carts and caching; Elasticsearch for product search; a warehouse for analytics. That combination is called **polyglot persistence**.

## Interview questions

**Q:** When would you choose a NoSQL database over a relational one?

When the access pattern fits a specific model better: key-value lookups at huge scale, massive append-only writes partitioned by key, documents read as a unit with varied fields, or deep relationship traversal. Otherwise relational is a strong default.

**Q:** What does ACID mean?

Atomicity, consistency, isolation and durability: guarantees that transactions are all-or-nothing, keep data valid, do not interfere with each other, and survive crashes.

**Q:** What is eventual consistency?

Replicas may briefly return different values after a write, but they converge if no new writes happen.

**Q:** Embed or reference in a document database?

Embed data owned by the parent and read together (order items in an order); reference data that is shared or updated independently (the customer profile).

**Q:** Which database for product search?

A search engine like Elasticsearch or OpenSearch, fed from the primary database, for full-text relevance, filters and facets.

## Further reading

- [What is NoSQL? (MongoDB)](https://www.mongodb.com/resources/basics/databases/nosql-explained) the four main NoSQL types with examples
- [Use The Index, Luke](https://use-the-index-luke.com/) how relational databases find data fast, which shapes when you need anything else
