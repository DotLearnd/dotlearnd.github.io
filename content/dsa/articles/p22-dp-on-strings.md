---
title: DP on strings: palindromes, subsequences and matching
summary: Two-index string DP beyond LCS: longest palindromic subsequence, counting distinct subsequences, and wildcard matching, with the shared table shape, the base cases that trip people up, and how to rebuild the answer string.
level: advanced
minutes: 18
problems: longest-palindromic-subsequence, minimum-insertion-steps-to-make-a-string-palindrome, distinct-subsequences, wildcard-matching, regular-expression-matching, shortest-common-supersequence, delete-operation-for-two-strings, minimum-ascii-delete-sum-for-two-strings, interleaving-string, longest-common-substring
---
The main DP lesson showed longest common subsequence and edit distance. Almost every other "two strings" or "one string, two ends" problem uses the same table: `dp[i][j]` is the answer for a prefix of the first string and a prefix of the second (or for the substring between `i` and `j`). What changes is the rule for when characters match and when they do not. This lesson works through three such rules, then shows how to read the answer string back out of the table.

## The shared shape

- **Two strings**: `dp[i][j]` answers the question for `a[0..i)` and `b[0..j)`. The table is `(len(a)+1) × (len(b)+1)` so that row 0 and column 0 mean "empty prefix".
- **One string, two ends**: `dp[i][j]` answers it for the substring `s[i..j]`. You fill it by length, short substrings first.
- At each cell, compare the last characters (`a[i-1]` and `b[j-1]`, or `s[i]` and `s[j]`) and combine smaller cells.

Most bugs are in **row 0 and column 0**. Before writing the loops, say in words what the answer is when one side is empty.

## Longest palindromic subsequence

Find the length of the longest subsequence of `s` that reads the same both ways. For `"bbbab"` it is 4 (`"bbbb"`).

- State: `dp[i][j]` = longest palindromic subsequence inside `s[i..j]`.
- If `s[i] == s[j]`, both ends can wrap a palindrome: `dp[i][j] = dp[i+1][j-1] + 2`.
- Otherwise drop one end: `dp[i][j] = max(dp[i+1][j], dp[i][j-1])`.
- Base: a single character is a palindrome of length 1.

Fill `i` from the end backwards so `dp[i+1][...]` is ready, and `j` forwards from `i`.

```python
def longest_palindrome_subseq(s):
    n = len(s)
    dp = [[0] * n for _ in range(n)]
    for i in range(n - 1, -1, -1):
        dp[i][i] = 1
        for j in range(i + 1, n):
            if s[i] == s[j]:
                dp[i][j] = dp[i + 1][j - 1] + 2
            else:
                dp[i][j] = max(dp[i + 1][j], dp[i][j - 1])
    return dp[0][n - 1]

assert longest_palindrome_subseq("bbbab") == 4
assert longest_palindrome_subseq("cbbd") == 2
assert longest_palindrome_subseq("a") == 1
```

```cpp
int longestPalindromeSubseq(const string& s) {
    int n = s.size();
    vector<vector<int>> dp(n, vector<int>(n, 0));
    for (int i = n - 1; i >= 0; --i) {
        dp[i][i] = 1;
        for (int j = i + 1; j < n; ++j)
            dp[i][j] = s[i] == s[j] ? dp[i + 1][j - 1] + 2 : max(dp[i + 1][j], dp[i][j - 1]);
    }
    return dp[0][n - 1];
}
```

```java
class Solution {
    int longestPalindromeSubseq(String s) {
        int n = s.length();
        int[][] dp = new int[n][n];
        for (int i = n - 1; i >= 0; i--) {
            dp[i][i] = 1;
            for (int j = i + 1; j < n; j++)
                dp[i][j] = s.charAt(i) == s.charAt(j) ? dp[i + 1][j - 1] + 2
                                                      : Math.max(dp[i + 1][j], dp[i][j - 1]);
        }
        return dp[0][n - 1];
    }
}
```

```javascript
function longestPalindromeSubseq(s) {
    const n = s.length;
    const dp = Array.from({ length: n }, () => Array(n).fill(0));
    for (let i = n - 1; i >= 0; i--) {
        dp[i][i] = 1;
        for (let j = i + 1; j < n; j++)
            dp[i][j] = s[i] === s[j] ? dp[i + 1][j - 1] + 2 : Math.max(dp[i + 1][j], dp[i][j - 1]);
    }
    return dp[0][n - 1];
}

console.assert(longestPalindromeSubseq('bbbab') === 4);
console.assert(longestPalindromeSubseq('cbbd') === 2);
```

When `j == i + 1` and the characters match, `dp[i+1][j-1]` reads a cell below the diagonal, which is 0, so the answer is 2 as it should be. A second way to see this problem: it equals the LCS of `s` and its reverse.

**Minimum Insertion Steps to Make a String Palindrome** follows directly: every character outside the longest palindromic subsequence needs a partner, so the answer is `n - LPS(s)`.

## Counting distinct subsequences

**Distinct Subsequences**: in how many ways does `t` appear as a subsequence of `s`? For `s = "rabbbit"` and `t = "rabbit"` there are 3 ways, one for each `b` you leave out.

- State: `dp[i][j]` = number of ways `t[0..j)` appears in `s[0..i)`.
- You can always ignore `s[i-1]`: `dp[i-1][j]`.
- If `s[i-1] == t[j-1]`, you can also use it to match the last character of `t`: add `dp[i-1][j-1]`.
- Base: `dp[i][0] = 1` for every `i`, because the empty `t` appears exactly once (by picking nothing); `dp[0][j] = 0` for `j > 0`.

Each row only reads the row above, so one array works if `j` runs **backwards**, the same trick as 0/1 knapsack.

```python
def num_distinct(s, t):
    ways = [1] + [0] * len(t)          # ways[j]: ways to form t[:j]
    for ch in s:
        for j in range(len(t), 0, -1):  # backwards so ways[j-1] is the old row
            if ch == t[j - 1]:
                ways[j] += ways[j - 1]
    return ways[len(t)]

assert num_distinct("rabbbit", "rabbit") == 3
assert num_distinct("babgbag", "bag") == 5
assert num_distinct("abc", "") == 1
```

```cpp
unsigned long long numDistinct(const string& s, const string& t) {
    vector<unsigned long long> ways(t.size() + 1, 0);   // ways[j]: ways to form t[:j]
    ways[0] = 1;
    for (char ch : s)
        for (size_t j = t.size(); j >= 1; --j)           // backwards so ways[j-1] is the old row
            if (ch == t[j - 1]) ways[j] += ways[j - 1];
    return ways[t.size()];
}
```

```java
class Solution {
    long numDistinct(String s, String t) {
        long[] ways = new long[t.length() + 1];   // ways[j]: ways to form t[:j]
        ways[0] = 1;
        for (char ch : s.toCharArray())
            for (int j = t.length(); j >= 1; j--)   // backwards so ways[j-1] is the old row
                if (ch == t.charAt(j - 1)) ways[j] += ways[j - 1];
        return ways[t.length()];
    }
}
```

```javascript
function numDistinct(s, t) {
    const ways = [1, ...Array(t.length).fill(0)];   // ways[j]: ways to form t[:j]
    for (const ch of s)
        for (let j = t.length; j >= 1; j--)         // backwards so ways[j-1] is the old row
            if (ch === t[j - 1]) ways[j] += ways[j - 1];
    return ways[t.length];
}

console.assert(numDistinct('rabbbit', 'rabbit') === 3);
console.assert(numDistinct('babgbag', 'bag') === 5);
```

The count can get large quickly. LeetCode promises the answer fits in 32 bits, but the intermediate values may not, which is why the C++ and Java versions use 64-bit counters.

## Wildcard matching

**Wildcard Matching**: `?` matches any one character and `*` matches any sequence, including the empty one. Does pattern `p` match all of `s`?

- State: `dp[i][j]` = does `s[0..i)` match `p[0..j)`?
- If `p[j-1]` is a letter or `?`: it must match `s[i-1]`, then `dp[i][j] = dp[i-1][j-1]`.
- If `p[j-1]` is `*`: it matches nothing (`dp[i][j-1]`) **or** it swallows one more character of `s` and stays available (`dp[i-1][j]`).
- Base: `dp[0][0] = true`. An empty `s` matches a pattern only if the pattern so far is all `*`, so `dp[0][j] = dp[0][j-1] and p[j-1] == '*'`.

```python
def is_match(s, p):
    m, n = len(s), len(p)
    dp = [[False] * (n + 1) for _ in range(m + 1)]
    dp[0][0] = True
    for j in range(1, n + 1):
        dp[0][j] = dp[0][j - 1] and p[j - 1] == "*"
    for i in range(1, m + 1):
        for j in range(1, n + 1):
            if p[j - 1] == "*":
                dp[i][j] = dp[i][j - 1] or dp[i - 1][j]     # empty, or eat one more char
            elif p[j - 1] in ("?", s[i - 1]):
                dp[i][j] = dp[i - 1][j - 1]
    return dp[m][n]

assert not is_match("aa", "a")
assert is_match("aa", "*")
assert not is_match("cb", "?a")
assert is_match("adceb", "*a*b")
assert not is_match("acdcb", "a*c?b")
```

```cpp
bool isMatch(const string& s, const string& p) {
    int m = s.size(), n = p.size();
    vector<vector<bool>> dp(m + 1, vector<bool>(n + 1, false));
    dp[0][0] = true;
    for (int j = 1; j <= n; ++j) dp[0][j] = dp[0][j - 1] && p[j - 1] == '*';
    for (int i = 1; i <= m; ++i)
        for (int j = 1; j <= n; ++j) {
            if (p[j - 1] == '*') dp[i][j] = dp[i][j - 1] || dp[i - 1][j];   // empty, or eat one more char
            else if (p[j - 1] == '?' || p[j - 1] == s[i - 1]) dp[i][j] = dp[i - 1][j - 1];
        }
    return dp[m][n];
}
```

```java
class Solution {
    boolean isMatch(String s, String p) {
        int m = s.length(), n = p.length();
        boolean[][] dp = new boolean[m + 1][n + 1];
        dp[0][0] = true;
        for (int j = 1; j <= n; j++) dp[0][j] = dp[0][j - 1] && p.charAt(j - 1) == '*';
        for (int i = 1; i <= m; i++)
            for (int j = 1; j <= n; j++) {
                char pc = p.charAt(j - 1);
                if (pc == '*') dp[i][j] = dp[i][j - 1] || dp[i - 1][j];   // empty, or eat one more char
                else if (pc == '?' || pc == s.charAt(i - 1)) dp[i][j] = dp[i - 1][j - 1];
            }
        return dp[m][n];
    }
}
```

```javascript
function isMatch(s, p) {
    const m = s.length, n = p.length;
    const dp = Array.from({ length: m + 1 }, () => Array(n + 1).fill(false));
    dp[0][0] = true;
    for (let j = 1; j <= n; j++) dp[0][j] = dp[0][j - 1] && p[j - 1] === '*';
    for (let i = 1; i <= m; i++)
        for (let j = 1; j <= n; j++) {
            if (p[j - 1] === '*') dp[i][j] = dp[i][j - 1] || dp[i - 1][j];   // empty, or eat one more char
            else if (p[j - 1] === '?' || p[j - 1] === s[i - 1]) dp[i][j] = dp[i - 1][j - 1];
        }
    return dp[m][n];
}

console.assert(isMatch('adceb', '*a*b'));
console.assert(!isMatch('acdcb', 'a*c?b'));
```

**Regular Expression Matching** looks similar but `*` means "zero or more of the *previous* character". The star case becomes: skip the pair `x*` (`dp[i][j-2]`), or, if `s[i-1]` matches `x`, eat one character and stay (`dp[i-1][j]`).

## Rebuilding the answer string

Lengths are often not enough; **Shortest Common Supersequence** asks for the string itself. Build the LCS table, then walk back from `dp[m][n]`:

1. If `a[i-1] == b[j-1]`, that character is in both: output it and move diagonally.
2. Otherwise move toward the larger neighbour (`dp[i-1][j]` or `dp[i][j-1]`) and output the character you step past.
3. When one string runs out, output the rest of the other.

Reverse what you collected. The same backward walk prints an LCS, an edit script for edit distance, or the actual palindrome.

## Practice

1. Longest Palindromic Subsequence, then Minimum Insertion Steps: the two-ends table.
2. Delete Operation for Two Strings and Minimum ASCII Delete Sum: LCS with different costs.
3. Distinct Subsequences: counting with a one-row table.
4. Wildcard Matching, then Regular Expression Matching: matching rules for stars.
5. Interleaving String: `dp[i][j]` asks whether `s1[:i]` and `s2[:j]` make `s3[:i+j]`.
6. Shortest Common Supersequence: rebuild the string by walking the table.
7. Longest Common Substring: like LCS, but reset to 0 on a mismatch.

## Keep learning

- [Longest common subsequence on Wikipedia](https://en.wikipedia.org/wiki/Longest_common_subsequence): the table, the backtrack and its history.
- [Wildcard Matching on LeetCode](https://leetcode.com/problems/wildcard-matching/): get the empty-string row right before anything else.
- [Distinct Subsequences on LeetCode](https://leetcode.com/problems/distinct-subsequences/): try the 2D table first, then the one-row version.
