---
title: DP on grids: paths, falling sums and squares
summary: Grid DP fills a table cell by cell from neighbours you have already solved. Learn the three common shapes, paths with obstacles, falling paths and largest squares, and how to shrink the table to one row.
level: intermediate
minutes: 15
problems: unique-paths-ii, minimum-path-sum, triangle, minimum-falling-path-sum, maximal-square, count-square-submatrices-with-all-ones, dungeon-game, cherry-pickup-ii, out-of-boundary-paths
---
Grid problems are the friendliest kind of dynamic programming because the table is already drawn for you: the grid itself. Each cell's answer depends on a few neighbours, and as long as you visit cells in an order where those neighbours are already solved, one pass fills everything. This lesson covers three shapes, then shows how to cut memory to a single row, and ends with Dungeon Game, where you have to fill the table backwards.

## The grid recipe

1. **State**: `dp[r][c]` answers the question for cell `(r, c)`, such as "number of paths that end here" or "cheapest cost to reach here".
2. **Neighbours**: which cells can lead into `(r, c)`? Usually the cell above and the cell to the left, or the three cells in the row above.
3. **Order**: fill rows top to bottom and, within a row, left to right, so every neighbour is ready.
4. **Edges**: the first row and column have fewer neighbours, or treat cells outside the grid as 0 (for counts) or infinity (for costs).

## Shape 1: paths with obstacles

**Unique Paths II**: a robot moves only right or down from the top-left to the bottom-right. Some cells are blocked (`1`). How many paths are there?

- `dp[r][c]` = number of ways to reach `(r, c)`.
- A blocked cell has 0 ways. Otherwise `dp[r][c] = dp[r-1][c] + dp[r][c-1]`.
- Start: `dp[0][0] = 1` if it is open.

Because each row only needs the row above it, keep one array `row` where `row[c]` holds the current row's value. Before you update it, `row[c]` still holds the value from the row above, and `row[c-1]` already holds the value to the left.

```python
def unique_paths_with_obstacles(grid):
    cols = len(grid[0])
    row = [0] * cols
    row[0] = 1 if grid[0][0] == 0 else 0
    for r in range(len(grid)):
        for c in range(cols):
            if grid[r][c] == 1:
                row[c] = 0                   # nobody passes through a wall
            elif c > 0:
                row[c] += row[c - 1]         # above (old row[c]) + left
    return row[-1]

assert unique_paths_with_obstacles([[0, 0, 0], [0, 1, 0], [0, 0, 0]]) == 2
assert unique_paths_with_obstacles([[0, 1], [0, 0]]) == 1
assert unique_paths_with_obstacles([[1]]) == 0
```

```cpp
long long uniquePathsWithObstacles(const vector<vector<int>>& grid) {
    int cols = grid[0].size();
    vector<long long> row(cols, 0);
    row[0] = grid[0][0] == 0 ? 1 : 0;
    for (const auto& g : grid)
        for (int c = 0; c < cols; ++c) {
            if (g[c] == 1) row[c] = 0;          // nobody passes through a wall
            else if (c > 0) row[c] += row[c - 1];   // above (old row[c]) + left
        }
    return row[cols - 1];
}
```

```java
class Solution {
    long uniquePathsWithObstacles(int[][] grid) {
        int cols = grid[0].length;
        long[] row = new long[cols];
        row[0] = grid[0][0] == 0 ? 1 : 0;
        for (int[] g : grid)
            for (int c = 0; c < cols; c++) {
                if (g[c] == 1) row[c] = 0;           // nobody passes through a wall
                else if (c > 0) row[c] += row[c - 1];    // above (old row[c]) + left
            }
        return row[cols - 1];
    }
}
```

```javascript
function uniquePathsWithObstacles(grid) {
    const cols = grid[0].length;
    const row = Array(cols).fill(0);
    row[0] = grid[0][0] === 0 ? 1 : 0;
    for (const g of grid)
        for (let c = 0; c < cols; c++) {
            if (g[c] === 1) row[c] = 0;            // nobody passes through a wall
            else if (c > 0) row[c] += row[c - 1];  // above (old row[c]) + left
        }
    return row[cols - 1];
}

console.assert(uniquePathsWithObstacles([[0, 0, 0], [0, 1, 0], [0, 0, 0]]) === 2);
console.assert(uniquePathsWithObstacles([[1]]) === 0);
```

Time is O(rows × cols) and memory is O(cols). **Minimum Path Sum** is the same loop with `min` and the cell's cost added instead of `+`.

## Shape 2: falling paths

**Minimum Falling Path Sum**: start anywhere in the top row, and at each step move down to the cell directly below or diagonally left or right. Find the smallest total.

- `dp[r][c]` = cheapest path ending at `(r, c)`.
- `dp[r][c] = grid[r][c] + min(dp[r-1][c-1], dp[r-1][c], dp[r-1][c+1])`, ignoring neighbours outside the grid.
- The answer is the minimum of the last row, because the path can end anywhere.

Here you need the *old* value of `c-1` after you have already overwritten it, so keep two rows: the previous one and the one you are building.

```python
def min_falling_path_sum(matrix):
    prev = matrix[0][:]
    n = len(prev)
    for r in range(1, len(matrix)):
        cur = [0] * n
        for c in range(n):
            best = prev[c]
            if c > 0:
                best = min(best, prev[c - 1])
            if c < n - 1:
                best = min(best, prev[c + 1])
            cur[c] = matrix[r][c] + best
        prev = cur
    return min(prev)

assert min_falling_path_sum([[2, 1, 3], [6, 5, 4], [7, 8, 9]]) == 13
assert min_falling_path_sum([[-19, 57], [-40, -5]]) == -59
```

```cpp
int minFallingPathSum(const vector<vector<int>>& m) {
    int n = m[0].size();
    vector<int> prev = m[0];
    for (size_t r = 1; r < m.size(); ++r) {
        vector<int> cur(n);
        for (int c = 0; c < n; ++c) {
            int best = prev[c];
            if (c > 0) best = min(best, prev[c - 1]);
            if (c < n - 1) best = min(best, prev[c + 1]);
            cur[c] = m[r][c] + best;
        }
        prev = cur;
    }
    return *min_element(prev.begin(), prev.end());
}
```

```java
class Solution {
    int minFallingPathSum(int[][] m) {
        int n = m[0].length;
        int[] prev = m[0].clone();
        for (int r = 1; r < m.length; r++) {
            int[] cur = new int[n];
            for (int c = 0; c < n; c++) {
                int best = prev[c];
                if (c > 0) best = Math.min(best, prev[c - 1]);
                if (c < n - 1) best = Math.min(best, prev[c + 1]);
                cur[c] = m[r][c] + best;
            }
            prev = cur;
        }
        return Arrays.stream(prev).min().getAsInt();
    }
}
```

```javascript
function minFallingPathSum(m) {
    const n = m[0].length;
    let prev = [...m[0]];
    for (let r = 1; r < m.length; r++) {
        prev = prev.map((_, c) => {
            let best = prev[c];
            if (c > 0) best = Math.min(best, prev[c - 1]);
            if (c < n - 1) best = Math.min(best, prev[c + 1]);
            return m[r][c] + best;
        });
    }
    return Math.min(...prev);
}

console.assert(minFallingPathSum([[2, 1, 3], [6, 5, 4], [7, 8, 9]]) === 13);
```

**Triangle** is the same idea on a triangle. It is easiest bottom-up: start from the last row and let each cell take the smaller of its two children, so the top cell ends up holding the answer.

## Shape 3: largest square of ones

**Maximal Square**: in a grid of `0`s and `1`s, find the area of the biggest all-ones square.

- `dp[r][c]` = side of the largest all-ones square whose **bottom-right corner** is `(r, c)`.
- If the cell is `1`: `dp[r][c] = 1 + min(dp[r-1][c], dp[r][c-1], dp[r-1][c-1])`. A square can only grow as far as the smallest of the three squares it rests on.
- If the cell is `0`: `dp[r][c] = 0`.

```python
def maximal_square(grid):
    rows, cols = len(grid), len(grid[0])
    dp = [[0] * (cols + 1) for _ in range(rows + 1)]   # padded with a zero border
    side = 0
    for r in range(1, rows + 1):
        for c in range(1, cols + 1):
            if grid[r - 1][c - 1] == "1":
                dp[r][c] = 1 + min(dp[r - 1][c], dp[r][c - 1], dp[r - 1][c - 1])
                side = max(side, dp[r][c])
    return side * side

g = ["10100", "10111", "11111", "10010"]
assert maximal_square(g) == 4
assert maximal_square(["0"]) == 0
```

```cpp
int maximalSquare(const vector<string>& g) {
    int rows = g.size(), cols = g[0].size(), side = 0;
    vector<vector<int>> dp(rows + 1, vector<int>(cols + 1, 0));   // zero border
    for (int r = 1; r <= rows; ++r)
        for (int c = 1; c <= cols; ++c)
            if (g[r - 1][c - 1] == '1') {
                dp[r][c] = 1 + min({dp[r - 1][c], dp[r][c - 1], dp[r - 1][c - 1]});
                side = max(side, dp[r][c]);
            }
    return side * side;
}
```

```java
class Solution {
    int maximalSquare(String[] g) {
        int rows = g.length, cols = g[0].length(), side = 0;
        int[][] dp = new int[rows + 1][cols + 1];        // zero border
        for (int r = 1; r <= rows; r++)
            for (int c = 1; c <= cols; c++)
                if (g[r - 1].charAt(c - 1) == '1') {
                    dp[r][c] = 1 + Math.min(dp[r - 1][c], Math.min(dp[r][c - 1], dp[r - 1][c - 1]));
                    side = Math.max(side, dp[r][c]);
                }
        return side * side;
    }
}
```

```javascript
function maximalSquare(g) {
    const rows = g.length, cols = g[0].length;
    const dp = Array.from({ length: rows + 1 }, () => Array(cols + 1).fill(0));   // zero border
    let side = 0;
    for (let r = 1; r <= rows; r++)
        for (let c = 1; c <= cols; c++)
            if (g[r - 1][c - 1] === '1') {
                dp[r][c] = 1 + Math.min(dp[r - 1][c], dp[r][c - 1], dp[r - 1][c - 1]);
                side = Math.max(side, dp[r][c]);
            }
    return side * side;
}

console.assert(maximalSquare(['10100', '10111', '11111', '10010']) === 4);
```

The zero border removes all the "is this the first row?" checks, a trick worth using in any grid DP. **Count Square Submatrices with All Ones** is the same table: the answer is the **sum** of all `dp` values, because a cell with value 3 is the corner of one square each of sides 1, 2 and 3.

## When you must fill backwards

In **Dungeon Game**, a knight walks from the top-left to the princess at the bottom-right, gaining or losing health in each room, and must never drop to 0. What starting health is needed?

Filling forwards fails, because the best path so far depends on health you do not know yet. Fill from the **end**: `need[r][c]` is the least health needed when *entering* `(r, c)`.

- `need[r][c] = max(1, min(need[r+1][c], need[r][c+1]) - dungeon[r][c])`.
- At the princess's room, the next requirement is 1.

The lesson: if the answer at a cell depends on what comes *after* it, fill in reverse.

## Practice

1. Minimum Path Sum and Unique Paths II: the basic right-or-down loop.
2. Triangle and Minimum Falling Path Sum: neighbours in the row above.
3. Maximal Square, then Count Square Submatrices: the corner trick.
4. Dungeon Game: fill from the end.
5. Out of Boundary Paths: a grid DP over moves left, counting with a modulus.
6. Cherry Pickup II: two robots moving together, a 3D state `(row, col1, col2)`.

## Keep learning

- [Dynamic programming on cp-algorithms](https://cp-algorithms.com/dynamic_programming/intro-to-dp.html): how to pick states and orders.
- [Maximal Square on LeetCode](https://leetcode.com/problems/maximal-square/): try writing the one-row version once you have the 2D one.
- [Dungeon Game on LeetCode](https://leetcode.com/problems/dungeon-game/): the classic backwards grid DP.
