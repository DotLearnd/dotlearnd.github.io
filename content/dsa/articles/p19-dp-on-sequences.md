---
title: DP on sequences: take or skip, decode, break
summary: Three one-dimensional DP patterns that cover most array and string questions: take-or-skip choices, counting ways to read a string, and checking whether a string splits into dictionary words.
level: intermediate
minutes: 16
problems: house-robber-ii, decode-ways, word-break, min-cost-climbing-stairs, n-th-tribonacci-number, perfect-squares, combination-sum-iv, solving-questions-with-brainpower, longest-string-chain
---
Most one-dimensional DP problems ask the same kind of question about position `i` of an array or string: "what is the best (or how many ways) if I start here, or end here?". Once you can say that question in words, the code is a short loop. This lesson works through three shapes you will meet again and again: **take or skip**, **count the ways**, and **can it be split**. It builds on the recipe in the main dynamic programming lesson: define the state, write the choices, set the base cases, then add memory.

## Pattern 1: take or skip

You walk along the array, and at each element you either use it or not. Using it usually blocks something nearby, like an adjacent house in House Robber, or the next few questions in "Solving Questions With Brainpower".

**House Robber II** adds a twist: the houses stand in a circle, so the first and last are neighbours. The trick is to break the circle into two straight lines. Either you never rob the last house (solve houses `0..n-2`), or you never rob the first (solve `1..n-1`). The answer is the better of the two.

- State: `best(i)` is the most you can rob from the first `i` houses of a line.
- Choice: skip house `i` and keep `best(i-1)`, or rob it and add it to `best(i-2)`.
- Base: no houses gives 0.

```python
def rob_line(houses):
    prev2 = prev1 = 0                   # best two steps back, one step back
    for x in houses:
        prev2, prev1 = prev1, max(prev1, prev2 + x)
    return prev1

def rob_circle(nums):
    if len(nums) == 1:
        return nums[0]
    return max(rob_line(nums[:-1]), rob_line(nums[1:]))

assert rob_circle([2, 3, 2]) == 3
assert rob_circle([1, 2, 3, 1]) == 4
assert rob_circle([5]) == 5
```

```cpp
int robLine(const vector<int>& h, int lo, int hi) {   // houses lo..hi inclusive
    int prev2 = 0, prev1 = 0;
    for (int i = lo; i <= hi; ++i) {
        int cur = max(prev1, prev2 + h[i]);
        prev2 = prev1;
        prev1 = cur;
    }
    return prev1;
}

int robCircle(const vector<int>& nums) {
    int n = nums.size();
    if (n == 1) return nums[0];
    return max(robLine(nums, 0, n - 2), robLine(nums, 1, n - 1));
}
```

```java
class Solution {
    int robCircle(int[] nums) {
        int n = nums.length;
        if (n == 1) return nums[0];
        return Math.max(robLine(nums, 0, n - 2), robLine(nums, 1, n - 1));
    }

    private int robLine(int[] h, int lo, int hi) {   // houses lo..hi inclusive
        int prev2 = 0, prev1 = 0;
        for (int i = lo; i <= hi; i++) {
            int cur = Math.max(prev1, prev2 + h[i]);
            prev2 = prev1;
            prev1 = cur;
        }
        return prev1;
    }
}
```

```javascript
function robLine(h, lo, hi) {           // houses lo..hi inclusive
    let prev2 = 0, prev1 = 0;
    for (let i = lo; i <= hi; i++) {
        [prev2, prev1] = [prev1, Math.max(prev1, prev2 + h[i])];
    }
    return prev1;
}

function robCircle(nums) {
    const n = nums.length;
    if (n === 1) return nums[0];
    return Math.max(robLine(nums, 0, n - 2), robLine(nums, 1, n - 1));
}

console.assert(robCircle([2, 3, 2]) === 3);
console.assert(robCircle([1, 2, 3, 1]) === 4);
```

Each line only looks two steps back, so two variables replace the whole table and memory drops from O(n) to O(1). Time is O(n).

> **Common mistake:** Trying to track "did I rob the first house?" inside one loop. Splitting into two straight problems is simpler and easy to explain.

The same shape solves many questions. In **Solving Questions With Brainpower**, taking question `i` earns its points but skips the next `brainpower[i]` questions, so work from the back: `best(i) = max(best(i+1), points[i] + best(i + brainpower[i] + 1))`.

## Pattern 2: count the ways

Here the question is "how many ways", so choices **add** instead of compete with `max`.

**Decode Ways**: a string of digits is a message where `1` means A and `26` means Z. How many ways can you read it? `"226"` reads as 2-2-6, 22-6 or 2-26, so the answer is 3.

- State: `ways(i)` is the number of ways to read the first `i` characters.
- Choices: the last letter used one digit (`s[i-1]`, valid if it is not `0`), or two digits (`s[i-2..i-1]`, valid if it is between 10 and 26).
- Base: `ways(0) = 1`, one way to read nothing. This "empty counts as one" base case is what makes counting DPs work.

```python
def num_decodings(s):
    prev2, prev1 = 0, 1                 # ways(i-2), ways(i-1); ways(0) = 1
    for i in range(1, len(s) + 1):
        cur = 0
        if s[i - 1] != "0":
            cur += prev1                # last letter is one digit
        if i >= 2 and 10 <= int(s[i - 2:i]) <= 26:
            cur += prev2                # last letter is two digits
        prev2, prev1 = prev1, cur
    return prev1

assert num_decodings("226") == 3
assert num_decodings("06") == 0
assert num_decodings("11106") == 2
```

```cpp
int numDecodings(const string& s) {
    int prev2 = 0, prev1 = 1;                 // ways(i-2), ways(i-1); ways(0) = 1
    for (size_t i = 1; i <= s.size(); ++i) {
        int cur = 0;
        if (s[i - 1] != '0') cur += prev1;    // last letter is one digit
        if (i >= 2) {
            int two = (s[i - 2] - '0') * 10 + (s[i - 1] - '0');
            if (two >= 10 && two <= 26) cur += prev2;   // last letter is two digits
        }
        prev2 = prev1;
        prev1 = cur;
    }
    return prev1;
}
```

```java
class Solution {
    int numDecodings(String s) {
        int prev2 = 0, prev1 = 1;                  // ways(i-2), ways(i-1); ways(0) = 1
        for (int i = 1; i <= s.length(); i++) {
            int cur = 0;
            if (s.charAt(i - 1) != '0') cur += prev1;
            if (i >= 2) {
                int two = (s.charAt(i - 2) - '0') * 10 + (s.charAt(i - 1) - '0');
                if (two >= 10 && two <= 26) cur += prev2;
            }
            prev2 = prev1;
            prev1 = cur;
        }
        return prev1;
    }
}
```

```javascript
function numDecodings(s) {
    let prev2 = 0, prev1 = 1;               // ways(i-2), ways(i-1); ways(0) = 1
    for (let i = 1; i <= s.length; i++) {
        let cur = 0;
        if (s[i - 1] !== '0') cur += prev1;
        if (i >= 2) {
            const two = Number(s.slice(i - 2, i));
            if (two >= 10 && two <= 26) cur += prev2;
        }
        [prev2, prev1] = [prev1, cur];
    }
    return prev1;
}

console.assert(numDecodings('226') === 3);
console.assert(numDecodings('06') === 0);
```

Zeros are where most bugs hide: `"0"` alone is not a letter, and `"06"` is not 6. Test both before you finish.

The counting pattern is the same as Climbing Stairs, with conditions on each step. **Combination Sum IV** ("how many ordered ways to add numbers to reach a target") is the same again: `ways(t) = sum of ways(t - x)` for each number `x <= t`, with `ways(0) = 1`.

## Pattern 3: can it be split?

**Word Break**: can the string `"leetcode"` be split into words from a dictionary such as `["leet", "code"]`? Here the answer is yes or no, so choices combine with **or**.

- State: `ok(i)` is true if the first `i` characters can be split.
- Choice: try every last word `s[j..i-1]`; if it is in the dictionary and `ok(j)` is true, then `ok(i)` is true.
- Base: `ok(0) = true`, the empty prefix is fine.

```python
def word_break(s, words):
    dictionary = set(words)
    longest = max(map(len, dictionary), default=0)
    ok = [True] + [False] * len(s)
    for i in range(1, len(s) + 1):
        for j in range(max(0, i - longest), i):     # only words that could fit
            if ok[j] and s[j:i] in dictionary:
                ok[i] = True
                break
    return ok[len(s)]

assert word_break("leetcode", ["leet", "code"])
assert word_break("applepenapple", ["apple", "pen"])
assert not word_break("catsandog", ["cats", "dog", "sand", "and", "cat"])
```

```cpp
bool wordBreak(const string& s, const vector<string>& words) {
    unordered_set<string> dict(words.begin(), words.end());
    size_t longest = 0;
    for (auto& w : words) longest = max(longest, w.size());
    vector<bool> ok(s.size() + 1, false);
    ok[0] = true;
    for (size_t i = 1; i <= s.size(); ++i)
        for (size_t j = i > longest ? i - longest : 0; j < i; ++j)
            if (ok[j] && dict.count(s.substr(j, i - j))) { ok[i] = true; break; }
    return ok[s.size()];
}
```

```java
class Solution {
    boolean wordBreak(String s, List<String> words) {
        Set<String> dict = new HashSet<>(words);
        int longest = 0;
        for (String w : words) longest = Math.max(longest, w.length());
        boolean[] ok = new boolean[s.length() + 1];
        ok[0] = true;
        for (int i = 1; i <= s.length(); i++)
            for (int j = Math.max(0, i - longest); j < i; j++)
                if (ok[j] && dict.contains(s.substring(j, i))) { ok[i] = true; break; }
        return ok[s.length()];
    }
}
```

```javascript
function wordBreak(s, words) {
    const dict = new Set(words);
    const longest = Math.max(0, ...words.map(w => w.length));
    const ok = [true, ...Array(s.length).fill(false)];
    for (let i = 1; i <= s.length; i++)
        for (let j = Math.max(0, i - longest); j < i; j++)
            if (ok[j] && dict.has(s.slice(j, i))) { ok[i] = true; break; }
    return ok[s.length];
}

console.assert(wordBreak('leetcode', ['leet', 'code']));
console.assert(!wordBreak('catsandog', ['cats', 'dog', 'sand', 'and', 'cat']));
```

Without the `longest` bound this is O(n²) substring checks, each costing up to O(n), so O(n³) in the worst case. Limiting `j` to the longest word length makes it O(n · L²) for word length L, which is much faster for real dictionaries. A trie of the words gives the same speed-up without building substrings.

## Choosing min, max, count or or

The three patterns differ only in how they **combine** choices:

| Question asks for | Combine with | Base case for "nothing" |
|---|---|---|
| Best value | `max` or `min` | 0 (or infinity for min) |
| Number of ways | `+` | 1 |
| Is it possible | `or` | true |

Problems like **Perfect Squares** ("fewest squares that sum to n") are the min version of Combination Sum IV: `least(t) = 1 + min(least(t - k²))` with `least(0) = 0`.

## Practice

Work through these in order; each adds one small twist:

1. Min Cost Climbing Stairs and N-th Tribonacci Number: plain recurrences.
2. House Robber II: break a circle into two lines.
3. Decode Ways: counting with conditions and zeros.
4. Combination Sum IV and Perfect Squares: the same loop with `+` and with `min`.
5. Word Break: an `or` DP with an inner loop over last words.
6. Solving Questions With Brainpower: take or skip with a variable jump.
7. Longest String Chain: sort by length, then a DP over words.

## Keep learning

- [Introduction to dynamic programming on cp-algorithms](https://cp-algorithms.com/dynamic_programming/intro-to-dp.html): states, transitions and memoisation explained with examples.
- [Decode Ways on LeetCode](https://leetcode.com/problems/decode-ways/): try the zero cases before you look at hints.
- [Word Break on LeetCode](https://leetcode.com/problems/word-break/): a classic check that you can write an `or` DP.
