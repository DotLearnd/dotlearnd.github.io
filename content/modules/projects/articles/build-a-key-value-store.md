---
title: Build a key-value store that survives a crash
summary: Build a tiny Redis: get, set and delete with expiry, an append-only log so data survives a restart, compaction to keep the log small, and a TCP server you can talk to with nc. Along the way you learn why databases write logs and what fsync really buys you.
level: intermediate
minutes: 28
---
Redis, the key-value database that sits behind half the caches on the internet, started as one person's small program. In this project you build a small version of it yourself. You begin with a dictionary, add expiry, then make it **durable**: data written before a crash or a restart is still there afterwards. That last step is where you learn how real databases think, through an append-only log, replay on startup, compaction and the trade-off behind `fsync`.

This project pairs well with the system design lesson on key-value stores: there you design one at scale, here you build the heart of one with your own hands.

## What you will build

- `set(key, value, ttl)`, `get(key)` and `delete(key)`, with keys that can expire.
- An **append-only log**: every change is written as one line at the end of a file.
- **Replay**: on startup, read the log from the top and rebuild the data.
- **Compaction**: rewrite the log so it holds only what is still alive.
- A TCP server that speaks a simple text protocol, like Redis does.

```flow
title: Writes go to the log, reads come from memory
Client -> Server: SET city Mumbai
Server -> Log file: append one line and fsync
Server -> Memory: update the dictionary
Server -> Client: OK
Client -> Server: GET city
Memory -> Client: Mumbai
```

## Starter code

Keep the logic in `kv.py` and the server in `kvserver.py`. The starter passes `now` in explicitly, so the checks can travel through time.

```python
# kv.py: fill in each TODO, then run the checks at the bottom
class KV:
    def __init__(self):
        self.data = {}          # key -> (value, expires_at or None)
        self.log = []           # one line per change; a file in the real server

    def _append(self, line):
        self.log.append(line)   # the disk version overrides this

    def set(self, key, value, ttl=None, now=0):
        raise NotImplementedError   # TODO (checkpoints 1 and 2)

    def get(self, key, now=0):
        raise NotImplementedError   # TODO (checkpoint 1)

    def delete(self, key):
        raise NotImplementedError   # TODO (checkpoints 1 and 2)

    def load(self, lines, now=0):
        raise NotImplementedError   # TODO (checkpoint 3)

    def live_lines(self, now=0):
        raise NotImplementedError   # TODO (checkpoint 4)

if __name__ == "__main__":
    s = KV()
    s.set("a", "1")
    s.set("t", "x", ttl=30, now=0)
    assert s.get("a") == "1" and s.get("t", now=29) == "x" and s.get("t", now=30) is None
    assert s.delete("a") and not s.delete("a")
    copy = KV()
    copy.load(s.log, now=0)
    assert copy.get("a") is None and copy.get("t", now=10) == "x"
    print("all checks passed")
```

## Checkpoint 1: a dictionary with expiry

**Goal:** `set`, `get` and `delete` work, and keys with a `ttl` disappear on time.

Store each key as a pair: the value and the moment it expires, `now + ttl`, or nothing for keys that never expire. Store the **moment**, not the number of seconds left. "Expires at 1,700,000,030" stays true forever; "30 seconds left" is wrong one second later.

There are two ways to remove expired keys:

- **Lazy expiry:** check when someone reads the key. If it has expired, delete it and answer "not found". Cheap and simple, but a key nobody reads stays in memory.
- **Active expiry:** a background job looks at some keys every so often and deletes expired ones. Redis does both: lazy on every read, plus a job that samples 20 random keys with a time limit, ten times a second.

Start with lazy expiry only.

**Checks:** a key set with `ttl=30` at second 0 is there at second 29 and gone at second 30. Deleting a key returns true; deleting it again returns false.

## Checkpoint 2: an append-only log

**Goal:** every change is recorded as one line, in order.

Why a log and not "save the whole dictionary after each change"? Writing a whole snapshot costs time in proportion to the data; appending one line costs the same whether you hold ten keys or ten million. Appending is also the fastest thing a disk does, because it never jumps around.

Use a simple tab-separated format, one change per line:

```text
SET	city	-	Pune          # key city, never expires ("-"), value Pune
SET	otp	30	4821          # expires at second 30
DEL	name
```

Write the **absolute** expiry time in the line for the reason above: when you replay the log tomorrow, "expires at 30" still means the right thing. Reject keys and values that contain a tab or a newline, or the format breaks; a stretch goal replaces this with length prefixes.

Only log changes that happened: `delete` of a missing key writes nothing.

**Checks:** after `set name`, `set city Pune`, `set otp` with a ttl, `set city Mumbai` and `delete name`, the log has exactly 5 lines.

## Checkpoint 3: replay after a restart

**Goal:** a new store that reads the log ends up with the same data.

`load(lines, now)` goes through the lines in order and applies each one, **without** writing new log lines. Three cases need care:

1. A `SET` whose expiry has already passed must still **remove** any older value of that key, because when it happened it overwrote that value.
2. A `DEL` of a key that is not there is fine; ignore it.
3. The last line may be **half written** if the process crashed in the middle of a write. Skip any line that does not have the right number of parts, instead of crashing on startup.

```flow
title: Starting up from the log
Log file -> Replay: line 1, SET city Pune
Log file -> Replay: line 2, SET city Mumbai
Log file -> Replay: line 3, half a line from a crash
Replay -> Memory: city is Mumbai, bad line skipped
```

**Checks:** replaying the 5-line log at second 40 gives `city = Mumbai`, no `name`, and no `otp`. Adding a broken last line such as `SET	city	-` changes nothing.

## Checkpoint 4: compaction

**Goal:** keep the log from growing forever.

A key updated a million times has a million lines, but only the last one matters. Compaction writes a fresh log with one `SET` line per live key, then swaps it in.

The swap must be safe if the computer dies halfway through. Never edit the old file in place. Write the new log to `kv.log.tmp`, flush it to disk, then **rename** it over `kv.log`. On every common file system a rename within one folder is atomic: afterwards there is either the old complete file or the new complete file, never a mix.

Redis calls this an AOF rewrite. It also offers snapshots (RDB files) and can combine both: load the snapshot, then replay only the log written after it.

**Checks:** after compaction at second 40, the log is one line, `SET city - Mumbai`.

## Checkpoint 5: a server you can talk to

**Goal:** a TCP server with a Redis-like text protocol.

The server below uses only Python's standard library. Each client sends one command per line: `SET key value`, `SETEX key seconds value`, `GET key`, `DEL key` or `COMPACT`. `DiskKV` swaps the in-memory log for a real file by overriding `_append`, which is why the starter routed every write through that one method.

```python
# kvserver.py: run it, then connect with: nc localhost 6380
import os
import socketserver
import threading
import time
from kv import KV

class DiskKV(KV):
    def __init__(self, path):
        super().__init__()
        self.path = path
        if os.path.exists(path):
            with open(path, encoding="utf-8") as f:
                self.load(f.read().splitlines(), int(time.time()))
        self.file = open(path, "a", encoding="utf-8")

    def _append(self, line):
        self.file.write(line + "\n")
        self.file.flush()
        os.fsync(self.file.fileno())            # on the disk before we answer OK

    def compact(self, now):
        tmp = self.path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            f.writelines(line + "\n" for line in self.live_lines(now))
            f.flush()
            os.fsync(f.fileno())
        self.file.close()
        os.replace(tmp, self.path)              # atomic swap of old log for new
        self.file = open(self.path, "a", encoding="utf-8")

store = DiskKV("kv.log")
lock = threading.Lock()                         # one command at a time touches the store

def run(line):
    parts = line.split(" ")
    cmd, now = parts[0].upper(), int(time.time())
    if cmd == "SET" and len(parts) >= 3:
        store.set(parts[1], " ".join(parts[2:]), now=now)
        return "OK"
    if cmd == "SETEX" and len(parts) >= 4 and parts[2].isdigit():
        store.set(parts[1], " ".join(parts[3:]), ttl=int(parts[2]), now=now)
        return "OK"
    if cmd == "GET" and len(parts) == 2:
        value = store.get(parts[1], now=now)
        return "(nil)" if value is None else value
    if cmd == "DEL" and len(parts) == 2:
        return "1" if store.delete(parts[1]) else "0"
    if cmd == "COMPACT":
        store.compact(now)
        return "OK"
    return "ERR unknown command or wrong arguments"

class Handler(socketserver.StreamRequestHandler):
    def handle(self):
        for raw in self.rfile:
            line = raw.decode("utf-8", "replace").strip()
            if not line:
                continue
            try:
                with lock:
                    reply = run(line)
            except ValueError as e:
                reply = "ERR " + str(e)
            self.wfile.write((reply + "\n").encode())

if __name__ == "__main__":
    with socketserver.ThreadingTCPServer(("localhost", 6380), Handler) as server:
        server.serve_forever()
```

Try it. Then stop the server with Ctrl+C, start it again, and `GET city` still answers:

```bash
nc localhost 6380
SET city Pune
OK
SETEX otp 30 4821
OK
GET city
Pune
DEL nobody
0
```

> **Tip:** `fsync` on every write is the safest setting and also the slowest: each write waits for the disk. Redis lets you choose: `appendfsync always`, `everysec` (the default, which can lose up to a second of writes in a crash) or `no` (leave it to the operating system). Knowing this trade-off is worth more in an interview than the code.

## Reference solution

The logic from checkpoints 1 to 4, with a demo that runs every check. All four versions print the same lines.

```python
class KV:
    def __init__(self):
        self.data = {}                          # key -> (value, expires_at or None)
        self.log = []                           # one line per change; a file in the real server

    def _append(self, line):
        self.log.append(line)

    @staticmethod
    def _line(key, value, expires_at):
        return f"SET\t{key}\t{'-' if expires_at is None else expires_at}\t{value}"

    def set(self, key, value, ttl=None, now=0):
        if any(c in key + value for c in "\t\n"):
            raise ValueError("keys and values cannot contain tabs or newlines")
        expires_at = None if ttl is None else now + ttl   # store the moment, not the seconds left
        self.data[key] = (value, expires_at)
        self._append(self._line(key, value, expires_at))

    def get(self, key, now=0):
        item = self.data.get(key)
        if item is None:
            return None
        value, expires_at = item
        if expires_at is not None and now >= expires_at:
            del self.data[key]                  # lazy expiry
            return None
        return value

    def delete(self, key):
        if key not in self.data:
            return False                        # nothing changed, nothing to log
        del self.data[key]
        self._append(f"DEL\t{key}")
        return True

    def load(self, lines, now=0):
        for line in lines:
            parts = line.split("\t", 3)
            if parts[0] == "SET" and len(parts) == 4:
                expires_at = None if parts[2] == "-" else int(parts[2])
                if expires_at is None or now < expires_at:
                    self.data[parts[1]] = (parts[3], expires_at)
                else:
                    self.data.pop(parts[1], None)   # an expired SET still replaced the old value
            elif parts[0] == "DEL" and len(parts) == 2:
                self.data.pop(parts[1], None)
            # anything else is a half-written line from a crash: skip it

    def live_lines(self, now=0):
        return [self._line(k, v, e) for k, (v, e) in sorted(self.data.items()) if e is None or now < e]

    def compact(self, now=0):
        self.log = self.live_lines(now)

def show(value):
    return "(nil)" if value is None else value

s = KV()
s.set("name", "Asha")
s.set("city", "Pune")
s.set("otp", "4821", ttl=30, now=0)
s.set("city", "Mumbai")
print("delete name:", s.delete("name"), "| again:", s.delete("name"))
print("city:", show(s.get("city")), "| name:", show(s.get("name")))
print("otp at 29:", show(s.get("otp", now=29)), "| at 30:", show(s.get("otp", now=30)))
print("log has", len(s.log), "lines")

restored = KV()
restored.load(s.log + ["SET\tcity\t-"], now=40)      # last line half written by a crash
print("after restart: city =", show(restored.get("city", 40)), "| otp =", show(restored.get("otp", 40)))

s.compact(now=40)
print("after compaction:", len(s.log), "line:", s.log[0].replace("\t", " "))
try:
    s.set("bad\tkey", "x")
except ValueError as e:
    print("error:", e)
```

```cpp
#include <algorithm>
#include <iostream>
#include <map>
#include <optional>
#include <sstream>
#include <stdexcept>
#include <string>
#include <vector>
using namespace std;

class KV {
    struct Item { string value; optional<long long> expiresAt; };
    map<string, Item> data;                                  // key -> value and expiry
    static string line(const string& k, const Item& it) {
        return "SET\t" + k + "\t" + (it.expiresAt ? to_string(*it.expiresAt) : "-") + "\t" + it.value;
    }
    static vector<string> split(const string& s, size_t maxParts) {
        vector<string> parts;
        size_t start = 0;
        while (parts.size() + 1 < maxParts) {
            size_t tab = s.find('\t', start);
            if (tab == string::npos) break;
            parts.push_back(s.substr(start, tab - start));
            start = tab + 1;
        }
        parts.push_back(s.substr(start));
        return parts;
    }
public:
    vector<string> log;                                      // one line per change
    virtual ~KV() = default;
    virtual void append(const string& l) { log.push_back(l); }

    void set(const string& key, const string& value, optional<long long> ttl = nullopt, long long now = 0) {
        if ((key + value).find_first_of("\t\n") != string::npos)
            throw invalid_argument("keys and values cannot contain tabs or newlines");
        Item it{value, ttl ? optional<long long>(now + *ttl) : nullopt};   // store the moment
        data[key] = it;
        append(line(key, it));
    }
    optional<string> get(const string& key, long long now = 0) {
        auto f = data.find(key);
        if (f == data.end()) return nullopt;
        if (f->second.expiresAt && now >= *f->second.expiresAt) { data.erase(f); return nullopt; }   // lazy expiry
        return f->second.value;
    }
    bool del(const string& key) {
        if (!data.erase(key)) return false;                  // nothing changed, nothing to log
        append("DEL\t" + key);
        return true;
    }
    void load(const vector<string>& lines, long long now = 0) {
        for (const string& l : lines) {
            vector<string> p = split(l, 4);
            if (p[0] == "SET" && p.size() == 4) {
                optional<long long> e = p[2] == "-" ? nullopt : optional<long long>(stoll(p[2]));
                if (!e || now < *e) data[p[1]] = Item{p[3], e};
                else data.erase(p[1]);                       // an expired SET still replaced the old value
            } else if (p[0] == "DEL" && p.size() == 2) {
                data.erase(p[1]);
            }                                                // anything else: half-written line, skip
        }
    }
    vector<string> liveLines(long long now = 0) {
        vector<string> out;
        for (auto& [k, it] : data) if (!it.expiresAt || now < *it.expiresAt) out.push_back(line(k, it));
        return out;
    }
    void compact(long long now = 0) { log = liveLines(now); }
};

string show(const optional<string>& v) { return v ? *v : "(nil)"; }
string yes(bool b) { return b ? "True" : "False"; }

int main() {
    KV s;
    s.set("name", "Asha");
    s.set("city", "Pune");
    s.set("otp", "4821", 30, 0);
    s.set("city", "Mumbai");
    bool first = s.del("name"), second = s.del("name");
    cout << "delete name: " << yes(first) << " | again: " << yes(second) << "\n";
    cout << "city: " << show(s.get("city")) << " | name: " << show(s.get("name")) << "\n";
    string at29 = show(s.get("otp", 29)), at30 = show(s.get("otp", 30));
    cout << "otp at 29: " << at29 << " | at 30: " << at30 << "\n";
    cout << "log has " << s.log.size() << " lines\n";

    KV restored;
    vector<string> lines = s.log;
    lines.push_back("SET\tcity\t-");                         // last line half written by a crash
    restored.load(lines, 40);
    cout << "after restart: city = " << show(restored.get("city", 40)) << " | otp = " << show(restored.get("otp", 40)) << "\n";

    s.compact(40);
    string shown = s.log[0];
    replace(shown.begin(), shown.end(), '\t', ' ');
    cout << "after compaction: " << s.log.size() << " line: " << shown << "\n";
    try { s.set("bad\tkey", "x"); } catch (const invalid_argument& e) { cout << "error: " << e.what() << "\n"; }
}
```

```java
import java.util.*;

public class Main {
    static class KV {
        record Item(String value, Long expiresAt) {}
        final TreeMap<String, Item> data = new TreeMap<>();         // key -> value and expiry
        List<String> log = new ArrayList<>();                        // one line per change

        void append(String line) { log.add(line); }

        static String line(String k, Item it) {
            return "SET\t" + k + "\t" + (it.expiresAt() == null ? "-" : it.expiresAt()) + "\t" + it.value();
        }

        void set(String key, String value, Long ttl, long now) {
            if ((key + value).matches("(?s).*[\t\n].*"))
                throw new IllegalArgumentException("keys and values cannot contain tabs or newlines");
            Item it = new Item(value, ttl == null ? null : now + ttl);   // store the moment
            data.put(key, it);
            append(line(key, it));
        }
        void set(String key, String value) { set(key, value, null, 0); }

        String get(String key, long now) {
            Item it = data.get(key);
            if (it == null) return null;
            if (it.expiresAt() != null && now >= it.expiresAt()) { data.remove(key); return null; }   // lazy expiry
            return it.value();
        }

        boolean delete(String key) {
            if (data.remove(key) == null) return false;              // nothing changed, nothing to log
            append("DEL\t" + key);
            return true;
        }

        void load(List<String> lines, long now) {
            for (String l : lines) {
                String[] p = l.split("\t", 4);
                if (p[0].equals("SET") && p.length == 4) {
                    Long e = p[2].equals("-") ? null : Long.parseLong(p[2]);
                    if (e == null || now < e) data.put(p[1], new Item(p[3], e));
                    else data.remove(p[1]);                          // an expired SET still replaced the old value
                } else if (p[0].equals("DEL") && p.length == 2) {
                    data.remove(p[1]);
                }                                                    // anything else: half-written line, skip
            }
        }

        List<String> liveLines(long now) {
            List<String> out = new ArrayList<>();
            data.forEach((k, it) -> { if (it.expiresAt() == null || now < it.expiresAt()) out.add(line(k, it)); });
            return out;
        }

        void compact(long now) { log = liveLines(now); }
    }

    static String show(String v) { return v == null ? "(nil)" : v; }
    static String yes(boolean b) { return b ? "True" : "False"; }

    public static void main(String[] args) {
        KV s = new KV();
        s.set("name", "Asha");
        s.set("city", "Pune");
        s.set("otp", "4821", 30L, 0);
        s.set("city", "Mumbai");
        boolean first = s.delete("name"), second = s.delete("name");
        System.out.println("delete name: " + yes(first) + " | again: " + yes(second));
        System.out.println("city: " + show(s.get("city", 0)) + " | name: " + show(s.get("name", 0)));
        String at29 = show(s.get("otp", 29)), at30 = show(s.get("otp", 30));
        System.out.println("otp at 29: " + at29 + " | at 30: " + at30);
        System.out.println("log has " + s.log.size() + " lines");

        KV restored = new KV();
        List<String> lines = new ArrayList<>(s.log);
        lines.add("SET\tcity\t-");                                   // last line half written by a crash
        restored.load(lines, 40);
        System.out.println("after restart: city = " + show(restored.get("city", 40)) + " | otp = " + show(restored.get("otp", 40)));

        s.compact(40);
        System.out.println("after compaction: " + s.log.size() + " line: " + s.log.get(0).replace('\t', ' '));
        try { s.set("bad\tkey", "x"); } catch (IllegalArgumentException e) { System.out.println("error: " + e.getMessage()); }
    }
}
```

```javascript
class KV {
    constructor() {
        this.data = new Map();          // key -> { value, expiresAt }
        this.log = [];                  // one line per change; a file in the real server
    }
    append(line) { this.log.push(line); }
    static line(key, { value, expiresAt }) {
        return `SET\t${key}\t${expiresAt === null ? '-' : expiresAt}\t${value}`;
    }
    set(key, value, ttl = null, now = 0) {
        if (/[\t\n]/.test(key + value)) throw new Error('keys and values cannot contain tabs or newlines');
        const item = { value, expiresAt: ttl === null ? null : now + ttl };   // store the moment
        this.data.set(key, item);
        this.append(KV.line(key, item));
    }
    get(key, now = 0) {
        const item = this.data.get(key);
        if (!item) return null;
        if (item.expiresAt !== null && now >= item.expiresAt) { this.data.delete(key); return null; }   // lazy expiry
        return item.value;
    }
    delete(key) {
        if (!this.data.delete(key)) return false;                // nothing changed, nothing to log
        this.append(`DEL\t${key}`);
        return true;
    }
    load(lines, now = 0) {
        for (const line of lines) {
            const p = line.split('\t');
            if (p[0] === 'SET' && p.length >= 4) {
                const value = p.slice(3).join('\t');
                const expiresAt = p[2] === '-' ? null : Number(p[2]);
                if (expiresAt === null || now < expiresAt) this.data.set(p[1], { value, expiresAt });
                else this.data.delete(p[1]);                     // an expired SET still replaced the old value
            } else if (p[0] === 'DEL' && p.length === 2) {
                this.data.delete(p[1]);
            }                                                    // anything else: half-written line, skip
        }
    }
    liveLines(now = 0) {
        return [...this.data.keys()].sort()
            .filter(k => { const e = this.data.get(k).expiresAt; return e === null || now < e; })
            .map(k => KV.line(k, this.data.get(k)));
    }
    compact(now = 0) { this.log = this.liveLines(now); }
}

const show = v => (v === null ? '(nil)' : v);
const yes = b => (b ? 'True' : 'False');

const s = new KV();
s.set('name', 'Asha');
s.set('city', 'Pune');
s.set('otp', '4821', 30, 0);
s.set('city', 'Mumbai');
const first = s.delete('name'), second = s.delete('name');
console.log('delete name:', yes(first), '| again:', yes(second));
console.log('city:', show(s.get('city')), '| name:', show(s.get('name')));
const at29 = show(s.get('otp', 29)), at30 = show(s.get('otp', 30));
console.log('otp at 29:', at29, '| at 30:', at30);
console.log('log has', s.log.length, 'lines');

const restored = new KV();
restored.load([...s.log, 'SET\tcity\t-'], 40);                   // last line half written by a crash
console.log('after restart: city =', show(restored.get('city', 40)), '| otp =', show(restored.get('otp', 40)));

s.compact(40);
console.log('after compaction:', s.log.length, 'line:', s.log[0].replaceAll('\t', ' '));
try { s.set('bad\tkey', 'x'); } catch (e) { console.log('error:', e.message); }
```

## Stretch goals

- **Active expiry.** Ten times a second, look at 20 random keys that have an expiry and delete the expired ones, the way Redis does.
- **Length-prefixed records.** Write each record as its length followed by its bytes, so values can contain anything, and add a checksum so a corrupted line is detected, not just a short one.
- **Compaction in the background.** Keep serving while compacting: write new changes to both the old log and a small buffer, then append the buffer to the new log just before the rename.
- **A snapshot plus a log.** Save the whole dictionary every few minutes and keep only the log written since, so startup is fast.
- **Replication.** Send each log line to a second server that applies it. You have just built a read replica.

## Interview questions

**Q:** Why write changes to an append-only log instead of saving the whole dataset each time?

Appending one line costs the same no matter how much data there is, and sequential writes are the fastest thing a disk does. Saving everything costs time in proportion to the data. The log also gives a clear order of changes, which makes recovery and replication simple: replay it, or send it to another machine.

**Q:** What does fsync do, and why not call it on every write?

`fsync` asks the operating system to push buffered data onto the physical disk before returning. Without it, a power cut can lose writes that the program thought were done. Calling it on every write is safest but limits you to as many writes as the disk can flush, so systems often fsync once a second and accept losing up to a second of data in a crash.

**Q:** Why store the expiry time instead of the time to live?

A time to live is relative to the moment it was written, so it is wrong as soon as time passes or the log is replayed later. An absolute expiry moment stays correct forever, in memory, in the log and on a replica.

**Q:** How do you compact the log safely?

I write the live keys to a new temporary file, flush and fsync it, then rename it over the old log. A rename within one folder is atomic, so after a crash there is either the complete old log or the complete new one. I never edit the old file in place.

**Q:** The process crashes in the middle of writing a line. What happens on restart?

The last line may be cut short. Replay must not trust it: I skip lines that do not parse, and in a stronger version each record carries a length and a checksum so corruption is detected reliably. Everything before that line is intact because the file is only ever appended to.

**Q:** Lazy or active expiry?

Lazy expiry checks a key when it is read, which costs almost nothing but leaves unread expired keys taking memory. Active expiry samples keys in the background and removes expired ones. Redis uses both, and so would I for a cache with many short-lived keys.

**Q:** How does your server handle two clients writing at once?

Each command runs under a lock, so commands never interleave and the log order matches the order changes were applied. A single-threaded event loop, which is what Redis uses, gets the same guarantee without locks.

## Further reading

- [Redis persistence](https://redis.io/docs/latest/operate/oss_and_stack/management/persistence/): how snapshots and the append-only file work, and the fsync choices.
- [Redis EXPIRE](https://redis.io/docs/latest/commands/expire/): how Redis expires keys, lazily and actively.
- [Python os.fsync](https://docs.python.org/3/library/os.html#os.fsync): forcing a file onto the disk.
- [Python socketserver](https://docs.python.org/3/library/socketserver.html): the TCP server used in checkpoint 5.
