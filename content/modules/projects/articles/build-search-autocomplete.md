---
title: Build search autocomplete
summary: Build the box that finishes your sentence as you type. You store phrases in a trie, rank them by how often people search them, make lookups fast by keeping the best few at every node, learn from new searches, and serve it with a page that waits for typing to pause and drops stale answers.
level: intermediate
minutes: 30
---
Type "sys" into a search box and, before you finish, it offers "system design" and "system design interview". That box answers on every keystroke for every user, so it has to be fast: a suggestion that arrives after the next key press is useless. "Design autocomplete" is one of the most common system design questions, and building a small one shows you exactly where the speed comes from.

You start with a **trie**, a tree of characters where every phrase with the same beginning shares the same path. Then you make it fast by storing the best few answers at every node, so a lookup only walks the prefix. Then you let it learn from searches, and finally you serve it with a page that does not flood the server.

Each checkpoint has a goal, hints and checks. The full reference solution in four languages is near the end.

## What you will build

- A trie of search phrases, each with a count of how often it was searched.
- `suggest(prefix)`: the `k` most searched phrases that start with the prefix, most searched first and A to Z on a tie.
- A fast version that keeps the top `k` at every node, so a lookup costs the length of the prefix and nothing more.
- Input cleaning, so "  SYSTEM  Design" and "system design" count as the same phrase.
- A web server with `/suggest` and `/search`, and a page with debouncing, cancelled requests and arrow keys.

```flow
title: One keystroke
Key press -> Page: wait 150 ms for typing to pause
Page -> Server: GET /suggest?q=sy
Server -> Trie: walk s then y
Trie -> Server: top list kept at that node
Server -> Page: system design, system call
```

## Starter code

```python
# autocomplete.py: fill in each TODO, then run the checks at the bottom
def normalize(text):
    """Lower case, single spaces, no leading space, at most one trailing space. TODO (checkpoint 3)."""
    raise NotImplementedError

class Node:
    def __init__(self):
        self.children = {}                 # character -> Node
        self.phrase = None                 # set when a phrase ends here
        self.top = []                      # best phrases below this node (checkpoint 2)

class Autocomplete:
    def __init__(self, k=3):
        self.k = k
        self.root = Node()
        self.counts = {}                   # phrase -> how often it was searched

    def add(self, text, times=1):
        """Count a search for this phrase. TODO (checkpoints 1, 2 and 3)."""
        raise NotImplementedError

    def suggest_slow(self, text):
        """The k most searched phrases that start with text, found by walking the trie. TODO (checkpoint 1)."""
        raise NotImplementedError

    def suggest(self, text):
        """The same answer, read from the prefix's node. TODO (checkpoint 2)."""
        raise NotImplementedError

if __name__ == "__main__":
    ac = Autocomplete(k=2)
    for phrase, times in [("cat", 5), ("car", 9), ("cart", 2), ("dog", 4)]:
        ac.add(phrase, times)
    assert ac.suggest_slow("ca") == ["car", "cat"]
    assert ac.suggest("ca") == ["car", "cat"] and ac.suggest("") == ["car", "cat"]
    assert ac.suggest("cart") == ["cart"] and ac.suggest("x") == []
    ac.add("cart", 8)                              # 10 searches now
    assert ac.suggest("ca") == ["cart", "car"]
    ac.add("dog", 5)                               # 9, the same as car: A to Z decides
    assert ac.suggest("") == ["cart", "car"]
    assert normalize("  Cat  FOOD ") == "cat food " and normalize("CA") == "ca" and normalize("   ") == ""
    ac.add("  CAT ")
    assert ac.counts["cat"] == 6
    print("all checks passed")
```

## Checkpoint 1: a trie and a slow suggest

**Goal:** store phrases in a trie and find the most searched ones under a prefix by looking at all of them.

Each node has a map from the next character to a child node. To add "car", walk from the root through `c`, `a` and `r`, creating nodes that do not exist yet, and mark the last node with the phrase. "cart" then shares the first three nodes with "car", which is why tries are good at prefixes: everything that starts with "ca" sits under one node.

Keep the counts in a separate map from phrase to number. `add(text, times)` adds `times` to the count, so `add("car", 9)` means nine people searched for it.

For `suggest_slow(prefix)`, walk down the prefix. If a character is missing, nothing matches. Otherwise visit every node below with a stack, collect each phrase you find, sort by count (highest first, then A to Z) and keep the first `k`.

This is correct, and for a few thousand phrases it is fast enough. But a prefix like "s" may have millions of phrases under it, and you would visit all of them on every keystroke.

**Checks:** with `cat` 5, `car` 9, `cart` 2 and `dog` 4 and `k=2`, `suggest_slow("ca")` is `car, cat`. A prefix that matches nothing gives an empty list.

## Checkpoint 2: keep the answer at every node

**Goal:** `suggest` returns the same answer as `suggest_slow`, but only walks the prefix.

Store the answer in advance. Give every node a `top` list: the `k` best phrases anywhere below it. Then `suggest` walks the prefix and returns that node's list. A lookup costs O(length of the prefix), whatever the number of phrases. This is the trade every fast system makes: more work and memory when writing, so reading is cheap.

How do you keep the lists right when a count changes? Here is the key observation. **Counts only go up.** When phrase P gets more searches, no other phrase changes, so the only thing that can change in any list is P itself: it may enter a list, or move up inside it. And P only appears in the lists of nodes on its own path, from the root to its last character. So in `add`, after updating the count, visit each node on P's path, put P in its list if it is not there, sort, and cut back to `k`.

That costs O(length × k log k) per search, which is small because `k` is small (5 or 10 in real products). Memory grows by `k` references per node.

> **Common mistake:** letting counts go down, for example to delete a phrase or to make old searches count less. Then a phrase can fall out of a list and the next best one, which may be anywhere below, has to come back in. The shortcut no longer works, and you have to rebuild the lists along the path from the children's lists.

**Checks:** `suggest` and `suggest_slow` give the same answer for every prefix of every phrase. `suggest("")` returns the overall top `k`. After `add("cart", 8)` makes cart 10, `suggest("ca")` is `cart, car`. When dog reaches 9, the same as car, car comes first because of A to Z.

## Checkpoint 3: clean input and learn from searches

**Goal:** the same phrase typed differently is counted once, and every search makes that phrase rank higher.

People type "System Design", "system  design" and " system design". Without cleaning, those are three phrases with three small counts, and none of them ranks. Write `normalize`: lower case, split on spaces and join with single spaces, no leading space. Keep one trailing space if the text ended with one, because "system " is a different prefix from "system": it should not suggest "systematic". When adding a phrase, strip that trailing space too.

Now every real search calls `add(query)`, and suggestions improve on their own. Real systems do not update the trie on every search. They write searches to a log, count them in a batch job every few minutes or every day, and build a fresh trie that replaces the old one. That is faster, and it lets them filter before anything is suggested:

- **Rare queries** are often personal ("flat 4b rent receipt"), so phrases searched by fewer than a few people are never suggested.
- **Offensive or harmful phrases** are removed from the list.
- **Recency** matters for news, so recent searches count more than old ones.

**Checks:** `normalize("  Cat  FOOD ")` is `"cat food "`, `normalize("   ")` is empty, and `add("  CAT ")` adds one to `cat`.

## Checkpoint 4: serve it as you type

**Goal:** a page that suggests as you type, without sending a request per keystroke or showing old answers.

The server has two routes. `GET /suggest?q=...` returns the suggestions with their counts, and `POST /search` records a search. A `ThreadingHTTPServer` handles requests at the same time, so a lock protects the trie: one thread could otherwise read a node's list while another is sorting it.

```python
# server.py: run next to autocomplete.py, then open http://localhost:8000
import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse
from autocomplete import Autocomplete

ac = Autocomplete(k=5)
lock = threading.Lock()                    # many requests at once share one trie
SEED = {"system design": 50, "system design interview": 40, "sql joins": 35, "system call": 10,
        "sorting algorithms": 30, "stack vs queue": 20, "binary search": 45, "sql indexes": 20,
        "sliding window": 25, "segment tree": 12, "dynamic programming": 38, "dijkstra": 18}
for phrase, times in SEED.items():
    ac.add(phrase, times)

class Handler(BaseHTTPRequestHandler):
    def send_json(self, status, data):
        body = json.dumps(data).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        url = urlparse(self.path)
        if url.path == "/":
            body = open("index.html", "rb").read()
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        elif url.path == "/suggest":
            q = parse_qs(url.query).get("q", [""])[0][:100]
            with lock:
                found = [{"phrase": p, "count": ac.counts[p]} for p in ac.suggest(q)]
            self.send_json(200, {"q": q, "suggestions": found})
        else:
            self.send_json(404, {"error": "not found"})

    def do_POST(self):
        if urlparse(self.path).path != "/search":
            return self.send_json(404, {"error": "not found"})
        length = int(self.headers.get("Content-Length", 0))
        try:
            q = str(json.loads(self.rfile.read(length) or b"{}").get("q", ""))
        except (ValueError, AttributeError):
            return self.send_json(400, {"error": "send JSON like {\"q\": \"binary search\"}"})
        if not q.strip() or len(q) > 100:
            return self.send_json(400, {"error": "q must be 1 to 100 characters"})
        with lock:
            ac.add(q)                      # every search makes that phrase rank higher
        self.send_json(200, {"ok": True})

ThreadingHTTPServer(("localhost", 8000), Handler).serve_forever()
```

Two ideas in the page matter in interviews:

- **Debouncing.** Typing "system design" is 13 key presses. Instead of 13 requests, start a 150 ms timer on each key press and reset it on the next one. A request goes out only when typing pauses.
- **Cancelling stale requests.** Requests can come back out of order: the answer for "sy" may arrive after the answer for "sys" and overwrite it. Before each request, abort the previous one with an `AbortController`, so only the answer for the latest text is shown.

The page also inserts suggestions with `textContent`, so a phrase containing HTML cannot run script, and lets you move through the list with the arrow keys.

```html
<!doctype html>
<meta charset="utf-8">
<title>Search</title>
<style>
  body { font: 16px system-ui, sans-serif; max-width: 32rem; margin: 3rem auto; }
  input { width: 100%; padding: .6rem; font-size: 1rem; box-sizing: border-box; }
  ul { list-style: none; padding: 0; margin: 0; border: 1px solid #ddd; }
  li { padding: .5rem .6rem; cursor: pointer; }
  li.active, li:hover { background: #eef6f5; }
  small { color: #777; }
</style>
<input id="q" placeholder="Search topics" autocomplete="off" autofocus>
<ul id="list"></ul>
<p id="note"></p>
<script>
const input = document.getElementById('q'), list = document.getElementById('list');
let timer = null, controller = null, items = [], active = -1;

function render() {
  list.replaceChildren(...items.map((s, i) => {
    const li = document.createElement('li');
    li.textContent = s.phrase + ' ';               // textContent, never innerHTML
    const count = document.createElement('small');
    count.textContent = s.count + ' searches';
    li.append(count);
    if (i === active) li.className = 'active';
    li.onclick = () => search(s.phrase);
    return li;
  }));
}

async function fetchSuggestions(q) {
  if (controller) controller.abort();              // drop the answer to an older keystroke
  controller = new AbortController();
  try {
    const res = await fetch('/suggest?q=' + encodeURIComponent(q), { signal: controller.signal });
    items = (await res.json()).suggestions;
    active = -1;
    render();
  } catch (e) {
    if (e.name !== 'AbortError') throw e;
  }
}

async function search(q) {
  await fetch('/search', { method: 'POST', body: JSON.stringify({ q }) });
  document.getElementById('note').textContent = 'Searched for ' + q;
  input.value = '';
  items = [];
  render();
}

input.addEventListener('input', () => {
  clearTimeout(timer);                             // debounce: wait until typing pauses
  timer = setTimeout(() => fetchSuggestions(input.value), 150);
});

input.addEventListener('keydown', e => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    const step = e.key === 'ArrowDown' ? 1 : -1;
    active = (active + 1 + step + items.length + 1) % (items.length + 1) - 1;   // -1 is the text box
    render();
  } else if (e.key === 'Enter' && input.value.trim()) {
    search(active >= 0 ? items[active].phrase : input.value);
  }
});
</script>
```

Run `python3 server.py`, open http://localhost:8000 and type. You can also try it with curl:

```bash
curl 'localhost:8000/suggest?q=s'
for i in $(seq 1 60); do curl -s -X POST localhost:8000/search -d '{"q": "Segment  Tree"}'; done
curl 'localhost:8000/suggest?q=s'
```

**Checks:** at first, `s` suggests system design (50) first. After 60 searches for "Segment  Tree", written with odd spaces and capitals, `segment tree` has 72 searches and is first. Posting text that is not JSON gives a 400 with a clear message. Typing quickly in the page sends one request when you stop, not one per key.

## Reference solution

The trie, the fast and slow suggest, and input cleaning from checkpoints 1 to 3, with a demo that ranks, re-ranks after a burst of searches, and checks that the fast and slow answers agree for every prefix. All four versions print the same lines.

```python
def normalize(text):
    """Lower case, single spaces, no leading space. Keep one trailing space: 'system ' is a different prefix."""
    words = text.lower().split()
    out = " ".join(words)
    return out + " " if out and text[-1].isspace() else out

class Node:
    def __init__(self):
        self.children = {}                 # character -> Node
        self.phrase = None                 # set when a phrase ends here
        self.top = []                      # best phrases below this node, at most k

class Autocomplete:
    def __init__(self, k=3):
        self.k = k
        self.root = Node()
        self.counts = {}                   # phrase -> how often it was searched

    def rank(self, phrase):
        return (-self.counts[phrase], phrase)    # most searched first, then A to Z

    def add(self, text, times=1):
        phrase = normalize(text).strip()
        if not phrase:
            return
        self.counts[phrase] = self.counts.get(phrase, 0) + times
        node = self.root
        path = [node]
        for ch in phrase:
            node = node.children.setdefault(ch, Node())
            path.append(node)
        node.phrase = phrase
        # counts only go up, so only this phrase can enter or move inside each list
        for n in path:
            if phrase not in n.top:
                n.top.append(phrase)
            n.top.sort(key=self.rank)
            del n.top[self.k:]

    def find(self, prefix):
        node = self.root
        for ch in prefix:
            node = node.children.get(ch)
            if node is None:
                return None
        return node

    def suggest(self, text):
        node = self.find(normalize(text))
        return [] if node is None else list(node.top)

    def suggest_slow(self, text):
        """Checkpoint 1: walk every phrase under the prefix, then sort."""
        node = self.find(normalize(text))
        found, stack = [], [node] if node else []
        while stack:
            n = stack.pop()
            if n.phrase is not None:
                found.append(n.phrase)
            stack.extend(n.children.values())
        return sorted(found, key=self.rank)[:self.k]

def show(ac, text):
    items = ", ".join(f"{p} ({ac.counts[p]})" for p in ac.suggest(text))
    print(f"'{text}' -> {items if items else 'nothing'}")

ac = Autocomplete(k=3)
for phrase, times in [("system design", 50), ("System Design  Interview", 40), ("sql joins", 35),
                      ("system call", 10), ("sorting algorithms", 30), ("stack vs queue", 20),
                      ("binary search", 45), ("sql indexes", 20)]:
    ac.add(phrase, times)
for text in ("s", "sy", "SYSTEM ", "system d", "sql", "b", "x", ""):
    show(ac, text)
ac.add("system call", 45)                  # a burst of searches moves it up
show(ac, "s")
show(ac, "system")
ac.add("sql indexes", 16)                  # 36 now, so it passes sql joins (35)
show(ac, "sql")
agree = all(ac.suggest(p[:i]) == ac.suggest_slow(p[:i]) for p in ac.counts for i in range(len(p) + 1))
print("fast and slow agree:", "yes" if agree else "no")
print("phrases:", len(ac.counts))
```

```cpp
#include <algorithm>
#include <cctype>
#include <cstdio>
#include <map>
#include <memory>
#include <sstream>
#include <string>
#include <utility>
#include <vector>
using namespace std;

string normalize(const string& text) {
    string lower;
    for (char c : text) lower += (char)tolower((unsigned char)c);
    istringstream in(lower);
    string word, out;
    while (in >> word) out += (out.empty() ? "" : " ") + word;
    if (!out.empty() && isspace((unsigned char)text.back())) out += ' ';
    return out;
}

struct Node {
    map<char, unique_ptr<Node>> children;  // character -> Node
    string phrase;                         // not empty when a phrase ends here
    vector<string> top;                    // best phrases below this node, at most k
};

class Autocomplete {
    size_t k;
    Node root;

    bool before(const string& a, const string& b) const {   // most searched first, then A to Z
        int ca = counts.at(a), cb = counts.at(b);
        return ca != cb ? ca > cb : a < b;
    }

    const Node* find(const string& prefix) const {
        const Node* node = &root;
        for (char ch : prefix) {
            auto it = node->children.find(ch);
            if (it == node->children.end()) return nullptr;
            node = it->second.get();
        }
        return node;
    }

public:
    map<string, int> counts;               // phrase -> how often it was searched

    explicit Autocomplete(size_t k = 3) : k(k) {}

    void add(const string& text, int times = 1) {
        string phrase = normalize(text);
        if (!phrase.empty() && phrase.back() == ' ') phrase.pop_back();
        if (phrase.empty()) return;
        counts[phrase] += times;
        Node* node = &root;
        vector<Node*> path{node};
        for (char ch : phrase) {
            auto& child = node->children[ch];
            if (!child) child = make_unique<Node>();
            node = child.get();
            path.push_back(node);
        }
        node->phrase = phrase;
        auto cmp = [this](const string& a, const string& b) { return before(a, b); };
        for (Node* n : path) {               // counts only go up, so only this phrase moves
            if (find_if(n->top.begin(), n->top.end(), [&](const string& p) { return p == phrase; }) == n->top.end())
                n->top.push_back(phrase);
            sort(n->top.begin(), n->top.end(), cmp);
            if (n->top.size() > k) n->top.resize(k);
        }
    }

    vector<string> suggest(const string& text) const {
        const Node* node = find(normalize(text));
        return node ? node->top : vector<string>{};
    }

    vector<string> suggestSlow(const string& text) const {   // checkpoint 1
        const Node* node = find(normalize(text));
        vector<string> found;
        vector<const Node*> stack;
        if (node) stack.push_back(node);
        while (!stack.empty()) {
            const Node* n = stack.back();
            stack.pop_back();
            if (!n->phrase.empty()) found.push_back(n->phrase);
            for (auto& [ch, child] : n->children) stack.push_back(child.get());
        }
        sort(found.begin(), found.end(), [this](const string& a, const string& b) { return before(a, b); });
        if (found.size() > k) found.resize(k);
        return found;
    }
};

void show(const Autocomplete& ac, const string& text) {
    string items;
    for (auto& p : ac.suggest(text))
        items += (items.empty() ? "" : ", ") + p + " (" + to_string(ac.counts.at(p)) + ")";
    printf("'%s' -> %s\n", text.c_str(), items.empty() ? "nothing" : items.c_str());
}

int main() {
    Autocomplete ac(3);
    vector<pair<string, int>> start = {{"system design", 50}, {"System Design  Interview", 40}, {"sql joins", 35},
                                       {"system call", 10}, {"sorting algorithms", 30}, {"stack vs queue", 20},
                                       {"binary search", 45}, {"sql indexes", 20}};
    for (auto& [phrase, times] : start) ac.add(phrase, times);
    for (string text : {"s", "sy", "SYSTEM ", "system d", "sql", "b", "x", ""}) show(ac, text);
    ac.add("system call", 45);
    show(ac, "s");
    show(ac, "system");
    ac.add("sql indexes", 16);
    show(ac, "sql");
    bool agree = true;
    for (auto& [p, c] : ac.counts)
        for (size_t i = 0; i <= p.size(); i++)
            if (ac.suggest(p.substr(0, i)) != ac.suggestSlow(p.substr(0, i))) agree = false;
    printf("fast and slow agree: %s\n", agree ? "yes" : "no");
    printf("phrases: %zu\n", ac.counts.size());
}
```

```java
import java.util.*;

class Node {
    final Map<Character, Node> children = new HashMap<>();   // character -> Node
    String phrase = null;                                    // set when a phrase ends here
    List<String> top = new ArrayList<>();                    // best phrases below this node, at most k
}

class Autocomplete {
    private final int k;
    private final Node root = new Node();
    final Map<String, Integer> counts = new HashMap<>();     // phrase -> how often it was searched
    private final Comparator<String> rank =                  // most searched first, then A to Z
        Comparator.<String>comparingInt(p -> -counts.get(p)).thenComparing(Comparator.naturalOrder());

    Autocomplete(int k) { this.k = k; }

    static String normalize(String text) {
        String out = String.join(" ", text.toLowerCase().trim().split("\\s+")).trim();
        return !out.isEmpty() && Character.isWhitespace(text.charAt(text.length() - 1)) ? out + " " : out;
    }

    void add(String text, int times) {
        String phrase = normalize(text).trim();
        if (phrase.isEmpty()) return;
        counts.merge(phrase, times, Integer::sum);
        Node node = root;
        List<Node> path = new ArrayList<>(List.of(node));
        for (char ch : phrase.toCharArray()) {
            node = node.children.computeIfAbsent(ch, c -> new Node());
            path.add(node);
        }
        node.phrase = phrase;
        for (Node n : path) {                                // counts only go up, so only this phrase moves
            if (!n.top.contains(phrase)) n.top.add(phrase);
            n.top.sort(rank);
            if (n.top.size() > k) n.top = new ArrayList<>(n.top.subList(0, k));
        }
    }

    private Node find(String prefix) {
        Node node = root;
        for (char ch : prefix.toCharArray()) {
            node = node.children.get(ch);
            if (node == null) return null;
        }
        return node;
    }

    List<String> suggest(String text) {
        Node node = find(normalize(text));
        return node == null ? List.of() : new ArrayList<>(node.top);
    }

    List<String> suggestSlow(String text) {                  // checkpoint 1: walk every phrase, then sort
        Node node = find(normalize(text));
        List<String> found = new ArrayList<>();
        Deque<Node> stack = new ArrayDeque<>();
        if (node != null) stack.push(node);
        while (!stack.isEmpty()) {
            Node n = stack.pop();
            if (n.phrase != null) found.add(n.phrase);
            n.children.values().forEach(stack::push);
        }
        found.sort(rank);
        return found.size() > k ? found.subList(0, k) : found;
    }
}

public class Main {
    static void show(Autocomplete ac, String text) {
        List<String> items = new ArrayList<>();
        for (String p : ac.suggest(text)) items.add(p + " (" + ac.counts.get(p) + ")");
        System.out.println("'" + text + "' -> " + (items.isEmpty() ? "nothing" : String.join(", ", items)));
    }

    public static void main(String[] args) {
        Autocomplete ac = new Autocomplete(3);
        Object[][] start = {{"system design", 50}, {"System Design  Interview", 40}, {"sql joins", 35},
                            {"system call", 10}, {"sorting algorithms", 30}, {"stack vs queue", 20},
                            {"binary search", 45}, {"sql indexes", 20}};
        for (Object[] row : start) ac.add((String) row[0], (Integer) row[1]);
        for (String text : List.of("s", "sy", "SYSTEM ", "system d", "sql", "b", "x", "")) show(ac, text);
        ac.add("system call", 45);
        show(ac, "s");
        show(ac, "system");
        ac.add("sql indexes", 16);
        show(ac, "sql");
        boolean agree = true;
        for (String p : ac.counts.keySet())
            for (int i = 0; i <= p.length(); i++)
                if (!ac.suggest(p.substring(0, i)).equals(ac.suggestSlow(p.substring(0, i)))) agree = false;
        System.out.println("fast and slow agree: " + (agree ? "yes" : "no"));
        System.out.println("phrases: " + ac.counts.size());
    }
}
```

```javascript
function normalize(text) {
  const out = text.toLowerCase().split(/\s+/).filter(Boolean).join(' ');
  return out && /\s$/.test(text) ? out + ' ' : out;
}

class Node {
  constructor() {
    this.children = new Map();             // character -> Node
    this.phrase = null;                    // set when a phrase ends here
    this.top = [];                         // best phrases below this node, at most k
  }
}

class Autocomplete {
  constructor(k = 3) {
    this.k = k;
    this.root = new Node();
    this.counts = new Map();               // phrase -> how often it was searched
  }

  compare(a, b) {                          // most searched first, then A to Z
    const d = this.counts.get(b) - this.counts.get(a);
    return d !== 0 ? d : (a < b ? -1 : a > b ? 1 : 0);
  }

  add(text, times = 1) {
    const phrase = normalize(text).trim();
    if (!phrase) return;
    this.counts.set(phrase, (this.counts.get(phrase) || 0) + times);
    let node = this.root;
    const path = [node];
    for (const ch of phrase) {
      if (!node.children.has(ch)) node.children.set(ch, new Node());
      node = node.children.get(ch);
      path.push(node);
    }
    node.phrase = phrase;
    for (const n of path) {                // counts only go up, so only this phrase moves
      if (!n.top.includes(phrase)) n.top.push(phrase);
      n.top.sort((a, b) => this.compare(a, b));
      n.top.length = Math.min(n.top.length, this.k);
    }
  }

  find(prefix) {
    let node = this.root;
    for (const ch of prefix) {
      node = node.children.get(ch);
      if (!node) return null;
    }
    return node;
  }

  suggest(text) {
    const node = this.find(normalize(text));
    return node ? [...node.top] : [];
  }

  suggestSlow(text) {                      // checkpoint 1: walk every phrase, then sort
    const node = this.find(normalize(text));
    const found = [], stack = node ? [node] : [];
    while (stack.length) {
      const n = stack.pop();
      if (n.phrase !== null) found.push(n.phrase);
      stack.push(...n.children.values());
    }
    return found.sort((a, b) => this.compare(a, b)).slice(0, this.k);
  }
}

function show(ac, text) {
  const items = ac.suggest(text).map(p => `${p} (${ac.counts.get(p)})`).join(', ');
  console.log(`'${text}' -> ${items || 'nothing'}`);
}

const ac = new Autocomplete(3);
for (const [phrase, times] of [['system design', 50], ['System Design  Interview', 40], ['sql joins', 35],
                               ['system call', 10], ['sorting algorithms', 30], ['stack vs queue', 20],
                               ['binary search', 45], ['sql indexes', 20]]) {
  ac.add(phrase, times);
}
for (const text of ['s', 'sy', 'SYSTEM ', 'system d', 'sql', 'b', 'x', '']) show(ac, text);
ac.add('system call', 45);
show(ac, 's');
show(ac, 'system');
ac.add('sql indexes', 16);
show(ac, 'sql');
const same = (x, y) => x.length === y.length && x.every((v, i) => v === y[i]);
let agree = true;
for (const p of ac.counts.keys())
  for (let i = 0; i <= p.length; i++)
    if (!same(ac.suggest(p.slice(0, i)), ac.suggestSlow(p.slice(0, i)))) agree = false;
console.log('fast and slow agree:', agree ? 'yes' : 'no');
console.log('phrases:', ac.counts.size);
```

## Stretch goals

- **Typo tolerance.** Also suggest phrases one edit away from the prefix, so "sytem" still finds "system design". Walk the trie while tracking an edit distance and stop branches that go over 1.
- **Recency.** Multiply every count by 0.9 each day, and rebuild the top lists from the children, since counts now go down.
- **A batch pipeline.** Write searches to a log file, count them with a script every minute, and swap in a freshly built trie without stopping the server.
- **A minimum count.** Never suggest a phrase searched fewer than 3 times, and test that a one-off search does not appear.
- **Cache popular prefixes.** Send `Cache-Control` for one- and two-letter prefixes, which are asked for most often and change least.

## Interview questions

**Q:** How do you make autocomplete fast enough to answer on every keystroke?

Store phrases in a trie and keep the top k phrases at every node, worked out when the data changes. A lookup then walks the prefix and returns a stored list, so it costs the length of the prefix, not the number of matching phrases. On top of that, the client debounces requests and caches answers, and short popular prefixes can be cached at the browser or a CDN.

**Q:** Why keep the top k at every node instead of searching the subtree?

A short prefix like "s" can have millions of phrases under it, and visiting them all on every keystroke is far too slow. Keeping the answer at each node costs k references per node and some work when counts change, which is a good trade because reads vastly outnumber writes.

**Q:** How do the stored top lists stay correct as counts change?

If counts only increase, a search for one phrase can only change that phrase's position, and only in the lists on its own path. So I update those lists: insert the phrase if missing, sort, and trim to k. If counts can decrease, I rebuild each list on the path from its children's lists instead.

**Q:** Where do the counts come from in a real system?

From search logs. A batch or streaming job counts phrases over a time window, weights recent searches more, removes rare and offensive phrases, and builds a new trie. Servers load the new snapshot and switch to it, so lookups never wait for counting.

**Q:** How would you scale this to many servers and billions of phrases?

The trie for the popular phrases often fits in memory, so I would copy it to many servers behind a load balancer. If it does not fit, I would split it by prefix, for example a to m on one group and n to z on another, with a lookup table to route each request. I would also cache hot prefixes and send the most popular answers to the client in advance.

**Q:** What does the client do to avoid wasted requests?

It debounces, sending a request only after typing pauses, cancels the previous request so an older answer cannot overwrite a newer one, and caches answers it has already seen, so pressing backspace does not ask again.

## Further reading

- [Trie on Wikipedia](https://en.wikipedia.org/wiki/Trie): the data structure and its variants, such as compressed tries.
- [AbortController on MDN](https://developer.mozilla.org/en-US/docs/Web/API/AbortController): cancelling a fetch that is no longer needed.
- [setTimeout on MDN](https://developer.mozilla.org/en-US/docs/Web/API/Window/setTimeout): the timer used to debounce typing.
- [Python http.server](https://docs.python.org/3/library/http.server.html): the server classes used in checkpoint 4.
