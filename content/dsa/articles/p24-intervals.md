---
title: Intervals: merge, schedule and sweep
summary: Interval questions come down to sorting the right way. Sort by start to merge and insert, sort by end to pick the most non-overlapping meetings, and sweep over start and end events to count how many overlap at once.
level: intermediate
minutes: 15
problems: merge-intervals, insert-interval, non-overlapping-intervals, interval-list-intersections, minimum-number-of-arrows-to-burst-balloons, minimum-platforms, n-meetings-in-one-room, summary-ranges
---
An interval is a pair `[start, end]`: a meeting, a booking, a range of numbers. Interview questions about them look varied, but almost all start the same way: **sort**. The question is what to sort by. Sort by **start** when you need to combine intervals, by **end** when you need to choose as many as possible, and split into **events** when you need to know how many are open at the same moment. This lesson gives one example of each, all in O(n log n).

## When do two intervals overlap?

For closed intervals `[a, b]` and `[c, d]`, they overlap exactly when

```text
a <= d  and  c <= b
```

Each must start before the other ends. After sorting by start (so `a <= c`), this simplifies to **`c <= b`**: the next interval starts before the current one ends. Check whether the problem counts touching intervals (`[1, 2]` and `[2, 3]`) as overlapping. In Merge Intervals they do; in Non-overlapping Intervals they do not.

## Pattern 1: sort by start and merge

**Merge Intervals**: combine every group of overlapping intervals.

Sort by start. Walk through, keeping the last merged interval. If the next one starts before (or when) the last one ends, stretch the last one's end; otherwise start a new merged interval.

```python
def merge(intervals):
    intervals.sort(key=lambda x: x[0])
    out = []
    for s, e in intervals:
        if out and s <= out[-1][1]:
            out[-1][1] = max(out[-1][1], e)      # overlap: stretch the last one
        else:
            out.append([s, e])
    return out

assert merge([[1, 3], [2, 6], [8, 10], [15, 18]]) == [[1, 6], [8, 10], [15, 18]]
assert merge([[1, 4], [4, 5]]) == [[1, 5]]
assert merge([[1, 4], [2, 3]]) == [[1, 4]]
```

```cpp
vector<vector<int>> merge(vector<vector<int>> intervals) {
    sort(intervals.begin(), intervals.end());
    vector<vector<int>> out;
    for (auto& iv : intervals) {
        if (!out.empty() && iv[0] <= out.back()[1])
            out.back()[1] = max(out.back()[1], iv[1]);   // overlap: stretch the last one
        else
            out.push_back(iv);
    }
    return out;
}
```

```java
class Solution {
    int[][] merge(int[][] intervals) {
        Arrays.sort(intervals, (x, y) -> Integer.compare(x[0], y[0]));
        List<int[]> out = new ArrayList<>();
        for (int[] iv : intervals) {
            if (!out.isEmpty() && iv[0] <= out.get(out.size() - 1)[1])
                out.get(out.size() - 1)[1] = Math.max(out.get(out.size() - 1)[1], iv[1]);
            else
                out.add(new int[] {iv[0], iv[1]});
        }
        return out.toArray(new int[0][]);
    }
}
```

```javascript
function merge(intervals) {
    const sorted = [...intervals].sort((x, y) => x[0] - y[0]);
    const out = [];
    for (const [s, e] of sorted) {
        if (out.length && s <= out[out.length - 1][1])
            out[out.length - 1][1] = Math.max(out[out.length - 1][1], e);   // overlap: stretch
        else
            out.push([s, e]);
    }
    return out;
}

console.assert(JSON.stringify(merge([[1, 3], [2, 6], [8, 10], [15, 18]])) === '[[1,6],[8,10],[15,18]]');
```

The `max` matters: `[1, 4]` followed by `[2, 3]` must stay `[1, 4]`, not shrink to `[1, 3]`.

**Insert Interval** gives a list that is already sorted and merged, plus one new interval. You do not need to sort again: copy every interval that ends before the new one starts, merge every interval that overlaps it, then copy the rest. That is O(n).

**Interval List Intersections** uses two pointers over two sorted lists. The overlap of the current pair is `[max(starts), min(ends)]` if that is a valid range; then move the pointer whose interval ends first.

## Pattern 2: sort by end and choose greedily

**Non-overlapping Intervals**: remove the fewest intervals so that the rest do not overlap.

This is the same as keeping as many as possible. The greedy rule is: **always keep the interval that ends earliest.** Ending early leaves the most room for everything after it, and an exchange argument shows no other choice can do better. Sort by end, keep the first, then keep each interval that starts at or after the end of the last kept one.

```python
def erase_overlap_intervals(intervals):
    intervals.sort(key=lambda x: x[1])
    kept, end = 0, float("-inf")
    for s, e in intervals:
        if s >= end:                 # touching is fine here
            kept, end = kept + 1, e
    return len(intervals) - kept

assert erase_overlap_intervals([[1, 2], [2, 3], [3, 4], [1, 3]]) == 1
assert erase_overlap_intervals([[1, 2], [1, 2], [1, 2]]) == 2
assert erase_overlap_intervals([[1, 2], [2, 3]]) == 0
```

```cpp
int eraseOverlapIntervals(vector<vector<int>> iv) {
    sort(iv.begin(), iv.end(), [](auto& x, auto& y) { return x[1] < y[1]; });
    int kept = 0;
    long long end = LLONG_MIN;
    for (auto& x : iv)
        if (x[0] >= end) { ++kept; end = x[1]; }   // touching is fine here
    return (int)iv.size() - kept;
}
```

```java
class Solution {
    int eraseOverlapIntervals(int[][] iv) {
        int[][] a = iv.clone();
        Arrays.sort(a, (x, y) -> Integer.compare(x[1], y[1]));
        int kept = 0;
        long end = Long.MIN_VALUE;
        for (int[] x : a)
            if (x[0] >= end) { kept++; end = x[1]; }   // touching is fine here
        return a.length - kept;
    }
}
```

```javascript
function eraseOverlapIntervals(iv) {
    const a = [...iv].sort((x, y) => x[1] - y[1]);
    let kept = 0, end = -Infinity;
    for (const [s, e] of a)
        if (s >= end) { kept++; end = e; }          // touching is fine here
    return a.length - kept;
}

console.assert(eraseOverlapIntervals([[1, 2], [2, 3], [3, 4], [1, 3]]) === 1);
console.assert(eraseOverlapIntervals([[1, 2], [1, 2], [1, 2]]) === 2);
```

> **Common mistake:** Sorting by start and keeping the shortest interval. A long interval that starts first can block many short ones, so sorting by end is what makes the greedy choice safe.

**N Meetings in One Room** (the activity selection problem) is this exact loop, counting the kept meetings. **Minimum Number of Arrows to Burst Balloons** is too: sort by end, shoot an arrow at the end of the first balloon, and only shoot again when a balloon starts after the last arrow.

## Pattern 3: sweep over events

**Minimum Platforms** (also called Meeting Rooms II): given arrival and departure times, how many platforms, or rooms, are needed so that nobody waits? That is the largest number of intervals open at the same moment.

Turn every interval into two events, `+1` at its start and `-1` at its end, sort all the events by time, and walk through them keeping a running count. The answer is the highest count seen. If a departure and an arrival happen at the same time, decide which comes first; for trains, a platform is still busy at the moment of departure, so process arrivals first. Sorting the starts and ends as two separate lists gives the same result with two pointers.

```python
def min_platforms(arrive, depart):
    arrive, depart = sorted(arrive), sorted(depart)
    i = j = busy = best = 0
    while i < len(arrive):
        if arrive[i] <= depart[j]:       # a train arrives before the next one leaves
            busy, i = busy + 1, i + 1
            best = max(best, busy)
        else:
            busy, j = busy - 1, j + 1
    return best

assert min_platforms([900, 940, 950, 1100, 1500, 1800], [910, 1200, 1120, 1130, 1900, 2000]) == 3
assert min_platforms([900, 1100], [1000, 1200]) == 1
```

```cpp
int minPlatforms(vector<int> arrive, vector<int> depart) {
    sort(arrive.begin(), arrive.end());
    sort(depart.begin(), depart.end());
    int i = 0, j = 0, busy = 0, best = 0, n = arrive.size();
    while (i < n) {
        if (arrive[i] <= depart[j]) { ++busy; ++i; best = max(best, busy); }   // arrival first
        else { --busy; ++j; }
    }
    return best;
}
```

```java
class Solution {
    int minPlatforms(int[] arrive, int[] depart) {
        int[] a = arrive.clone(), d = depart.clone();
        Arrays.sort(a);
        Arrays.sort(d);
        int i = 0, j = 0, busy = 0, best = 0;
        while (i < a.length) {
            if (a[i] <= d[j]) { busy++; i++; best = Math.max(best, busy); }   // arrival first
            else { busy--; j++; }
        }
        return best;
    }
}
```

```javascript
function minPlatforms(arrive, depart) {
    const a = [...arrive].sort((x, y) => x - y), d = [...depart].sort((x, y) => x - y);
    let i = 0, j = 0, busy = 0, best = 0;
    while (i < a.length) {
        if (a[i] <= d[j]) { busy++; i++; best = Math.max(best, busy); }    // arrival first
        else { busy--; j++; }
    }
    return best;
}

console.assert(minPlatforms([900, 940, 950, 1100, 1500, 1800], [910, 1200, 1120, 1130, 1900, 2000]) === 3);
```

Sorting the two lists separately is safe because we only need to know *how many* trains are present, not which train is which.

A min-heap of end times solves the same problem and also tells you *which* room each meeting gets: sort meetings by start, and for each one, reuse the room that frees up earliest if it is free in time, otherwise open a new room.

## Which sort?

| You want to | Sort by | Then |
|---|---|---|
| Combine overlapping intervals | start | stretch the last merged interval |
| Keep the most non-overlapping intervals | end | keep any interval starting after the last kept end |
| Count the most overlapping at once | events (start +1, end -1) | running count, take the maximum |

## Practice

1. Merge Intervals and Insert Interval: sort by start, or use the existing order.
2. Summary Ranges: a warm-up on sorted numbers becoming ranges.
3. Non-overlapping Intervals and N Meetings in One Room: sort by end.
4. Minimum Number of Arrows to Burst Balloons: the same greedy with a twist on touching.
5. Interval List Intersections: two pointers over two lists.
6. Minimum Platforms: the sweep over arrivals and departures.

## Keep learning

- [Activity selection problem on Wikipedia](https://en.wikipedia.org/wiki/Activity_selection_problem): the proof that choosing the earliest end is optimal.
- [Merge Intervals on LeetCode](https://leetcode.com/problems/merge-intervals/): the first interval problem to master.
- [Non-overlapping Intervals on LeetCode](https://leetcode.com/problems/non-overlapping-intervals/): practise the sort-by-end greedy.
