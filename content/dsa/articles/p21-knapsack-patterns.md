---
title: Knapsack patterns: 0/1, unbounded and counting
summary: Many "pick some items" problems are knapsack in disguise. Learn the one-array 0/1 and unbounded loops, why the loop direction matters, and how to turn Target Sum and Partition into subset counting.
level: advanced
minutes: 17
problems: 0-1-knapsack, unbounded-knapsack, subset-sum-problem, partition-equal-subset-sum, coin-change, coin-change-ii, target-sum, ones-and-zeroes, last-stone-weight-ii, rod-cutting
---
The knapsack problem is simple to state: you have items with weights and values and a bag that holds a limited weight, so which items do you pack to get the most value? What makes it important is how many interview questions are knapsack in disguise: "can this array split into two equal halves?", "how many ways can coins make this amount?", "how many ways can plus and minus signs reach a target?". This lesson teaches two loops that solve all of them, and the single detail, loop direction, that separates them.

## The 0/1 knapsack

Each item can be taken **at most once**.

- State: `best[i][w]` is the most value using the first `i` items with capacity `w`.
- Choice: skip item `i` (`best[i-1][w]`) or take it, if it fits (`best[i-1][w - weight] + value`).
- Base: no items gives 0.

Row `i` only reads row `i-1`, so one array is enough, **if** you loop capacities from high to low. Going downwards, `best[w - weight]` still holds the previous row's value, which means "before this item was considered", so the item cannot be used twice.

```python
def knapsack_01(weights, values, cap):
    best = [0] * (cap + 1)
    for wt, val in zip(weights, values):
        for w in range(cap, wt - 1, -1):          # high to low: each item once
            best[w] = max(best[w], best[w - wt] + val)
    return best[cap]

assert knapsack_01([1, 3, 4, 5], [1, 4, 5, 7], 7) == 9      # items of weight 3 and 4
assert knapsack_01([5], [10], 4) == 0
```

```cpp
int knapsack01(const vector<int>& wts, const vector<int>& vals, int cap) {
    vector<int> best(cap + 1, 0);
    for (size_t i = 0; i < wts.size(); ++i)
        for (int w = cap; w >= wts[i]; --w)           // high to low: each item once
            best[w] = max(best[w], best[w - wts[i]] + vals[i]);
    return best[cap];
}
```

```java
class Solution {
    int knapsack01(int[] wts, int[] vals, int cap) {
        int[] best = new int[cap + 1];
        for (int i = 0; i < wts.length; i++)
            for (int w = cap; w >= wts[i]; w--)            // high to low: each item once
                best[w] = Math.max(best[w], best[w - wts[i]] + vals[i]);
        return best[cap];
    }
}
```

```javascript
function knapsack01(wts, vals, cap) {
    const best = Array(cap + 1).fill(0);
    for (let i = 0; i < wts.length; i++)
        for (let w = cap; w >= wts[i]; w--)               // high to low: each item once
            best[w] = Math.max(best[w], best[w - wts[i]] + vals[i]);
    return best[cap];
}

console.assert(knapsack01([1, 3, 4, 5], [1, 4, 5, 7], 7) === 9);
```

Time is O(n × capacity) and memory O(capacity). Note that this is **pseudo-polynomial**: it depends on the size of the capacity number, not just how many items there are. With a capacity of a billion, this table is too big, and you need another idea.

## The unbounded knapsack

Each item can be used **any number of times**, as with coins of each value or rod pieces of each length.

Change one thing: loop capacities from **low to high**. Now `best[w - weight]` may already include this item, which is exactly what "use it again" means.

**Coin Change II** asks how many *combinations* of coins make an amount. That is counting, so combine with `+` and start with `ways[0] = 1`. Loop over coins on the outside so that each combination is counted once, in coin order; if you put amounts on the outside you count *orderings* instead (1+2 and 2+1 separately), which is a different problem, Combination Sum IV.

```python
def coin_change_ways(amount, coins):
    ways = [1] + [0] * amount
    for coin in coins:                    # coins outside: combinations, not orderings
        for a in range(coin, amount + 1):  # low to high: a coin can repeat
            ways[a] += ways[a - coin]
    return ways[amount]

assert coin_change_ways(5, [1, 2, 5]) == 4      # 5, 2+2+1, 2+1+1+1, 1+1+1+1+1
assert coin_change_ways(3, [2]) == 0
assert coin_change_ways(0, [7]) == 1
```

```cpp
long long coinChangeWays(int amount, const vector<int>& coins) {
    vector<long long> ways(amount + 1, 0);
    ways[0] = 1;
    for (int coin : coins)                   // coins outside: combinations, not orderings
        for (int a = coin; a <= amount; ++a) // low to high: a coin can repeat
            ways[a] += ways[a - coin];
    return ways[amount];
}
```

```java
class Solution {
    long coinChangeWays(int amount, int[] coins) {
        long[] ways = new long[amount + 1];
        ways[0] = 1;
        for (int coin : coins)                   // coins outside: combinations, not orderings
            for (int a = coin; a <= amount; a++) // low to high: a coin can repeat
                ways[a] += ways[a - coin];
        return ways[amount];
    }
}
```

```javascript
function coinChangeWays(amount, coins) {
    const ways = [1, ...Array(amount).fill(0)];
    for (const coin of coins)                    // coins outside: combinations, not orderings
        for (let a = coin; a <= amount; a++)     // low to high: a coin can repeat
            ways[a] += ways[a - coin];
    return ways[amount];
}

console.assert(coinChangeWays(5, [1, 2, 5]) === 4);
console.assert(coinChangeWays(3, [2]) === 0);
```

**Coin Change** (fewest coins) is the same loop with `min` and `1 +`, starting from `0` at amount 0 and infinity elsewhere. **Rod Cutting** is the unbounded loop with `max`.

| Problem | Items reusable? | Capacity loop | Combine |
|---|---|---|---|
| 0/1 knapsack, Partition, Target Sum | No | high to low | max, or, + |
| Unbounded knapsack, Coin Change, Rod Cutting | Yes | low to high | max, min, + |

## Disguised knapsack: Target Sum

**Target Sum**: put `+` or `-` in front of each number so the total equals `target`. How many ways?

Split the numbers into the plus group `P` and the minus group `M`. Then `P - M = target` and `P + M = total`, so `P = (total + target) / 2`. The question becomes: **how many subsets add up to P?**, a 0/1 counting knapsack. If `total + target` is odd or negative, the answer is 0.

```python
def find_target_sum_ways(nums, target):
    total = sum(nums)
    if (total + target) % 2 or abs(target) > total:
        return 0
    goal = (total + target) // 2
    ways = [1] + [0] * goal
    for x in nums:
        for s in range(goal, x - 1, -1):      # 0/1: high to low
            ways[s] += ways[s - x]
    return ways[goal]

assert find_target_sum_ways([1, 1, 1, 1, 1], 3) == 5
assert find_target_sum_ways([1], 2) == 0
assert find_target_sum_ways([0, 0, 1], 1) == 4     # zeros can take either sign
```

```cpp
int findTargetSumWays(const vector<int>& nums, int target) {
    int total = accumulate(nums.begin(), nums.end(), 0);
    if (abs(target) > total || (total + target) % 2) return 0;
    int goal = (total + target) / 2;
    vector<int> ways(goal + 1, 0);
    ways[0] = 1;
    for (int x : nums)
        for (int s = goal; s >= x; --s)       // 0/1: high to low
            ways[s] += ways[s - x];
    return ways[goal];
}
```

```java
class Solution {
    int findTargetSumWays(int[] nums, int target) {
        int total = Arrays.stream(nums).sum();
        if (Math.abs(target) > total || (total + target) % 2 != 0) return 0;
        int goal = (total + target) / 2;
        int[] ways = new int[goal + 1];
        ways[0] = 1;
        for (int x : nums)
            for (int s = goal; s >= x; s--)       // 0/1: high to low
                ways[s] += ways[s - x];
        return ways[goal];
    }
}
```

```javascript
function findTargetSumWays(nums, target) {
    const total = nums.reduce((a, b) => a + b, 0);
    if (Math.abs(target) > total || (total + target) % 2 !== 0) return 0;
    const goal = (total + target) / 2;
    const ways = [1, ...Array(goal).fill(0)];
    for (const x of nums)
        for (let s = goal; s >= x; s--)           // 0/1: high to low
            ways[s] += ways[s - x];
    return ways[goal];
}

console.assert(findTargetSumWays([1, 1, 1, 1, 1], 3) === 5);
console.assert(findTargetSumWays([0, 0, 1], 1) === 4);
```

The zero case is a nice check: each 0 can be `+0` or `-0`, which doubles the count. The loop handles it because `s >= 0` includes `s = 0`, so `ways[0]` doubles for each zero.

**Partition Equal Subset Sum** is the yes-or-no version: is there a subset summing to `total / 2`? **Last Stone Weight II** asks for the subset sum closest to `total / 2`, then the answer is `total - 2 × that sum`.

## Two capacities: Ones and Zeroes

**Ones and Zeroes** gives binary strings and limits of `m` zeros and `n` ones. What is the largest number of strings you can pick? Each string is an item with two weights, so the table has two capacity dimensions, `best[zeros][ones]`, and both loops run high to low for the 0/1 rule. The time is O(strings × m × n).

## How to spot a knapsack

- You pick a **subset** (or a multiset) of items.
- There is a **budget** or target: a weight, a sum, a count.
- The answer is a best value, a count, or yes or no.

Then ask: can an item be reused? That decides the loop direction. And is the question about combinations or orderings? That decides which loop is outside.

## Practice

1. 0/1 Knapsack and Subset Sum: the basic high-to-low loop.
2. Partition Equal Subset Sum: subset sum to half the total.
3. Coin Change and Coin Change II: unbounded, with min and with +.
4. Target Sum: turn signs into a subset count.
5. Last Stone Weight II: closest subset sum to half.
6. Ones and Zeroes: two capacities.
7. Unbounded Knapsack and Rod Cutting: unbounded with max.

## Keep learning

- [Knapsack problem on cp-algorithms](https://cp-algorithms.com/dynamic_programming/knapsack.html): 0/1, complete and bounded knapsack with proofs of the loop order.
- [Coin Change II on LeetCode](https://leetcode.com/problems/coin-change-ii/): check that swapping the loops changes the answer.
- [Target Sum on LeetCode](https://leetcode.com/problems/target-sum/): the classic reduction to subset counting.
