---
title: Matrix patterns: spiral, rotate and mark in place
summary: Matrix questions test careful indexing more than clever ideas. Learn the boundary method for spiral order, rotating an image with a transpose and a flip, marking rows and columns without extra space, and 2D prefix sums.
level: intermediate
minutes: 15
problems: spiral-matrix, rotate-image, set-matrix-zeroes, game-of-life, diagonal-traverse, pascal-s-triangle, range-sum-query-2d-immutable
---
A matrix is just an array of rows, but interview questions about matrices are where off-by-one errors live. The ideas are usually simple; the work is keeping indices straight. This lesson gives you four reliable techniques: **shrinking boundaries** for walking in a spiral, **transpose then flip** for rotation, **using the first row and column as markers** to work in place, and **2D prefix sums** for fast rectangle sums. For each, it pays to trace a 3×3 example by hand before trusting the code.

## Indexing basics

- `m` rows and `n` columns; cell `(r, c)` is `grid[r][c]`, row first.
- Neighbours are easiest with direction arrays: `dirs = [(0,1),(1,0),(0,-1),(-1,0)]` for right, down, left, up.
- A cell is inside the grid when `0 <= r < m and 0 <= c < n`. Check this before reading a neighbour.
- Cells on the same **diagonal** share `r - c`; cells on the same **anti-diagonal** share `r + c`. That is the whole trick behind Diagonal Traverse.

## Spiral order with shrinking boundaries

**Spiral Matrix**: list the elements going right along the top, down the right side, left along the bottom, up the left side, and repeat inwards.

Keep four boundaries: `top`, `bottom`, `left`, `right`. Walk one side, then move that boundary inwards. Before walking the bottom and left sides, check that the boundaries have not crossed, which happens with a single remaining row or column.

```python
def spiral_order(grid):
    out = []
    top, bottom, left, right = 0, len(grid) - 1, 0, len(grid[0]) - 1
    while top <= bottom and left <= right:
        for c in range(left, right + 1):
            out.append(grid[top][c])
        top += 1
        for r in range(top, bottom + 1):
            out.append(grid[r][right])
        right -= 1
        if top <= bottom:                          # a row is left to walk back
            for c in range(right, left - 1, -1):
                out.append(grid[bottom][c])
            bottom -= 1
        if left <= right:                          # a column is left to walk up
            for r in range(bottom, top - 1, -1):
                out.append(grid[r][left])
            left += 1
    return out

assert spiral_order([[1, 2, 3], [4, 5, 6], [7, 8, 9]]) == [1, 2, 3, 6, 9, 8, 7, 4, 5]
assert spiral_order([[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12]]) == [1, 2, 3, 4, 8, 12, 11, 10, 9, 5, 6, 7]
assert spiral_order([[1], [2], [3]]) == [1, 2, 3]
```

```cpp
vector<int> spiralOrder(const vector<vector<int>>& g) {
    vector<int> out;
    int top = 0, bottom = g.size() - 1, left = 0, right = g[0].size() - 1;
    while (top <= bottom && left <= right) {
        for (int c = left; c <= right; ++c) out.push_back(g[top][c]);
        ++top;
        for (int r = top; r <= bottom; ++r) out.push_back(g[r][right]);
        --right;
        if (top <= bottom) {                         // a row is left to walk back
            for (int c = right; c >= left; --c) out.push_back(g[bottom][c]);
            --bottom;
        }
        if (left <= right) {                         // a column is left to walk up
            for (int r = bottom; r >= top; --r) out.push_back(g[r][left]);
            ++left;
        }
    }
    return out;
}
```

```java
class Solution {
    List<Integer> spiralOrder(int[][] g) {
        List<Integer> out = new ArrayList<>();
        int top = 0, bottom = g.length - 1, left = 0, right = g[0].length - 1;
        while (top <= bottom && left <= right) {
            for (int c = left; c <= right; c++) out.add(g[top][c]);
            top++;
            for (int r = top; r <= bottom; r++) out.add(g[r][right]);
            right--;
            if (top <= bottom) {                         // a row is left to walk back
                for (int c = right; c >= left; c--) out.add(g[bottom][c]);
                bottom--;
            }
            if (left <= right) {                         // a column is left to walk up
                for (int r = bottom; r >= top; r--) out.add(g[r][left]);
                left++;
            }
        }
        return out;
    }
}
```

```javascript
function spiralOrder(g) {
    const out = [];
    let top = 0, bottom = g.length - 1, left = 0, right = g[0].length - 1;
    while (top <= bottom && left <= right) {
        for (let c = left; c <= right; c++) out.push(g[top][c]);
        top++;
        for (let r = top; r <= bottom; r++) out.push(g[r][right]);
        right--;
        if (top <= bottom) {                          // a row is left to walk back
            for (let c = right; c >= left; c--) out.push(g[bottom][c]);
            bottom--;
        }
        if (left <= right) {                          // a column is left to walk up
            for (let r = bottom; r >= top; r--) out.push(g[r][left]);
            left++;
        }
    }
    return out;
}

console.assert(spiralOrder([[1, 2, 3], [4, 5, 6], [7, 8, 9]]).join() === '1,2,3,6,9,8,7,4,5');
console.assert(spiralOrder([[1], [2], [3]]).join() === '1,2,3');
```

The two `if` checks are what make single-row and single-column inputs work. Without them, the last row is read twice. **Spiral Matrix II** (fill 1 to n² in spiral order) uses the same boundaries, writing instead of reading.

## Rotate an image by 90 degrees in place

**Rotate Image**: turn an `n × n` matrix 90 degrees clockwise without a second matrix.

A clockwise rotation is the same as two easy steps:

1. **Transpose**: swap `grid[r][c]` with `grid[c][r]` for every cell above the diagonal.
2. **Reverse each row**.

For counter-clockwise, transpose and then reverse each column (or reverse rows first, then transpose).

```python
def rotate(grid):
    n = len(grid)
    for r in range(n):
        for c in range(r + 1, n):                  # above the diagonal only
            grid[r][c], grid[c][r] = grid[c][r], grid[r][c]
    for row in grid:
        row.reverse()

g = [[1, 2, 3], [4, 5, 6], [7, 8, 9]]
rotate(g)
assert g == [[7, 4, 1], [8, 5, 2], [9, 6, 3]]
```

```cpp
void rotate(vector<vector<int>>& g) {
    int n = g.size();
    for (int r = 0; r < n; ++r)
        for (int c = r + 1; c < n; ++c) swap(g[r][c], g[c][r]);   // above the diagonal only
    for (auto& row : g) reverse(row.begin(), row.end());
}
```

```java
class Solution {
    void rotate(int[][] g) {
        int n = g.length;
        for (int r = 0; r < n; r++)
            for (int c = r + 1; c < n; c++) {        // above the diagonal only
                int t = g[r][c]; g[r][c] = g[c][r]; g[c][r] = t;
            }
        for (int[] row : g)
            for (int i = 0, j = n - 1; i < j; i++, j--) {
                int t = row[i]; row[i] = row[j]; row[j] = t;
            }
    }
}
```

```javascript
function rotate(g) {
    const n = g.length;
    for (let r = 0; r < n; r++)
        for (let c = r + 1; c < n; c++) [g[r][c], g[c][r]] = [g[c][r], g[r][c]];   // above the diagonal only
    for (const row of g) row.reverse();
}

const img = [[1, 2, 3], [4, 5, 6], [7, 8, 9]];
rotate(img);
console.assert(JSON.stringify(img) === '[[7,4,1],[8,5,2],[9,6,3]]');
```

Looping `c` from `r + 1` is essential. If `c` started at 0, every pair would be swapped twice and the matrix would end up unchanged.

## Mark in place: Set Matrix Zeroes

**Set Matrix Zeroes**: if a cell is 0, set its whole row and column to 0. Do it with O(1) extra space.

The easy version keeps a set of zero rows and zero columns, which is O(m + n) space. To avoid that, use the **first row and first column as the marker arrays**. The catch: they also hold real data, so first remember whether the first row and first column themselves need clearing.

```python
def set_zeroes(g):
    m, n = len(g), len(g[0])
    first_row = any(g[0][c] == 0 for c in range(n))
    first_col = any(g[r][0] == 0 for r in range(m))
    for r in range(1, m):
        for c in range(1, n):
            if g[r][c] == 0:
                g[r][0] = g[0][c] = 0              # mark the row and the column
    for r in range(1, m):
        for c in range(1, n):
            if g[r][0] == 0 or g[0][c] == 0:
                g[r][c] = 0
    if first_row:
        for c in range(n):
            g[0][c] = 0
    if first_col:
        for r in range(m):
            g[r][0] = 0

g = [[0, 1, 2, 0], [3, 4, 5, 2], [1, 3, 1, 5]]
set_zeroes(g)
assert g == [[0, 0, 0, 0], [0, 4, 5, 0], [0, 3, 1, 0]]
```

```cpp
void setZeroes(vector<vector<int>>& g) {
    int m = g.size(), n = g[0].size();
    bool firstRow = false, firstCol = false;
    for (int c = 0; c < n; ++c) firstRow |= g[0][c] == 0;
    for (int r = 0; r < m; ++r) firstCol |= g[r][0] == 0;
    for (int r = 1; r < m; ++r)
        for (int c = 1; c < n; ++c)
            if (g[r][c] == 0) g[r][0] = g[0][c] = 0;      // mark the row and the column
    for (int r = 1; r < m; ++r)
        for (int c = 1; c < n; ++c)
            if (g[r][0] == 0 || g[0][c] == 0) g[r][c] = 0;
    if (firstRow) for (int c = 0; c < n; ++c) g[0][c] = 0;
    if (firstCol) for (int r = 0; r < m; ++r) g[r][0] = 0;
}
```

```java
class Solution {
    void setZeroes(int[][] g) {
        int m = g.length, n = g[0].length;
        boolean firstRow = false, firstCol = false;
        for (int c = 0; c < n; c++) firstRow |= g[0][c] == 0;
        for (int r = 0; r < m; r++) firstCol |= g[r][0] == 0;
        for (int r = 1; r < m; r++)
            for (int c = 1; c < n; c++)
                if (g[r][c] == 0) g[r][0] = g[0][c] = 0;     // mark the row and the column
        for (int r = 1; r < m; r++)
            for (int c = 1; c < n; c++)
                if (g[r][0] == 0 || g[0][c] == 0) g[r][c] = 0;
        if (firstRow) for (int c = 0; c < n; c++) g[0][c] = 0;
        if (firstCol) for (int r = 0; r < m; r++) g[r][0] = 0;
    }
}
```

```javascript
function setZeroes(g) {
    const m = g.length, n = g[0].length;
    const firstRow = g[0].some(v => v === 0), firstCol = g.some(row => row[0] === 0);
    for (let r = 1; r < m; r++)
        for (let c = 1; c < n; c++)
            if (g[r][c] === 0) g[r][0] = g[0][c] = 0;        // mark the row and the column
    for (let r = 1; r < m; r++)
        for (let c = 1; c < n; c++)
            if (g[r][0] === 0 || g[0][c] === 0) g[r][c] = 0;
    if (firstRow) g[0].fill(0);
    if (firstCol) for (let r = 0; r < m; r++) g[r][0] = 0;
}

const z = [[0, 1, 2, 0], [3, 4, 5, 2], [1, 3, 1, 5]];
setZeroes(z);
console.assert(JSON.stringify(z) === '[[0,0,0,0],[0,4,5,0],[0,3,1,0]]');
```

**Game of Life** uses a related trick: each cell's next state depends on the *current* states of its neighbours, so you cannot overwrite as you go. Encode both states in one number (for example, bit 0 is now, bit 1 is next), fill in every cell's next state, then shift every cell right by one bit.

## 2D prefix sums

**Range Sum Query 2D**: answer many "sum of the rectangle from `(r1, c1)` to `(r2, c2)`" questions quickly.

Build `P` where `P[r+1][c+1]` is the sum of everything above and to the left of `(r, c)`, inclusive:

```text
P[r+1][c+1] = grid[r][c] + P[r][c+1] + P[r+1][c] - P[r][c]
```

The last term is subtracted because the top-left block was added twice. A rectangle sum is then

```text
P[r2+1][c2+1] - P[r1][c2+1] - P[r2+1][c1] + P[r1][c1]
```

Building takes O(m·n) once; each query is O(1). This is the 1D prefix-sum idea from the prefix sums lesson, with inclusion and exclusion for the overlap.

## Practice

1. Pascal's Triangle: build rows from the row above.
2. Spiral Matrix: shrinking boundaries, including one row and one column.
3. Rotate Image: transpose, then reverse rows.
4. Set Matrix Zeroes: first row and column as markers.
5. Diagonal Traverse: group by `r + c` and alternate direction.
6. Game of Life: two states in one cell.
7. Range Sum Query 2D: build the prefix table, then answer in O(1).

## Keep learning

- [Matrix (mathematics) on Wikipedia](https://en.wikipedia.org/wiki/Transpose): what a transpose is and why it plus a flip makes a rotation.
- [Spiral Matrix on LeetCode](https://leetcode.com/problems/spiral-matrix/): test with one row, one column and a non-square grid.
- [Range Sum Query 2D on LeetCode](https://leetcode.com/problems/range-sum-query-2d-immutable/): the standard 2D prefix-sum exercise.
