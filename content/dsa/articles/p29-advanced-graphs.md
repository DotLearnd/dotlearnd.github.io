---
title: Advanced graphs: spanning trees, bridges and strongly connected parts
summary: Beyond BFS, DFS and shortest paths, three graph ideas come up in harder rounds. Learn Kruskal's minimum spanning tree with union-find, Tarjan's low-link method for bridges, and Kosaraju's two-pass method for strongly connected components.
level: advanced
minutes: 17
problems: minimum-spanning-tree-prim-or-kruskal, min-cost-to-connect-all-points-mst, critical-connections-in-a-network-bridges, kosaraju-s-algorithm-strongly-connected-components, is-graph-bipartite, disjoint-set-union-union-find
---
The earlier graph lessons gave you traversal, cycle detection, topological order and shortest paths. This lesson adds three ideas that show up in harder rounds and in real systems:

- **Minimum spanning tree**: connect every node with the cheapest total edge cost (laying cable, joining offices).
- **Bridges**: edges whose removal splits the graph (single points of failure in a network).
- **Strongly connected components**: groups of nodes in a directed graph where everyone can reach everyone (clusters of pages that link to each other).

Each one rests on something you already know: union-find for the first, DFS for the other two.

## Minimum spanning tree with Kruskal's algorithm

A **spanning tree** of a connected graph with `n` nodes uses exactly `n - 1` edges and connects everything without a cycle. A **minimum** spanning tree (MST) is one with the smallest total weight.

Kruskal's algorithm is greedy:

1. Sort all edges by weight.
2. Walk them from cheapest to dearest. Take an edge if its two ends are in **different** components; otherwise it would form a cycle, so skip it.
3. Stop after `n - 1` edges.

Union-find (disjoint set union) answers "are these in the same component?" and merges components in nearly O(1), so the cost is dominated by sorting: O(E log E).

Why does greedy work? The **cut property**: for any way of splitting the nodes into two groups, the cheapest edge crossing between them belongs to some MST. Every edge Kruskal accepts is the cheapest edge joining its component to the rest.

**Min Cost to Connect All Points**: points on a plane, edge cost is the Manhattan distance `|x1 - x2| + |y1 - y2|`, find the MST cost. Build all `n(n-1)/2` edges and run Kruskal.

```python
def min_cost_connect_points(points):
    n = len(points)
    parent = list(range(n))

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]      # path halving
            x = parent[x]
        return x

    edges = sorted(
        (abs(points[i][0] - points[j][0]) + abs(points[i][1] - points[j][1]), i, j)
        for i in range(n) for j in range(i + 1, n)
    )
    total, used = 0, 0
    for w, i, j in edges:
        ri, rj = find(i), find(j)
        if ri != rj:                           # different components: no cycle
            parent[ri] = rj
            total += w
            used += 1
            if used == n - 1:
                break
    return total

assert min_cost_connect_points([[0, 0], [2, 2], [3, 10], [5, 2], [7, 0]]) == 20
assert min_cost_connect_points([[3, 12], [-2, 5], [-4, 1]]) == 18
assert min_cost_connect_points([[0, 0]]) == 0
```

```cpp
int minCostConnectPoints(const vector<vector<int>>& p) {
    int n = p.size();
    vector<int> parent(n);
    iota(parent.begin(), parent.end(), 0);
    function<int(int)> find = [&](int x) {
        while (parent[x] != x) { parent[x] = parent[parent[x]]; x = parent[x]; }   // path halving
        return x;
    };
    vector<array<int, 3>> edges;
    for (int i = 0; i < n; ++i)
        for (int j = i + 1; j < n; ++j)
            edges.push_back({abs(p[i][0] - p[j][0]) + abs(p[i][1] - p[j][1]), i, j});
    sort(edges.begin(), edges.end());
    int total = 0, used = 0;
    for (auto& [w, i, j] : edges) {
        int ri = find(i), rj = find(j);
        if (ri == rj) continue;                 // same component: would make a cycle
        parent[ri] = rj;
        total += w;
        if (++used == n - 1) break;
    }
    return total;
}
```

```java
class Solution {
    int[] parent;
    int find(int x) {
        while (parent[x] != x) { parent[x] = parent[parent[x]]; x = parent[x]; }   // path halving
        return x;
    }
    int minCostConnectPoints(int[][] p) {
        int n = p.length;
        parent = new int[n];
        for (int i = 0; i < n; i++) parent[i] = i;
        List<int[]> edges = new ArrayList<>();
        for (int i = 0; i < n; i++)
            for (int j = i + 1; j < n; j++)
                edges.add(new int[]{Math.abs(p[i][0] - p[j][0]) + Math.abs(p[i][1] - p[j][1]), i, j});
        edges.sort((a, b) -> Integer.compare(a[0], b[0]));
        int total = 0, used = 0;
        for (int[] e : edges) {
            int ri = find(e[1]), rj = find(e[2]);
            if (ri == rj) continue;                 // same component: would make a cycle
            parent[ri] = rj;
            total += e[0];
            if (++used == n - 1) break;
        }
        return total;
    }
}
```

```javascript
function minCostConnectPoints(p) {
    const n = p.length;
    const parent = Array.from({ length: n }, (_, i) => i);
    const find = x => {
        while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; }   // path halving
        return x;
    };
    const edges = [];
    for (let i = 0; i < n; i++)
        for (let j = i + 1; j < n; j++)
            edges.push([Math.abs(p[i][0] - p[j][0]) + Math.abs(p[i][1] - p[j][1]), i, j]);
    edges.sort((a, b) => a[0] - b[0]);
    let total = 0, used = 0;
    for (const [w, i, j] of edges) {
        const ri = find(i), rj = find(j);
        if (ri === rj) continue;                    // same component: would make a cycle
        parent[ri] = rj;
        total += w;
        if (++used === n - 1) break;
    }
    return total;
}

console.assert(minCostConnectPoints([[0, 0], [2, 2], [3, 10], [5, 2], [7, 0]]) === 20);
console.assert(minCostConnectPoints([[3, 12], [-2, 5], [-4, 1]]) === 18);
```

**Prim's algorithm** is the alternative: grow one tree from a start node, always adding the cheapest edge that leaves the tree, using a min-heap. On a dense graph like "all pairs of points", the array version of Prim runs in O(n²) without building every edge, which beats Kruskal's O(n² log n). Mention that trade-off if asked.

## Bridges with Tarjan's low-link values

A **bridge** is an edge whose removal disconnects the graph. **Critical Connections in a Network** asks for all of them.

Run one DFS and give each node two numbers:

- `tin[u]`: the time DFS first reached `u`.
- `low[u]`: the earliest `tin` reachable from `u`'s subtree using tree edges down and **at most one back edge** up.

For a tree edge `u → v` (where `v` is a child), if `low[v] > tin[u]`, nothing in `v`'s subtree can reach `u` or above without that edge, so it is a bridge. When you see an already-visited neighbour that is not the parent, it is a back edge: update `low[u] = min(low[u], tin[neighbour])`.

```flow
title: Deciding whether edge u to v is a bridge
DFS at u -> visit child v: tree edge
visit child v -> compare: low of v vs tin of u
compare -> bridge: low of v greater than tin of u
compare -> not a bridge: v reaches u or above another way
```

```python
import sys

def critical_connections(n, connections):
    sys.setrecursionlimit(10000)
    graph = [[] for _ in range(n)]
    for a, b in connections:
        graph[a].append(b)
        graph[b].append(a)
    tin, low = [-1] * n, [0] * n
    timer, bridges = [0], []

    def dfs(u, parent):
        tin[u] = low[u] = timer[0]
        timer[0] += 1
        for v in graph[u]:
            if v == parent:
                continue
            if tin[v] == -1:                   # tree edge
                dfs(v, u)
                low[u] = min(low[u], low[v])
                if low[v] > tin[u]:
                    bridges.append(sorted((u, v)))
            else:                              # back edge
                low[u] = min(low[u], tin[v])

    for s in range(n):
        if tin[s] == -1:
            dfs(s, -1)
    return sorted(bridges)

assert critical_connections(4, [[0, 1], [1, 2], [2, 0], [1, 3]]) == [[1, 3]]
assert critical_connections(2, [[0, 1]]) == [[0, 1]]
assert critical_connections(5, [[0, 1], [1, 2], [2, 0], [2, 3], [3, 4]]) == [[2, 3], [3, 4]]
```

```cpp
class Bridges {
    vector<vector<int>> g;
    vector<int> tin, low;
    int timer = 0;
    vector<vector<int>> out;
    void dfs(int u, int parent) {
        tin[u] = low[u] = timer++;
        for (int v : g[u]) {
            if (v == parent) continue;
            if (tin[v] == -1) {                    // tree edge
                dfs(v, u);
                low[u] = min(low[u], low[v]);
                if (low[v] > tin[u]) out.push_back({min(u, v), max(u, v)});
            } else {                               // back edge
                low[u] = min(low[u], tin[v]);
            }
        }
    }
public:
    vector<vector<int>> criticalConnections(int n, const vector<vector<int>>& edges) {
        g.assign(n, {});
        tin.assign(n, -1);
        low.assign(n, 0);
        for (auto& e : edges) { g[e[0]].push_back(e[1]); g[e[1]].push_back(e[0]); }
        for (int s = 0; s < n; ++s) if (tin[s] == -1) dfs(s, -1);
        sort(out.begin(), out.end());
        return out;
    }
};
```

```java
class Solution {
    List<List<Integer>> g = new ArrayList<>(), out = new ArrayList<>();
    int[] tin, low;
    int timer = 0;
    void dfs(int u, int parent) {
        tin[u] = low[u] = timer++;
        for (int v : g.get(u)) {
            if (v == parent) continue;
            if (tin[v] == -1) {                         // tree edge
                dfs(v, u);
                low[u] = Math.min(low[u], low[v]);
                if (low[v] > tin[u]) out.add(List.of(Math.min(u, v), Math.max(u, v)));
            } else {                                    // back edge
                low[u] = Math.min(low[u], tin[v]);
            }
        }
    }
    List<List<Integer>> criticalConnections(int n, List<List<Integer>> edges) {
        for (int i = 0; i < n; i++) g.add(new ArrayList<>());
        for (List<Integer> e : edges) { g.get(e.get(0)).add(e.get(1)); g.get(e.get(1)).add(e.get(0)); }
        tin = new int[n];
        low = new int[n];
        Arrays.fill(tin, -1);
        for (int s = 0; s < n; s++) if (tin[s] == -1) dfs(s, -1);
        out.sort((a, b) -> a.get(0).equals(b.get(0)) ? a.get(1) - b.get(1) : a.get(0) - b.get(0));
        return out;
    }
}
```

```javascript
function criticalConnections(n, edges) {
    const g = Array.from({ length: n }, () => []);
    for (const [a, b] of edges) { g[a].push(b); g[b].push(a); }
    const tin = new Array(n).fill(-1), low = new Array(n).fill(0), out = [];
    let timer = 0;
    const dfs = (u, parent) => {
        tin[u] = low[u] = timer++;
        for (const v of g[u]) {
            if (v === parent) continue;
            if (tin[v] === -1) {                        // tree edge
                dfs(v, u);
                low[u] = Math.min(low[u], low[v]);
                if (low[v] > tin[u]) out.push([Math.min(u, v), Math.max(u, v)]);
            } else {                                    // back edge
                low[u] = Math.min(low[u], tin[v]);
            }
        }
    };
    for (let s = 0; s < n; s++) if (tin[s] === -1) dfs(s, -1);
    return out.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}

console.assert(JSON.stringify(criticalConnections(4, [[0, 1], [1, 2], [2, 0], [1, 3]])) === '[[1,3]]');
console.assert(JSON.stringify(criticalConnections(5, [[0, 1], [1, 2], [2, 0], [2, 3], [3, 4]])) === '[[2,3],[3,4]]');
```

The same DFS finds **articulation points** (nodes whose removal disconnects the graph) with a small change: a non-root `u` is one if some child `v` has `low[v] >= tin[u]`, and the root is one if it has two or more DFS children. On graphs with around 10^5 nodes, recursion can run out of stack, so in an interview say you would switch to an explicit stack for very large inputs.

## Strongly connected components with Kosaraju's algorithm

In a **directed** graph, a strongly connected component (SCC) is a largest group where every node can reach every other. Kosaraju's method uses two DFS passes:

1. Run DFS on the graph and push each node onto a stack **when it finishes** (after all its descendants).
2. **Reverse** every edge.
3. Pop nodes from the stack. Each unvisited node starts a DFS on the reversed graph, and everything that DFS reaches is one SCC.

Why it works: the node that finishes last belongs to a "source" component, one that nothing outside can enter. In the reversed graph that component becomes a sink, so the second DFS from it cannot leak into other components.

```python
def kosaraju(n, edges):
    graph = [[] for _ in range(n)]
    rev = [[] for _ in range(n)]
    for a, b in edges:
        graph[a].append(b)
        rev[b].append(a)

    order, seen = [], [False] * n
    def dfs1(u):
        seen[u] = True
        for v in graph[u]:
            if not seen[v]:
                dfs1(v)
        order.append(u)                        # push when finished

    for u in range(n):
        if not seen[u]:
            dfs1(u)

    comp = [-1] * n
    def dfs2(u, c):
        comp[u] = c
        for v in rev[u]:
            if comp[v] == -1:
                dfs2(v, c)

    count = 0
    for u in reversed(order):                  # latest finish first
        if comp[u] == -1:
            dfs2(u, count)
            count += 1
    return count

assert kosaraju(5, [[1, 0], [0, 2], [2, 1], [0, 3], [3, 4]]) == 3   # {0,1,2}, {3}, {4}
assert kosaraju(3, [[0, 1], [1, 2], [2, 0]]) == 1
```

Tarjan also has a one-pass SCC algorithm built on the same `low` values as bridges. Either is O(V + E). Collapsing each SCC to a single node gives a directed acyclic graph, which you can then process in topological order; that is the standard way to solve 2-SAT and many "dependency cluster" problems.

## Bipartite check in one line of thought

A graph is **bipartite** if you can colour every node with two colours so that no edge joins two nodes of the same colour. BFS or DFS from each uncoloured node, give neighbours the opposite colour, and fail if a neighbour already has the same colour. A graph is bipartite exactly when it has no cycle of odd length. **Is Graph Bipartite?** is this check directly, and **Possible Bipartition** is the same check on a "dislikes" graph.

## Practice

1. Is Graph Bipartite: two-colour BFS.
2. Disjoint Set Union: union by size and path compression, the base for Kruskal.
3. Minimum Spanning Tree: Kruskal or Prim on a small graph.
4. Min Cost to Connect All Points: Kruskal, then try O(n²) Prim.
5. Critical Connections: Tarjan's low-link values.
6. Kosaraju's SCC: two passes and a reversed graph.

## Keep learning

- [Kruskal's algorithm on Wikipedia](https://en.wikipedia.org/wiki/Kruskal%27s_algorithm): the proof sketch and the union-find connection.
- [Bridge (graph theory) on Wikipedia](https://en.wikipedia.org/wiki/Bridge_(graph_theory)): bridges and how Tarjan finds them.
- [Kosaraju's algorithm on Wikipedia](https://en.wikipedia.org/wiki/Kosaraju%27s_algorithm): the two-pass method and why it is correct.
