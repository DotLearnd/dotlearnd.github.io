---
title: DP with states and intervals: stocks, balloons and cuts
summary: Two DP shapes that look unusual at first. State-machine DP tracks what you are holding (the stock problems), and interval DP solves ranges by choosing the last split (burst balloons, matrix chain, cutting a stick).
level: advanced
minutes: 18
problems: best-time-to-buy-and-sell-stock-with-cooldown, best-time-to-buy-and-sell-stock-with-transaction-fee, best-time-to-buy-and-sell-stock-iii, best-time-to-buy-and-sell-stock-iv, matrix-chain-multiplication, burst-balloons, minimum-cost-to-cut-a-stick, palindrome-partitioning-ii, stone-game, predict-the-winner
---
Some DP problems do not fit "position `i` in an array" or "prefix of two strings". This lesson covers two shapes that show up in harder interviews. **State-machine DP** adds a small extra state, such as "am I holding a share?", and moves between states each day. **Interval DP** solves a range `[i, j]` by trying every place it could split, and the key insight is often to think about which choice happens *last*.

## State-machine DP: the stock problems

All the "Best Time to Buy and Sell Stock" problems share one model. On each day you are in one of a few states, and each action moves you between them:

```flow
title: Stock with cooldown
Free -> Holding: buy (pay price)
Holding -> Holding: wait
Holding -> Cooldown: sell (receive price)
Cooldown -> Free: wait one day
Free -> Free: wait
note: Each state keeps the best profit possible if you end today in that state.
```

Keep one number per state: the best profit if today ends in that state. Each day, compute the new numbers from yesterday's.

**With cooldown**: after selling you must wait one day before buying.

- `hold = max(hold, free - price)`: keep holding, or buy today from free.
- `cool = hold_before + price`: sell today.
- `free = max(free, cool_before)`: stay free, or come out of cooldown.

The answer is the best of being free or in cooldown on the last day (holding a share at the end is never better).

```python
def max_profit_cooldown(prices):
    hold, cool, free = float("-inf"), float("-inf"), 0
    for p in prices:
        hold, cool, free = max(hold, free - p), hold + p, max(free, cool)
    return max(cool, free)

assert max_profit_cooldown([1, 2, 3, 0, 2]) == 3      # buy 1, sell 2, cool, buy 0, sell 2
assert max_profit_cooldown([1]) == 0
assert max_profit_cooldown([5, 4, 3]) == 0
```

```cpp
int maxProfitCooldown(const vector<int>& prices) {
    long long hold = LLONG_MIN / 2, cool = LLONG_MIN / 2, freeNow = 0;
    for (int p : prices) {
        long long h = max(hold, freeNow - p), c = hold + p, f = max(freeNow, cool);
        hold = h; cool = c; freeNow = f;
    }
    return (int)max(cool, freeNow);
}
```

```java
class Solution {
    int maxProfitCooldown(int[] prices) {
        long hold = Long.MIN_VALUE / 2, cool = Long.MIN_VALUE / 2, free = 0;
        for (int p : prices) {
            long h = Math.max(hold, free - p), c = hold + p, f = Math.max(free, cool);
            hold = h; cool = c; free = f;
        }
        return (int) Math.max(cool, free);
    }
}
```

```javascript
function maxProfitCooldown(prices) {
    let hold = -Infinity, cool = -Infinity, free = 0;
    for (const p of prices) [hold, cool, free] = [Math.max(hold, free - p), hold + p, Math.max(free, cool)];
    return Math.max(cool, free);
}

console.assert(maxProfitCooldown([1, 2, 3, 0, 2]) === 3);
console.assert(maxProfitCooldown([5, 4, 3]) === 0);
```

All three new values are computed from yesterday's values at once, which is why the code updates them together. Updating `hold` first and then using the new `hold` for `cool` would let you buy and sell on the same day.

The other stock problems change only the states:

- **Transaction fee**: two states, `hold` and `free`; subtract the fee when you sell.
- **At most two transactions (III)**: four states, `buy1, sell1, buy2, sell2`, each built from the one before it.
- **At most k transactions (IV)**: arrays `buy[t]` and `sell[t]` for `t = 1..k`. If `k ≥ n/2`, the limit never binds, so just add every price rise.

## Interval DP: think about the last move

In interval DP the state is a range, `dp[i][j]`, and you fill it by **length**, short ranges first. For each range you try every split point `k` and combine `dp[i][k]` with `dp[k][j]` plus the cost of that split. That makes it O(n³).

The hard part is choosing what `k` means. **Burst Balloons** is the classic example. You burst balloons one by one; bursting balloon `k` earns `left × k × right` using its current neighbours. Thinking about which balloon to burst **first** fails, because the neighbours change. Think about which balloon is burst **last** in the range instead: when `k` is last inside `(i, j)`, its neighbours at that moment are exactly `i` and `j`, and the two sides become independent problems.

- Pad the array with a 1 at each end.
- `dp[i][j]` = most coins from bursting every balloon strictly between `i` and `j`.
- `dp[i][j] = max over k in (i, j) of dp[i][k] + nums[i] × nums[k] × nums[j] + dp[k][j]`.

```python
def max_coins(nums):
    a = [1] + nums + [1]
    n = len(a)
    dp = [[0] * n for _ in range(n)]
    for length in range(2, n):                 # distance from i to j
        for i in range(n - length):
            j = i + length
            for k in range(i + 1, j):          # k is the last balloon burst in (i, j)
                dp[i][j] = max(dp[i][j], dp[i][k] + a[i] * a[k] * a[j] + dp[k][j])
    return dp[0][n - 1]

assert max_coins([3, 1, 5, 8]) == 167
assert max_coins([1, 5]) == 10
```

```cpp
int maxCoins(const vector<int>& nums) {
    vector<int> a{1};
    a.insert(a.end(), nums.begin(), nums.end());
    a.push_back(1);
    int n = a.size();
    vector<vector<int>> dp(n, vector<int>(n, 0));
    for (int len = 2; len < n; ++len)
        for (int i = 0; i + len < n; ++i) {
            int j = i + len;
            for (int k = i + 1; k < j; ++k)        // k is the last balloon burst in (i, j)
                dp[i][j] = max(dp[i][j], dp[i][k] + a[i] * a[k] * a[j] + dp[k][j]);
        }
    return dp[0][n - 1];
}
```

```java
class Solution {
    int maxCoins(int[] nums) {
        int n = nums.length + 2;
        int[] a = new int[n];
        a[0] = a[n - 1] = 1;
        System.arraycopy(nums, 0, a, 1, nums.length);
        int[][] dp = new int[n][n];
        for (int len = 2; len < n; len++)
            for (int i = 0; i + len < n; i++) {
                int j = i + len;
                for (int k = i + 1; k < j; k++)    // k is the last balloon burst in (i, j)
                    dp[i][j] = Math.max(dp[i][j], dp[i][k] + a[i] * a[k] * a[j] + dp[k][j]);
            }
        return dp[0][n - 1];
    }
}
```

```javascript
function maxCoins(nums) {
    const a = [1, ...nums, 1], n = a.length;
    const dp = Array.from({ length: n }, () => Array(n).fill(0));
    for (let len = 2; len < n; len++)
        for (let i = 0; i + len < n; i++) {
            const j = i + len;
            for (let k = i + 1; k < j; k++)        // k is the last balloon burst in (i, j)
                dp[i][j] = Math.max(dp[i][j], dp[i][k] + a[i] * a[k] * a[j] + dp[k][j]);
        }
    return dp[0][n - 1];
}

console.assert(maxCoins([3, 1, 5, 8]) === 167);
```

## Interval DP with costs: cutting a stick

**Minimum Cost to Cut a Stick**: a stick of length `n` must be cut at given positions; each cut costs the current length of the piece being cut. Choose the order to minimise the total.

The same "last move" idea, written as "first cut" for a piece: sort the cut positions and add `0` and `n` as ends. For the piece between cut points `i` and `j`, whichever cut `k` you make first costs `cuts[j] - cuts[i]` and splits the piece into two smaller ones.

```python
def min_cost_cut(n, cuts):
    c = [0] + sorted(cuts) + [n]
    m = len(c)
    dp = [[0] * m for _ in range(m)]
    for length in range(2, m):
        for i in range(m - length):
            j = i + length
            dp[i][j] = min(dp[i][k] + dp[k][j] for k in range(i + 1, j)) + c[j] - c[i]
    return dp[0][m - 1]

assert min_cost_cut(7, [1, 3, 4, 5]) == 16
assert min_cost_cut(9, [5, 6, 1, 4, 2]) == 22
```

```cpp
int minCostCut(int n, vector<int> cuts) {
    sort(cuts.begin(), cuts.end());
    vector<int> c{0};
    c.insert(c.end(), cuts.begin(), cuts.end());
    c.push_back(n);
    int m = c.size();
    vector<vector<int>> dp(m, vector<int>(m, 0));
    for (int len = 2; len < m; ++len)
        for (int i = 0; i + len < m; ++i) {
            int j = i + len, best = INT_MAX;
            for (int k = i + 1; k < j; ++k) best = min(best, dp[i][k] + dp[k][j]);
            dp[i][j] = best + c[j] - c[i];
        }
    return dp[0][m - 1];
}
```

```java
class Solution {
    int minCostCut(int n, int[] cuts) {
        int[] sorted = cuts.clone();
        Arrays.sort(sorted);
        int m = sorted.length + 2;
        int[] c = new int[m];
        c[m - 1] = n;
        System.arraycopy(sorted, 0, c, 1, sorted.length);
        int[][] dp = new int[m][m];
        for (int len = 2; len < m; len++)
            for (int i = 0; i + len < m; i++) {
                int j = i + len, best = Integer.MAX_VALUE;
                for (int k = i + 1; k < j; k++) best = Math.min(best, dp[i][k] + dp[k][j]);
                dp[i][j] = best + c[j] - c[i];
            }
        return dp[0][m - 1];
    }
}
```

```javascript
function minCostCut(n, cuts) {
    const c = [0, ...[...cuts].sort((x, y) => x - y), n], m = c.length;
    const dp = Array.from({ length: m }, () => Array(m).fill(0));
    for (let len = 2; len < m; len++)
        for (let i = 0; i + len < m; i++) {
            const j = i + len;
            let best = Infinity;
            for (let k = i + 1; k < j; k++) best = Math.min(best, dp[i][k] + dp[k][j]);
            dp[i][j] = best + c[j] - c[i];
        }
    return dp[0][m - 1];
}

console.assert(minCostCut(7, [1, 3, 4, 5]) === 16);
```

**Matrix Chain Multiplication** is exactly this table: the cost of a split is the product of the three dimensions at the ends and the split point.

## Games on intervals

**Stone Game** and **Predict the Winner** have two players taking from either end of an array. Let `dp[i][j]` be the best **difference** (my score minus yours) the player to move can get on `nums[i..j]`. Taking the left end gives `nums[i] - dp[i+1][j]`, because after your move the opponent becomes the player to move. Take the better end; the first player wins if `dp[0][n-1] >= 0`. Storing a difference instead of two scores keeps the table one number per range.

## Practice

1. Stock with Transaction Fee, then with Cooldown: two and three states.
2. Stock III and Stock IV: transaction counts as part of the state.
3. Predict the Winner and Stone Game: interval DP storing a score difference.
4. Minimum Cost to Cut a Stick and Matrix Chain Multiplication: classic split costs.
5. Burst Balloons: choose the last balloon.
6. Palindrome Partitioning II: interval table of palindromes plus a 1D DP of cuts.

## Keep learning

- [Dynamic programming on cp-algorithms](https://cp-algorithms.com/dynamic_programming/intro-to-dp.html): states and transitions explained with examples.
- [Burst Balloons on LeetCode](https://leetcode.com/problems/burst-balloons/): the best problem for practising the "last move" view.
- [Best Time to Buy and Sell Stock IV on LeetCode](https://leetcode.com/problems/best-time-to-buy-and-sell-stock-iv/): the general version of the stock state machine.
