---
title: Queues and deques: windows, rounds and circular buffers
summary: A queue serves things in arrival order; a deque lets you add and remove at both ends. Learn the monotonic deque behind Sliding Window Maximum, a fixed-size circular buffer, building a queue from two stacks, and simulating rounds with queues.
level: intermediate
minutes: 15
problems: sliding-window-maximum, design-circular-queue-queue-using-an-array, implement-queue-using-stacks, number-of-recent-calls, dota2-senate, implement-stack-using-queues
---
A **queue** is first in, first out: people join at the back and leave from the front. A **deque** (double-ended queue, said "deck") lets you push and pop at both ends in O(1). Most queue questions are one of three kinds: a **window** that slides over an array and needs its best value, a **buffer** with a fixed size, or a **simulation** where things take turns in rounds. Each has a small, standard shape worth knowing by heart.

## The tools in each language

| Language | Queue | Deque |
| --- | --- | --- |
| Python | `collections.deque` (`append`, `popleft`) | the same `deque` (`appendleft`, `pop`) |
| C++ | `std::queue` | `std::deque` |
| Java | `ArrayDeque` as `Queue` (`offer`, `poll`) | `ArrayDeque` (`offerFirst`, `pollLast`) |
| JavaScript | an array with a head index | an array with care, or a small class |

Two traps. In Python, `list.pop(0)` is O(n) because every element shifts, so always use `deque`. In JavaScript, `array.shift()` is O(n) for the same reason; for big inputs keep a `head` index and read `q[head++]` instead.

## The monotonic deque: Sliding Window Maximum

**Sliding Window Maximum**: for every window of size `k` in `nums`, report its largest value.

A heap works in O(n log n), but there is an O(n) idea. Keep a deque of **indices** whose values are in **decreasing** order from front to back. The front is always the maximum of the current window.

For each new index `i`:

1. Pop from the **back** while the value there is less than or equal to `nums[i]`. Those elements can never be a window's maximum again, because `nums[i]` is bigger and will stay in the window longer.
2. Push `i` at the back.
3. Pop from the **front** if that index has slid out of the window (`front <= i - k`).
4. Once `i >= k - 1`, the front holds the answer.

```flow
title: One step of the monotonic deque
New value -> Back of deque: pop smaller values
Back of deque -> Deque: push new index
Deque -> Front of deque: drop index outside window
Front of deque -> Answer: front is the maximum
```

Each index enters and leaves the deque at most once, so the whole pass is O(n).

```python
from collections import deque

def max_sliding_window(nums, k):
    dq, out = deque(), []                 # indices, values decreasing
    for i, x in enumerate(nums):
        while dq and nums[dq[-1]] <= x:
            dq.pop()                      # smaller values can never win again
        dq.append(i)
        if dq[0] <= i - k:
            dq.popleft()                  # front slid out of the window
        if i >= k - 1:
            out.append(nums[dq[0]])
    return out

assert max_sliding_window([1, 3, -1, -3, 5, 3, 6, 7], 3) == [3, 3, 5, 5, 6, 7]
assert max_sliding_window([4, 2], 1) == [4, 2]
assert max_sliding_window([9, 8, 7, 6], 2) == [9, 8, 7]
```

```cpp
vector<int> maxSlidingWindow(const vector<int>& nums, int k) {
    deque<int> dq;                                  // indices, values decreasing
    vector<int> out;
    for (int i = 0; i < (int)nums.size(); ++i) {
        while (!dq.empty() && nums[dq.back()] <= nums[i]) dq.pop_back();
        dq.push_back(i);
        if (dq.front() <= i - k) dq.pop_front();    // front slid out of the window
        if (i >= k - 1) out.push_back(nums[dq.front()]);
    }
    return out;
}
```

```java
class Solution {
    int[] maxSlidingWindow(int[] nums, int k) {
        Deque<Integer> dq = new ArrayDeque<>();          // indices, values decreasing
        int[] out = new int[nums.length - k + 1];
        for (int i = 0; i < nums.length; i++) {
            while (!dq.isEmpty() && nums[dq.peekLast()] <= nums[i]) dq.pollLast();
            dq.offerLast(i);
            if (dq.peekFirst() <= i - k) dq.pollFirst();  // front slid out of the window
            if (i >= k - 1) out[i - k + 1] = nums[dq.peekFirst()];
        }
        return out;
    }
}
```

```javascript
function maxSlidingWindow(nums, k) {
    const dq = [];                                   // indices, values decreasing
    let head = 0;
    const out = [];
    for (let i = 0; i < nums.length; i++) {
        while (dq.length > head && nums[dq[dq.length - 1]] <= nums[i]) dq.pop();
        dq.push(i);
        if (dq[head] <= i - k) head++;               // front slid out of the window
        if (i >= k - 1) out.push(nums[dq[head]]);
    }
    return out;
}

console.assert(maxSlidingWindow([1, 3, -1, -3, 5, 3, 6, 7], 3).join() === '3,3,5,5,6,7');
console.assert(maxSlidingWindow([9, 8, 7, 6], 2).join() === '9,8,7');
```

For a window **minimum**, flip the comparison so values increase from front to back. The same deque powers harder problems such as Shortest Subarray with Sum at Least K and Constrained Subsequence Sum, where the window holds prefix sums or DP values instead of raw numbers.

## A circular buffer: Design Circular Queue

**Design Circular Queue**: a queue with a fixed capacity `k`, backed by an array, supporting `enQueue`, `deQueue`, `Front`, `Rear`, `isEmpty` and `isFull`.

Keep the array, a `head` index and a `count`. The back position is computed, not stored: the next free slot is `(head + count) % k` and the rear element is at `(head + count - 1) % k`. Tracking `count` avoids the classic confusion where `head == tail` could mean either empty or full.

```python
class MyCircularQueue:
    def __init__(self, k):
        self.buf, self.head, self.count = [0] * k, 0, 0

    def enQueue(self, value):
        if self.isFull():
            return False
        self.buf[(self.head + self.count) % len(self.buf)] = value
        self.count += 1
        return True

    def deQueue(self):
        if self.isEmpty():
            return False
        self.head = (self.head + 1) % len(self.buf)
        self.count -= 1
        return True

    def Front(self):
        return -1 if self.isEmpty() else self.buf[self.head]

    def Rear(self):
        return -1 if self.isEmpty() else self.buf[(self.head + self.count - 1) % len(self.buf)]

    def isEmpty(self):
        return self.count == 0

    def isFull(self):
        return self.count == len(self.buf)

q = MyCircularQueue(3)
assert [q.enQueue(1), q.enQueue(2), q.enQueue(3), q.enQueue(4)] == [True, True, True, False]
assert q.Rear() == 3 and q.isFull()
assert q.deQueue() and q.enQueue(4) and q.Rear() == 4 and q.Front() == 2
```

```cpp
class MyCircularQueue {
    vector<int> buf;
    int head = 0, count = 0;
public:
    MyCircularQueue(int k) : buf(k) {}
    bool enQueue(int value) {
        if (isFull()) return false;
        buf[(head + count) % buf.size()] = value;
        ++count;
        return true;
    }
    bool deQueue() {
        if (isEmpty()) return false;
        head = (head + 1) % buf.size();
        --count;
        return true;
    }
    int Front() { return isEmpty() ? -1 : buf[head]; }
    int Rear() { return isEmpty() ? -1 : buf[(head + count - 1) % buf.size()]; }
    bool isEmpty() { return count == 0; }
    bool isFull() { return count == (int)buf.size(); }
};
```

```java
class MyCircularQueue {
    private final int[] buf;
    private int head = 0, count = 0;
    MyCircularQueue(int k) { buf = new int[k]; }
    boolean enQueue(int value) {
        if (isFull()) return false;
        buf[(head + count) % buf.length] = value;
        count++;
        return true;
    }
    boolean deQueue() {
        if (isEmpty()) return false;
        head = (head + 1) % buf.length;
        count--;
        return true;
    }
    int Front() { return isEmpty() ? -1 : buf[head]; }
    int Rear() { return isEmpty() ? -1 : buf[(head + count - 1) % buf.length]; }
    boolean isEmpty() { return count == 0; }
    boolean isFull() { return count == buf.length; }
}
```

```javascript
class MyCircularQueue {
    constructor(k) { this.buf = new Array(k).fill(0); this.head = 0; this.count = 0; }
    enQueue(value) {
        if (this.isFull()) return false;
        this.buf[(this.head + this.count) % this.buf.length] = value;
        this.count++;
        return true;
    }
    deQueue() {
        if (this.isEmpty()) return false;
        this.head = (this.head + 1) % this.buf.length;
        this.count--;
        return true;
    }
    Front() { return this.isEmpty() ? -1 : this.buf[this.head]; }
    Rear() { return this.isEmpty() ? -1 : this.buf[(this.head + this.count - 1) % this.buf.length]; }
    isEmpty() { return this.count === 0; }
    isFull() { return this.count === this.buf.length; }
}

const cq = new MyCircularQueue(3);
console.assert(cq.enQueue(1) && cq.enQueue(2) && cq.enQueue(3) && !cq.enQueue(4));
console.assert(cq.deQueue() && cq.enQueue(4) && cq.Rear() === 4 && cq.Front() === 2);
```

Ring buffers like this are everywhere in real systems: audio and network buffers, log tails, and the "last N requests" window in a rate limiter.

## A queue from two stacks

**Implement Queue using Stacks** is a favourite because the trick is short. Keep an `in` stack for pushes and an `out` stack for pops. When `out` is empty and someone pops, move everything from `in` to `out`; that reverses the order, so the oldest element is now on top.

```python
class MyQueue:
    def __init__(self):
        self.inbox, self.outbox = [], []

    def push(self, x):
        self.inbox.append(x)

    def _move(self):
        if not self.outbox:                       # only refill when empty
            while self.inbox:
                self.outbox.append(self.inbox.pop())

    def pop(self):
        self._move()
        return self.outbox.pop()

    def peek(self):
        self._move()
        return self.outbox[-1]

    def empty(self):
        return not self.inbox and not self.outbox

mq = MyQueue()
mq.push(1); mq.push(2)
assert mq.peek() == 1 and mq.pop() == 1
mq.push(3)
assert mq.pop() == 2 and mq.pop() == 3 and mq.empty()
```

```cpp
class MyQueue {
    stack<int> inbox, outbox;
    void move() {
        if (outbox.empty())                        // only refill when empty
            while (!inbox.empty()) { outbox.push(inbox.top()); inbox.pop(); }
    }
public:
    void push(int x) { inbox.push(x); }
    int pop() { move(); int v = outbox.top(); outbox.pop(); return v; }
    int peek() { move(); return outbox.top(); }
    bool empty() { return inbox.empty() && outbox.empty(); }
};
```

```java
class MyQueue {
    private final Deque<Integer> inbox = new ArrayDeque<>(), outbox = new ArrayDeque<>();
    private void move() {
        if (outbox.isEmpty())                       // only refill when empty
            while (!inbox.isEmpty()) outbox.push(inbox.pop());
    }
    void push(int x) { inbox.push(x); }
    int pop() { move(); return outbox.pop(); }
    int peek() { move(); return outbox.peek(); }
    boolean empty() { return inbox.isEmpty() && outbox.isEmpty(); }
}
```

```javascript
class MyQueue {
    constructor() { this.inbox = []; this.outbox = []; }
    move() {
        if (this.outbox.length === 0)               // only refill when empty
            while (this.inbox.length) this.outbox.push(this.inbox.pop());
    }
    push(x) { this.inbox.push(x); }
    pop() { this.move(); return this.outbox.pop(); }
    peek() { this.move(); return this.outbox[this.outbox.length - 1]; }
    empty() { return this.inbox.length === 0 && this.outbox.length === 0; }
}

const mq = new MyQueue();
mq.push(1); mq.push(2);
console.assert(mq.peek() === 1 && mq.pop() === 1);
mq.push(3);
console.assert(mq.pop() === 2 && mq.pop() === 3 && mq.empty());
```

A single pop can cost O(n), but each element is moved from `in` to `out` only once in its life, so the **amortised** cost per operation is O(1). Interviewers want to hear that word and the reason. The reverse problem, a stack from queues, rotates the queue after every push so the newest element sits at the front.

## Queues for time windows and rounds

**Number of Recent Calls**: count calls in the last 3000 ms. Push each timestamp, then pop from the front while it is older than `t - 3000`. The queue length is the answer. This is the same "drop what fell out of the window" step as in the monotonic deque, without the ordering rule.

**Dota2 Senate**: two parties take turns banning each other's senators in rounds. Put the indices of each party in its own queue. Compare the fronts: the smaller index acts first, bans the other front, and rejoins its queue with index `+ n` (it acts again in the next round). Whichever queue empties first loses. Using `i + n` instead of a round counter is the neat part.

Breadth-first search, which you met in the graphs lessons, is also a queue: nodes are processed in the order they were discovered, which is why BFS finds shortest paths in unweighted graphs.

## Choosing between stack, queue, deque and heap

- Need the **most recent** item: stack.
- Need the **oldest** item: queue.
- Need the best value in a **sliding window**: monotonic deque, O(n).
- Need the best value of **everything seen so far**, with arbitrary removals: heap, O(log n) each.

## Practice

1. Number of Recent Calls: a queue of timestamps.
2. Implement Queue using Stacks: two stacks, amortised O(1).
3. Implement Stack using Queues: rotate after each push.
4. Design Circular Queue: head plus count.
5. Dota2 Senate: two queues and the `+ n` trick.
6. Sliding Window Maximum: the monotonic deque.

## Keep learning

- [Double-ended queue on Wikipedia](https://en.wikipedia.org/wiki/Double-ended_queue): how deques are built on arrays and linked lists.
- [Python collections.deque](https://docs.python.org/3/library/collections.html#collections.deque): the operations and their costs.
- [Sliding Window Maximum on LeetCode](https://leetcode.com/problems/sliding-window-maximum/): the monotonic deque in its classic form.
