---
title: Design a data structure: LRU cache, random sets and versioned stores
summary: "Design a class that supports these operations in O(1)" is a common interview format. Learn how to combine a hash map with a linked list, an array or a sorted list, using LRU Cache, Insert Delete GetRandom and Time-Based Key-Value Store.
level: advanced
minutes: 16
problems: lru-cache, insert-delete-getrandom-o-1, time-based-key-value-store, snapshot-array, design-browser-history, lfu-cache
---
Some interview questions give you no array to process. Instead they say "design a class with these operations, each in O(1)" (or O(log n)). These look scary, but nearly all of them are solved the same way: **no single structure does everything, so combine two**, each covering the other's weakness. A hash map finds things instantly but has no order; a linked list keeps order and removes nodes instantly but cannot find them; an array gives random access but slow deletion in the middle.

A good habit before writing code:

1. List each operation and the cost it must have.
2. For each, name the structure that does it cheaply.
3. Decide what links the structures together (usually the map stores a pointer or an index into the other one).
4. Walk through every operation and check that **both** structures stay in sync.

## LRU Cache: hash map plus doubly linked list

**LRU Cache**: a cache of fixed capacity with `get(key)` and `put(key, value)`, both O(1). When full, evict the **least recently used** key. Every `get` and `put` counts as a use.

- "Find by key in O(1)" needs a hash map.
- "Know the least recently used, and move any key to most-recent in O(1)" needs a doubly linked list: most recent at one end, least recent at the other.
- The map stores **key → list node**, so we can find a node and unlink it in O(1).

Two **sentinel** nodes, `head` and `tail`, that never hold data remove every "is the list empty?" special case.

```python
class Node:
    __slots__ = ("key", "val", "prev", "next")
    def __init__(self, key=0, val=0):
        self.key, self.val, self.prev, self.next = key, val, None, None

class LRUCache:
    def __init__(self, capacity):
        self.cap, self.map = capacity, {}
        self.head, self.tail = Node(), Node()      # sentinels: head.next is most recent
        self.head.next, self.tail.prev = self.tail, self.head

    def _unlink(self, node):
        node.prev.next, node.next.prev = node.next, node.prev

    def _push_front(self, node):
        node.prev, node.next = self.head, self.head.next
        self.head.next.prev = node
        self.head.next = node

    def get(self, key):
        if key not in self.map:
            return -1
        node = self.map[key]
        self._unlink(node)
        self._push_front(node)                    # now most recently used
        return node.val

    def put(self, key, value):
        if key in self.map:
            self._unlink(self.map[key])
        node = Node(key, value)
        self.map[key] = node
        self._push_front(node)
        if len(self.map) > self.cap:
            lru = self.tail.prev                   # least recently used
            self._unlink(lru)
            del self.map[lru.key]

c = LRUCache(2)
c.put(1, 1); c.put(2, 2)
assert c.get(1) == 1
c.put(3, 3)                                       # evicts key 2
assert c.get(2) == -1
c.put(4, 4)                                       # evicts key 1
assert c.get(1) == -1 and c.get(3) == 3 and c.get(4) == 4
```

```cpp
class LRUCache {
    int cap;
    list<pair<int, int>> items;                               // front is most recent
    unordered_map<int, list<pair<int, int>>::iterator> pos;   // key to list node
public:
    LRUCache(int capacity) : cap(capacity) {}
    int get(int key) {
        auto it = pos.find(key);
        if (it == pos.end()) return -1;
        items.splice(items.begin(), items, it->second);      // move node to front in O(1)
        return it->second->second;
    }
    void put(int key, int value) {
        auto it = pos.find(key);
        if (it != pos.end()) {
            it->second->second = value;
            items.splice(items.begin(), items, it->second);
            return;
        }
        items.emplace_front(key, value);
        pos[key] = items.begin();
        if ((int)items.size() > cap) {                       // evict least recently used
            pos.erase(items.back().first);
            items.pop_back();
        }
    }
};
```

```java
class LRUCache {
    private static class Node { int key, val; Node prev, next; Node(int k, int v) { key = k; val = v; } }
    private final int cap;
    private final Map<Integer, Node> map = new HashMap<>();
    private final Node head = new Node(0, 0), tail = new Node(0, 0);   // sentinels
    LRUCache(int capacity) { cap = capacity; head.next = tail; tail.prev = head; }
    private void unlink(Node n) { n.prev.next = n.next; n.next.prev = n.prev; }
    private void pushFront(Node n) { n.prev = head; n.next = head.next; head.next.prev = n; head.next = n; }
    int get(int key) {
        Node n = map.get(key);
        if (n == null) return -1;
        unlink(n); pushFront(n);                                     // now most recently used
        return n.val;
    }
    void put(int key, int value) {
        Node old = map.get(key);
        if (old != null) unlink(old);
        Node n = new Node(key, value);
        map.put(key, n);
        pushFront(n);
        if (map.size() > cap) {
            Node lru = tail.prev;                                    // least recently used
            unlink(lru);
            map.remove(lru.key);
        }
    }
}
```

```javascript
class LRUCache {
    constructor(capacity) { this.cap = capacity; this.map = new Map(); }   // Map keeps insertion order
    get(key) {
        if (!this.map.has(key)) return -1;
        const v = this.map.get(key);
        this.map.delete(key);
        this.map.set(key, v);                     // re-insert as most recent
        return v;
    }
    put(key, value) {
        this.map.delete(key);
        this.map.set(key, value);
        if (this.map.size > this.cap) this.map.delete(this.map.keys().next().value);   // oldest first
    }
}

const lru = new LRUCache(2);
lru.put(1, 1); lru.put(2, 2);
console.assert(lru.get(1) === 1);
lru.put(3, 3);
console.assert(lru.get(2) === -1);
lru.put(4, 4);
console.assert(lru.get(1) === -1 && lru.get(3) === 3 && lru.get(4) === 4);
```

Note the shortcuts: C++ `list::splice` moves a node without copying, and a JavaScript `Map` remembers insertion order, so deleting and re-inserting a key makes it the newest. Java's `LinkedHashMap` with access order does the same job, but interviewers usually want to see the linked list. The low-level design module has a longer LRU lesson that adds thread safety and a rate limiter.

**LFU Cache** (evict the least *frequently* used, ties broken by least recent) extends the idea: a map from key to node, plus a map from frequency to its own linked list, plus the current minimum frequency.

## Insert Delete GetRandom O(1): hash map plus array

**Insert Delete GetRandom O(1)**: a set with `insert`, `remove` and `getRandom`, all in average O(1), where every element is equally likely to be returned.

- `getRandom` needs random access by position, so keep the values in an **array**.
- `insert` and `remove` need to know if a value exists and where, so keep a **map from value to index**.
- Removing from the middle of an array is O(n). The trick: **swap** the element with the last one, update the moved element's index in the map, then pop the end.

```python
import random

class RandomizedSet:
    def __init__(self):
        self.vals, self.index = [], {}

    def insert(self, val):
        if val in self.index:
            return False
        self.index[val] = len(self.vals)
        self.vals.append(val)
        return True

    def remove(self, val):
        if val not in self.index:
            return False
        i, last = self.index[val], self.vals[-1]
        self.vals[i], self.index[last] = last, i     # move the last value into the hole
        self.vals.pop()
        del self.index[val]
        return True

    def getRandom(self):
        return random.choice(self.vals)

rs = RandomizedSet()
assert rs.insert(1) and not rs.insert(1) and rs.insert(2) and rs.insert(3)
assert rs.remove(1) and not rs.remove(1)
assert sorted(rs.vals) == [2, 3] and rs.getRandom() in (2, 3)
assert all(rs.index[v] == i for i, v in enumerate(rs.vals))
```

```cpp
class RandomizedSet {
    vector<int> vals;
    unordered_map<int, int> index;                 // value to position in vals
public:
    bool insert(int val) {
        if (index.count(val)) return false;
        index[val] = vals.size();
        vals.push_back(val);
        return true;
    }
    bool remove(int val) {
        auto it = index.find(val);
        if (it == index.end()) return false;
        int i = it->second, last = vals.back();
        vals[i] = last;                            // move the last value into the hole
        index[last] = i;
        vals.pop_back();
        index.erase(val);
        return true;
    }
    int getRandom() { return vals[rand() % vals.size()]; }
};
```

```java
class RandomizedSet {
    private final List<Integer> vals = new ArrayList<>();
    private final Map<Integer, Integer> index = new HashMap<>();   // value to position in vals
    private final Random rng = new Random();
    boolean insert(int val) {
        if (index.containsKey(val)) return false;
        index.put(val, vals.size());
        vals.add(val);
        return true;
    }
    boolean remove(int val) {
        Integer i = index.get(val);
        if (i == null) return false;
        int last = vals.get(vals.size() - 1);
        vals.set(i, last);                                         // move the last value into the hole
        index.put(last, i);
        vals.remove(vals.size() - 1);
        index.remove(val);
        return true;
    }
    int getRandom() { return vals.get(rng.nextInt(vals.size())); }
}
```

```javascript
class RandomizedSet {
    constructor() { this.vals = []; this.index = new Map(); }     // value to position in vals
    insert(val) {
        if (this.index.has(val)) return false;
        this.index.set(val, this.vals.length);
        this.vals.push(val);
        return true;
    }
    remove(val) {
        if (!this.index.has(val)) return false;
        const i = this.index.get(val), last = this.vals[this.vals.length - 1];
        this.vals[i] = last;                                      // move the last value into the hole
        this.index.set(last, i);
        this.vals.pop();
        this.index.delete(val);
        return true;
    }
    getRandom() { return this.vals[Math.floor(Math.random() * this.vals.length)]; }
}

const rset = new RandomizedSet();
console.assert(rset.insert(1) && !rset.insert(1) && rset.insert(2) && rset.insert(3));
console.assert(rset.remove(1) && !rset.remove(1));
console.assert([2, 3].includes(rset.getRandom()));
```

The order of the two map updates matters when `val` is itself the last element: set `index[last] = i` **before** deleting `val`, or you would re-add a key you meant to remove. Trace that case once by hand.

## Time-Based Key-Value Store: hash map plus sorted list

**Time-Based Key-Value Store**: `set(key, value, timestamp)` and `get(key, timestamp)`, where `get` returns the value set at the largest timestamp **not after** the one asked for. Timestamps for `set` arrive in increasing order.

Keep a map from key to a list of `(timestamp, value)` pairs. Because timestamps only grow, each list is already sorted, so `set` is an O(1) append and `get` is a binary search for the last timestamp `<= t`: O(log n).

```python
from bisect import bisect_right

class TimeMap:
    def __init__(self):
        self.store = {}                            # key -> ([timestamps], [values])

    def set(self, key, value, timestamp):
        times, values = self.store.setdefault(key, ([], []))
        times.append(timestamp)                    # timestamps arrive in increasing order
        values.append(value)

    def get(self, key, timestamp):
        if key not in self.store:
            return ""
        times, values = self.store[key]
        i = bisect_right(times, timestamp)         # first time > timestamp
        return values[i - 1] if i else ""

tm = TimeMap()
tm.set("foo", "bar", 1)
assert tm.get("foo", 1) == "bar" and tm.get("foo", 3) == "bar"
tm.set("foo", "bar2", 4)
assert tm.get("foo", 4) == "bar2" and tm.get("foo", 5) == "bar2" and tm.get("foo", 0) == ""
```

**Snapshot Array** is a close cousin: each index keeps a list of `(snap_id, value)` changes, and reading at a snapshot is a binary search on that index's list. This is the same idea as **multi-version** storage in real databases, where readers see the value as of a point in time.

**Design Browser History** fits the "array plus pointer" pattern: keep a list of pages and a current index; `visit` truncates everything after the current page, `back` and `forward` just move the index within bounds.

## Common mistakes

- Updating one structure and forgetting the other (the map points at a node you already removed).
- Forgetting that `get` in LRU also counts as a use.
- Using `list.remove(value)` or `indexOf` in the middle of an "O(1)" operation, which is O(n).
- Skipping sentinels and then writing four special cases for empty and single-element lists.

## Practice

1. Design Browser History: array plus a current index.
2. Time-Based Key-Value Store: map of sorted lists and binary search.
3. Snapshot Array: per-index change lists.
4. Insert Delete GetRandom O(1): array plus index map and the swap trick.
5. LRU Cache: map plus doubly linked list with sentinels.
6. LFU Cache: frequency buckets and a minimum-frequency pointer.

## Keep learning

- [Cache replacement policies on Wikipedia](https://en.wikipedia.org/wiki/Cache_replacement_policies): LRU, LFU and their trade-offs.
- [LRU Cache on LeetCode](https://leetcode.com/problems/lru-cache/): the canonical problem.
- [Insert Delete GetRandom O(1) on LeetCode](https://leetcode.com/problems/insert-delete-getrandom-o1/): try the case where the removed value is the last one.
