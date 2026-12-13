---
title: Segment trees and Fenwick trees: fast range queries with updates
summary: Prefix sums answer range sums in O(1) but break the moment a value changes. Learn the Fenwick (binary indexed) tree and the segment tree, which both handle updates and range queries in O(log n), and use a Fenwick tree to count inversions.
level: advanced
minutes: 16
problems: range-sum-query-immutable, count-inversions-in-an-array, reverse-pairs
---
A prefix-sum array answers "what is the sum from `l` to `r`?" in O(1). But change one value and every prefix after it is wrong, so an update costs O(n). Many problems mix the two operations: a scoreboard that changes, a stream of prices, counting how many earlier values are smaller. For those you need a structure where **both** updates and range queries cost O(log n). There are two classic choices:

- A **Fenwick tree** (binary indexed tree): tiny code, handles prefix sums and point updates. Reach for it first.
- A **segment tree**: more code, but works for any associative operation (sum, min, max, gcd) and extends to range updates.

## Fenwick tree: the idea

Store an array `tree` indexed from 1. Entry `i` holds the sum of a block of the original array that **ends at `i`** and has length `lowbit(i)`, where `lowbit(i) = i & -i` is the value of the lowest set bit of `i`. For example, `tree[12]` covers 4 elements (12 is `1100` in binary, lowest bit 4): positions 9 to 12.

- **Prefix sum up to `i`**: add `tree[i]`, then jump to `i - lowbit(i)`, until `i` is 0. Each jump clears one bit, so at most log n steps.
- **Add `delta` at `i`**: add to `tree[i]`, then jump to `i + lowbit(i)`, until past `n`. Each jump moves to the next block that also covers `i`.
- **Range sum `l..r`** is `prefix(r) - prefix(l - 1)`.

```flow
title: Prefix sum of 1..13 in a Fenwick tree
tree 13 -> tree 12: 13 minus lowbit 1
tree 12 -> tree 8: 12 minus lowbit 4
tree 8 -> done: 8 minus lowbit 8 is 0
```

```python
class Fenwick:
    def __init__(self, n):
        self.tree = [0] * (n + 1)            # 1-indexed

    def add(self, i, delta):                  # i is 1-based
        while i < len(self.tree):
            self.tree[i] += delta
            i += i & -i                       # next block that covers i

    def prefix(self, i):                      # sum of positions 1..i
        total = 0
        while i > 0:
            total += self.tree[i]
            i -= i & -i                       # drop the lowest set bit
        return total

    def range_sum(self, l, r):
        return self.prefix(r) - self.prefix(l - 1)

f = Fenwick(6)
for i, v in enumerate([3, 2, -1, 6, 5, 4], start=1):
    f.add(i, v)
assert f.range_sum(1, 6) == 19 and f.range_sum(2, 4) == 7
f.add(3, 10)                                  # value at position 3 becomes 9
assert f.range_sum(2, 4) == 17 and f.prefix(3) == 14
```

```cpp
struct Fenwick {
    vector<long long> tree;                     // 1-indexed
    Fenwick(int n) : tree(n + 1, 0) {}
    void add(int i, long long delta) {          // i is 1-based
        for (; i < (int)tree.size(); i += i & -i) tree[i] += delta;   // next block that covers i
    }
    long long prefix(int i) {                   // sum of positions 1..i
        long long total = 0;
        for (; i > 0; i -= i & -i) total += tree[i];                 // drop the lowest set bit
        return total;
    }
    long long rangeSum(int l, int r) { return prefix(r) - prefix(l - 1); }
};
```

```java
class Fenwick {
    private final long[] tree;                   // 1-indexed
    Fenwick(int n) { tree = new long[n + 1]; }
    void add(int i, long delta) {                // i is 1-based
        for (; i < tree.length; i += i & -i) tree[i] += delta;      // next block that covers i
    }
    long prefix(int i) {                         // sum of positions 1..i
        long total = 0;
        for (; i > 0; i -= i & -i) total += tree[i];                 // drop the lowest set bit
        return total;
    }
    long rangeSum(int l, int r) { return prefix(r) - prefix(l - 1); }
}
```

```javascript
class Fenwick {
    constructor(n) { this.tree = new Array(n + 1).fill(0); }    // 1-indexed
    add(i, delta) {                                              // i is 1-based
        for (; i < this.tree.length; i += i & -i) this.tree[i] += delta;
    }
    prefix(i) {                                                  // sum of positions 1..i
        let total = 0;
        for (; i > 0; i -= i & -i) total += this.tree[i];
        return total;
    }
    rangeSum(l, r) { return this.prefix(r) - this.prefix(l - 1); }
}

const fw = new Fenwick(6);
[3, 2, -1, 6, 5, 4].forEach((v, i) => fw.add(i + 1, v));
console.assert(fw.rangeSum(1, 6) === 19 && fw.rangeSum(2, 4) === 7);
fw.add(3, 10);
console.assert(fw.rangeSum(2, 4) === 17);
```

To **set** a value instead of adding to it, keep a copy of the array and add the difference: `add(i, new - old[i])`.

## Segment tree: the idea

A segment tree is a binary tree over the array. The root covers the whole range, each node's children cover its left and right halves, and leaves are single elements. Each node stores the answer (sum, min, max) for its range.

- **Update position `i`**: change the leaf, then recompute each ancestor from its two children: O(log n).
- **Query `l..r`**: any range splits into O(log n) nodes that exactly cover it; combine their values.

The compact **iterative** version stores the tree in an array of size `2n`. Leaves sit at `n .. 2n-1`, and node `p` has children `2p` and `2p+1`. To query `[l, r)`, move `l` and `r` up the tree together, taking a node whenever a boundary would skip it.

```python
class SegmentTree:
    def __init__(self, nums):
        self.n = len(nums)
        self.t = [0] * self.n + list(nums)     # leaves at n..2n-1
        for p in range(self.n - 1, 0, -1):
            self.t[p] = self.t[2 * p] + self.t[2 * p + 1]

    def update(self, i, value):                 # set nums[i] = value
        p = i + self.n
        self.t[p] = value
        while p > 1:
            p //= 2
            self.t[p] = self.t[2 * p] + self.t[2 * p + 1]

    def query(self, l, r):                      # sum of nums[l..r], inclusive
        total, l, r = 0, l + self.n, r + self.n + 1
        while l < r:
            if l & 1:                           # l is a right child: take it, move right
                total += self.t[l]; l += 1
            if r & 1:                           # r is a right child: take its left sibling
                r -= 1; total += self.t[r]
            l //= 2; r //= 2
        return total

st = SegmentTree([1, 3, 5])
assert st.query(0, 2) == 9
st.update(1, 2)
assert st.query(0, 2) == 8 and st.query(1, 2) == 7 and st.query(0, 0) == 1
```

```cpp
class SegmentTree {
    int n;
    vector<long long> t;
public:
    SegmentTree(const vector<int>& nums) : n(nums.size()), t(2 * nums.size()) {
        for (int i = 0; i < n; ++i) t[n + i] = nums[i];              // leaves at n..2n-1
        for (int p = n - 1; p > 0; --p) t[p] = t[2 * p] + t[2 * p + 1];
    }
    void update(int i, int value) {                                  // set nums[i] = value
        int p = i + n;
        t[p] = value;
        for (p /= 2; p >= 1; p /= 2) t[p] = t[2 * p] + t[2 * p + 1];
    }
    long long query(int l, int r) {                                  // sum of nums[l..r], inclusive
        long long total = 0;
        for (l += n, r += n + 1; l < r; l /= 2, r /= 2) {
            if (l & 1) total += t[l++];      // l is a right child: take it, move right
            if (r & 1) total += t[--r];      // r is a right child: take its left sibling
        }
        return total;
    }
};
```

```java
class SegmentTree {
    private final int n;
    private final long[] t;
    SegmentTree(int[] nums) {
        n = nums.length;
        t = new long[2 * n];
        for (int i = 0; i < n; i++) t[n + i] = nums[i];             // leaves at n..2n-1
        for (int p = n - 1; p > 0; p--) t[p] = t[2 * p] + t[2 * p + 1];
    }
    void update(int i, int value) {                                  // set nums[i] = value
        int p = i + n;
        t[p] = value;
        for (p /= 2; p >= 1; p /= 2) t[p] = t[2 * p] + t[2 * p + 1];
    }
    long query(int l, int r) {                                       // sum of nums[l..r], inclusive
        long total = 0;
        for (l += n, r += n + 1; l < r; l /= 2, r /= 2) {
            if ((l & 1) == 1) total += t[l++];   // l is a right child: take it, move right
            if ((r & 1) == 1) total += t[--r];   // r is a right child: take its left sibling
        }
        return total;
    }
}
```

```javascript
class SegmentTree {
    constructor(nums) {
        this.n = nums.length;
        this.t = new Array(this.n).fill(0).concat(nums);            // leaves at n..2n-1
        for (let p = this.n - 1; p > 0; p--) this.t[p] = this.t[2 * p] + this.t[2 * p + 1];
    }
    update(i, value) {                                               // set nums[i] = value
        let p = i + this.n;
        this.t[p] = value;
        for (p = Math.floor(p / 2); p >= 1; p = Math.floor(p / 2)) this.t[p] = this.t[2 * p] + this.t[2 * p + 1];
    }
    query(l, r) {                                                    // sum of nums[l..r], inclusive
        let total = 0;
        for (l += this.n, r += this.n + 1; l < r; l = Math.floor(l / 2), r = Math.floor(r / 2)) {
            if (l & 1) total += this.t[l++];
            if (r & 1) total += this.t[--r];
        }
        return total;
    }
}

const sg = new SegmentTree([1, 3, 5]);
console.assert(sg.query(0, 2) === 9);
sg.update(1, 2);
console.assert(sg.query(0, 2) === 8 && sg.query(1, 2) === 7);
```

To switch from sums to minimums, replace `+` with `min` and start `total` at infinity. The recursive version (node, node range, query range) is longer but easier to extend with **lazy propagation**, which lets you add a value to a whole range in O(log n). Learn it once you are comfortable with the basic tree.

## Counting inversions with a Fenwick tree

An **inversion** is a pair `i < j` with `nums[i] > nums[j]`. Merge sort counts them in O(n log n), and so does a Fenwick tree, in a way that generalises to many "how many earlier values are bigger or smaller" questions.

1. **Compress** values to ranks 1..m, because the tree is indexed by value, not position.
2. Walk the array from left to right. For each value with rank `r`, the number of earlier values **greater** than it is `seen_so_far - prefix(r)`.
3. Then `add(r, 1)`.

```python
def count_inversions(nums):
    rank = {v: i + 1 for i, v in enumerate(sorted(set(nums)))}   # compress to 1..m
    tree = [0] * (len(rank) + 1)
    inversions = 0
    for seen, v in enumerate(nums):
        r = rank[v]
        i, not_bigger = r, 0
        while i > 0:                          # earlier values with rank <= r
            not_bigger += tree[i]
            i -= i & -i
        inversions += seen - not_bigger       # earlier values strictly bigger
        i = r
        while i < len(tree):
            tree[i] += 1
            i += i & -i
    return inversions

assert count_inversions([2, 4, 1, 3, 5]) == 3   # (2,1), (4,1), (4,3)
assert count_inversions([5, 4, 3, 2, 1]) == 10
assert count_inversions([1, 1, 1]) == 0
```

**Count of Smaller Numbers After Self** is the mirror image: walk from right to left and ask `prefix(r - 1)`. **Reverse Pairs** (count `i < j` with `nums[i] > 2 * nums[j]`) uses the same walk, with a binary search to find the rank of `2 * nums[j]`.

## Which one to use

| Need | Use |
| --- | --- |
| Range sum, array never changes | prefix sums |
| Point updates and prefix or range sums | Fenwick tree |
| Range min or max with updates | segment tree |
| Add to a whole range, then query | segment tree with lazy propagation, or a Fenwick tree on the difference array |
| Count earlier values that are smaller or bigger | Fenwick tree over compressed values |

## Practice

1. Range Sum Query Immutable: plain prefix sums, the baseline.
2. Range Sum Query Mutable: a Fenwick tree or a segment tree.
3. Count Inversions: compress values, then a Fenwick walk.
4. Count of Smaller Numbers After Self: the walk from the right.
5. Reverse Pairs: the walk plus a binary search, or merge sort.

## Keep learning

- [Fenwick tree on Wikipedia](https://en.wikipedia.org/wiki/Fenwick_tree): the original idea and its operations.
- [Segment tree on Wikipedia](https://en.wikipedia.org/wiki/Segment_tree): the structure and its uses.
- [Range Sum Query Mutable on LeetCode](https://leetcode.com/problems/range-sum-query-mutable/): try both structures on the same problem.
