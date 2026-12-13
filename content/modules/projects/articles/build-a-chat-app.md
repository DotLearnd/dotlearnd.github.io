---
title: Build a real-time chat app
summary: Build a group chat with rooms, message history, unread counts and an online list, then make it feel live with long polling and a one-page web client. You learn how servers push updates, why message IDs beat timestamps, and when to reach for WebSockets.
level: intermediate
minutes: 30
---
Chat looks simple from the outside: type a message, everyone sees it. Underneath it raises the questions every real-time product has to answer. How does the server tell a browser that something new happened? How does a client that was offline catch up without missing or repeating messages? How do you know who is online? In this project you build a working group chat and answer each of those questions in code.

You need only Python's standard library for the server and plain HTML and JavaScript for the page. The core logic, in four languages, is in the reference solution.

## What you will build

- Rooms such as `general` and `random`, each with its own message history.
- `post` a message and fetch everything `since` a message ID, so clients catch up exactly.
- **Unread counts** per user and an **online** list based on recent activity.
- A server that holds a request open until a new message arrives (**long polling**), and a one-page web client that uses it.

```seq
title: Long polling, one round
actors: Asha, Server, Ravi
Ravi -> Server: GET messages after 2
note: Nothing new yet, so the server holds Ravi's request open.
Asha -> Server: POST "lunch at 1?"
Server --> Asha: 201, message 3
Server --> Ravi: message 3
note: Ravi's page shows the message and asks again, now after 3.
Ravi -> Server: GET messages after 3
```

## Starter code

```python
# chat.py: fill in each TODO, then run the checks at the bottom
class Chat:
    def __init__(self, max_history=1000):
        self.max_history = max_history
        self.rooms = {}          # room -> list of messages, oldest first
        self.next_id = {}        # room -> next message ID

    def post(self, room, user, text, now=0):
        """Store a message and return its ID. TODO (checkpoint 1)."""
        raise NotImplementedError

    def since(self, room, after_id, limit=50):
        """Messages with an ID greater than after_id, oldest first. TODO (checkpoint 2)."""
        raise NotImplementedError

    def mark_read(self, room, user, message_id):
        raise NotImplementedError   # TODO (checkpoint 3)

    def unread(self, room, user):
        raise NotImplementedError   # TODO (checkpoint 3)

    def seen(self, room, user, now):
        raise NotImplementedError   # TODO (checkpoint 3)

    def online(self, room, now):
        raise NotImplementedError   # TODO (checkpoint 3)

if __name__ == "__main__":
    c = Chat()
    a = c.post("general", "asha", "hi all")
    b = c.post("general", "ravi", "hey")
    assert b > a and [m["id"] for m in c.since("general", a)] == [b]
    assert c.unread("general", "ravi") == 1        # asha's message; his own does not count
    print("all checks passed")
```

## Checkpoint 1: posting messages

**Goal:** `post` validates input, gives each message an ID and stores it.

Give each room a counter that starts at 1 and goes up by one per message. Store each message as a small record: `id`, `user`, `text` and the time `at`.

Validate before storing, and say exactly what is wrong:

- A user name is 2 to 20 letters, digits or underscores.
- Trim spaces from the text. Empty text is refused, and so is text over 500 characters.

Keep at most `max_history` messages per room and drop the oldest beyond that. A chat that keeps everything in memory runs out of memory; a real one moves old messages to a database and loads them on demand when someone scrolls up.

**Checks:** IDs go 1, 2, 3 in a room and start again at 1 in another room. A message of only spaces gives `empty message`, a user called `a b` gives `invalid user name`, and 501 characters give `message too long`.

## Checkpoint 2: catching up with IDs, not times

**Goal:** `since(room, after_id)` returns exactly the messages a client has not seen.

A client remembers the ID of the last message it has, and asks for everything after it. Why IDs and not timestamps? Two messages can arrive in the same millisecond, and the server's clock can be adjusted. "Everything after 10:31:05.120" can then skip a message or show one twice. An ID that only ever increases cannot.

Because IDs grow in order and the list is sorted, you can find the starting point with a binary search instead of scanning every message. With 1,000 messages a scan is fine; with a million it matters.

Cap the reply with `limit` so a client that has been away for a week does not ask for a hundred thousand messages in one go. It simply asks again from the last ID it got.

**Checks:** after three messages, `since("general", 1)` returns messages 2 and 3, and `since("general", 3)` returns nothing. With `max_history=4`, after six messages `since("general", 0)` starts at message 3.

## Checkpoint 3: unread counts and who is online

**Goal:** each user sees how many messages they have not read, and who is around.

For unread counts, store the last message ID each user has read in each room. The unread count is the number of messages after that ID, **not counting their own**. `mark_read` moves the pointer forward; never let it move backwards, or a slow, old request could make read messages look unread again.

For presence, record the last time each user did something in a room (`seen`). A user is online if they were seen in the last 30 seconds. The page calls the server at least that often, so an open tab keeps its user online, and a closed tab drops off after half a minute. This is called a **heartbeat**.

**Checks:** after Asha posts two messages and Ravi one, Ravi has 2 unread; after `mark_read` up to the last message he has 0. If Asha was last seen at second 0 and Ravi at second 15, both are online at second 20 and only Ravi at second 40.

## Checkpoint 4: make it live

**Goal:** new messages appear without pressing refresh.

There are three common ways for a server to push updates to a browser:

| Method | How it works | Good for |
| --- | --- | --- |
| Short polling | the page asks every few seconds | simple dashboards, but slow and wasteful |
| Long polling | the page asks, and the server holds the request until there is news or a timeout | works everywhere with plain HTTP |
| WebSocket | one connection stays open and both sides send whenever they want | busy chats, games, typing indicators |
| Server-sent events | one open response that the server keeps writing to | one-way feeds such as notifications |

Long polling needs nothing beyond the standard library, so you build that. The waiting request sleeps on a **condition variable**; posting a message wakes every sleeper, and each one checks whether there is something new for its room. A timeout of 25 seconds keeps requests below the limits of most proxies, and the client simply asks again.

```python
# server.py: run it, then open http://localhost:8000 in two browser windows
import json
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse
from chat import Chat

chat = Chat()
changed = threading.Condition()            # its lock also guards chat

class Handler(BaseHTTPRequestHandler):
    def send_json(self, status, body):
        data = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def room_path(self, path):
        parts = path.strip("/").split("/")     # rooms/<room>/messages
        if len(parts) == 3 and parts[0] == "rooms" and parts[2] == "messages":
            return parts[1]
        return None

    def do_GET(self):
        url = urlparse(self.path)
        if url.path == "/":
            with open("index.html", "rb") as f:
                page = f.read()
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.end_headers()
            return self.wfile.write(page)
        room = self.room_path(url.path)
        if room is None:
            return self.send_json(404, {"error": "not found"})
        query = parse_qs(url.query)
        after = int(query.get("after", ["0"])[0])
        user = query.get("user", [""])[0]
        deadline = time.monotonic() + 25
        with changed:
            if user:
                chat.seen(room, user, time.time())          # heartbeat
            messages = chat.since(room, after)
            while not messages and deadline - time.monotonic() > 0:
                changed.wait(deadline - time.monotonic())   # sleep until a post wakes us
                messages = chat.since(room, after)
            online = chat.online(room, time.time())
        self.send_json(200, {"messages": messages, "online": online})

    def do_POST(self):
        room = self.room_path(urlparse(self.path).path)
        if room is None:
            return self.send_json(404, {"error": "not found"})
        try:
            body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))))
            with changed:
                message_id = chat.post(room, body["user"], body["text"], time.time())
                chat.seen(room, body["user"], time.time())
                changed.notify_all()                        # wake every waiting request
        except (ValueError, KeyError, TypeError) as e:
            return self.send_json(400, {"error": str(e)})
        self.send_json(201, {"id": message_id})

if __name__ == "__main__":
    ThreadingHTTPServer(("localhost", 8000), Handler).serve_forever()
```

`ThreadingHTTPServer` gives each request its own thread, which a long-polling server needs: otherwise one waiting request would block everyone else. Every use of `chat` happens while holding the condition's lock, so two threads never change it at once.

Now the page. Save it as `index.html` next to `server.py`:

```html
<!doctype html>
<meta charset="utf-8">
<title>Chat</title>
<style>
  body { font: 16px system-ui, sans-serif; max-width: 640px; margin: 2rem auto; }
  #log { border: 1px solid #ccc; height: 320px; overflow-y: auto; padding: 8px; }
  #online { color: #555; font-size: 14px; }
</style>
<p id="online"></p>
<div id="log"></div>
<form id="form"><input id="text" autocomplete="off" size="50"> <button>Send</button></form>
<script>
  const user = prompt('Your name (letters, digits, underscores)') || 'guest';
  const room = 'general';
  let lastId = 0;
  const log = document.getElementById('log');

  function show(m) {
    const line = document.createElement('div');
    line.textContent = `${m.user}: ${m.text}`;        // textContent, never innerHTML, so nobody can inject HTML
    log.appendChild(line);
    log.scrollTop = log.scrollHeight;
  }

  async function poll() {
    while (true) {
      try {
        const res = await fetch(`/rooms/${room}/messages?after=${lastId}&user=${encodeURIComponent(user)}`);
        const data = await res.json();
        data.messages.forEach(m => { show(m); lastId = m.id; });
        document.getElementById('online').textContent = 'Online: ' + data.online.join(', ');
      } catch (e) {
        await new Promise(r => setTimeout(r, 2000));  // server down: wait, then try again
      }
    }
  }

  document.getElementById('form').onsubmit = async e => {
    e.preventDefault();
    const input = document.getElementById('text');
    const res = await fetch(`/rooms/${room}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user, text: input.value }),
    });
    if (res.ok) input.value = ''; else alert((await res.json()).error);
  };

  poll();
</script>
```

Open the page in two windows with two names and chat with yourself. Note the `textContent` line: if you used `innerHTML`, anyone could post `<img src=x onerror=...>` and run code in everyone's browser. That is cross-site scripting, and chat apps are a classic place for it.

> **Common mistake:** updating `lastId` from your own `POST` response. If two messages arrive at once you can skip the one in between. Let the poll be the only thing that moves `lastId`.

## Reference solution

The logic from checkpoints 1 to 3, with a demo that runs the checks. All four versions print the same lines.

```python
import re
from bisect import bisect_right

USER = re.compile(r"^[A-Za-z0-9_]{2,20}$")

class Chat:
    def __init__(self, max_history=1000):
        self.max_history = max_history
        self.rooms = {}                         # room -> list of messages, oldest first
        self.next_id = {}                       # room -> next message ID
        self.last_read = {}                     # (room, user) -> last read message ID
        self.last_seen = {}                     # room -> {user: time}

    def post(self, room, user, text, now=0):
        text = text.strip()
        if not USER.match(user):
            raise ValueError("invalid user name")
        if not text:
            raise ValueError("empty message")
        if len(text) > 500:
            raise ValueError("message too long")
        message_id = self.next_id.get(room, 1)
        self.next_id[room] = message_id + 1
        messages = self.rooms.setdefault(room, [])
        messages.append({"id": message_id, "user": user, "text": text, "at": now})
        if len(messages) > self.max_history:
            del messages[0]                     # drop the oldest
        return message_id

    def since(self, room, after_id, limit=50):
        messages = self.rooms.get(room, [])
        ids = [m["id"] for m in messages]
        start = bisect_right(ids, after_id)     # IDs are sorted, so binary search
        return messages[start:start + limit]

    def mark_read(self, room, user, message_id):
        key = (room, user)
        self.last_read[key] = max(self.last_read.get(key, 0), message_id)   # never move backwards

    def unread(self, room, user):
        after = self.last_read.get((room, user), 0)
        return sum(1 for m in self.since(room, after, limit=10**9) if m["user"] != user)

    def seen(self, room, user, now):
        self.last_seen.setdefault(room, {})[user] = now

    def online(self, room, now, window=30):
        return sorted(u for u, t in self.last_seen.get(room, {}).items() if now - t <= window)

def attempt(action):
    try:
        return action()
    except ValueError as e:
        return "error: " + str(e)

c = Chat(max_history=4)
c.seen("general", "asha", 0)
c.seen("general", "ravi", 15)
print("ids:", c.post("general", "asha", "hi all"), c.post("general", "ravi", "hey asha"),
      c.post("general", "asha", "lunch at 1?"), "| other room:", c.post("random", "ravi", "first!"))
print("since 1:", " / ".join(f"{m['id']} {m['user']}: {m['text']}" for m in c.since("general", 1)))
print("since 3:", len(c.since("general", 3)), "messages")
print(attempt(lambda: c.post("general", "ravi", "   ")))
print(attempt(lambda: c.post("general", "a b", "hello")))
print(attempt(lambda: c.post("general", "ravi", "x" * 501)))
print("ravi unread:", c.unread("general", "ravi"))
c.mark_read("general", "ravi", 3)
c.mark_read("general", "ravi", 1)                # an old, slow request: ignored
print("ravi unread after reading:", c.unread("general", "ravi"))
print("online at 20:", ", ".join(c.online("general", 20)), "| at 40:", ", ".join(c.online("general", 40)))
c.post("general", "asha", "anyone?")
c.post("general", "asha", "hello?")
print("kept ids:", [m["id"] for m in c.since("general", 0)])
```

```cpp
#include <algorithm>
#include <cstdint>
#include <iostream>
#include <map>
#include <regex>
#include <stdexcept>
#include <string>
#include <vector>
using namespace std;

struct Message { int id; string user, text; double at; };

class Chat {
    size_t maxHistory;
    map<string, vector<Message>> rooms;                 // room -> messages, oldest first
    map<string, int> nextId;                            // room -> next message ID
    map<pair<string, string>, int> lastRead;            // (room, user) -> last read ID
    map<string, map<string, double>> lastSeen;          // room -> user -> time
    const regex userRule{"^[A-Za-z0-9_]{2,20}$"};
public:
    Chat(size_t maxHistory = 1000) : maxHistory(maxHistory) {}

    int post(const string& room, const string& user, string text, double now = 0) {
        text.erase(0, text.find_first_not_of(" \t\n"));
        text.erase(text.find_last_not_of(" \t\n") + 1);
        if (!regex_match(user, userRule)) throw invalid_argument("invalid user name");
        if (text.empty()) throw invalid_argument("empty message");
        if (text.size() > 500) throw invalid_argument("message too long");
        int id = nextId.count(room) ? nextId[room] : 1;
        nextId[room] = id + 1;
        auto& msgs = rooms[room];
        msgs.push_back({id, user, text, now});
        if (msgs.size() > maxHistory) msgs.erase(msgs.begin());   // drop the oldest
        return id;
    }
    vector<Message> since(const string& room, int afterId, size_t limit = 50) {
        auto& msgs = rooms[room];
        auto start = upper_bound(msgs.begin(), msgs.end(), afterId,
                                 [](int id, const Message& m) { return id < m.id; });   // binary search
        auto end = (size_t)(msgs.end() - start) > limit ? start + limit : msgs.end();
        return vector<Message>(start, end);
    }
    void markRead(const string& room, const string& user, int id) {
        int& r = lastRead[{room, user}];
        r = max(r, id);                                 // never move backwards
    }
    int unread(const string& room, const string& user) {
        int n = 0;
        for (auto& m : since(room, lastRead[{room, user}], SIZE_MAX)) n += m.user != user;
        return n;
    }
    void seen(const string& room, const string& user, double now) { lastSeen[room][user] = now; }
    vector<string> online(const string& room, double now, double window = 30) {
        vector<string> out;
        for (auto& [u, t] : lastSeen[room]) if (now - t <= window) out.push_back(u);
        return out;                                     // map keeps names sorted
    }
};

template <class F> string attempt(F action) {
    try { action(); return "ok"; } catch (const invalid_argument& e) { return string("error: ") + e.what(); }
}

string join(const vector<string>& v, const string& sep) {
    string out;
    for (size_t i = 0; i < v.size(); ++i) out += (i ? sep : "") + v[i];
    return out;
}

int main() {
    Chat c(4);
    c.seen("general", "asha", 0);
    c.seen("general", "ravi", 15);
    int a = c.post("general", "asha", "hi all");
    int b = c.post("general", "ravi", "hey asha");
    int d = c.post("general", "asha", "lunch at 1?");
    int r = c.post("random", "ravi", "first!");
    cout << "ids: " << a << " " << b << " " << d << " | other room: " << r << "\n";
    vector<string> parts;
    for (auto& m : c.since("general", 1)) parts.push_back(to_string(m.id) + " " + m.user + ": " + m.text);
    cout << "since 1: " << join(parts, " / ") << "\n";
    cout << "since 3: " << c.since("general", 3).size() << " messages\n";
    cout << attempt([&] { c.post("general", "ravi", "   "); }) << "\n";
    cout << attempt([&] { c.post("general", "a b", "hello"); }) << "\n";
    cout << attempt([&] { c.post("general", "ravi", string(501, 'x')); }) << "\n";
    cout << "ravi unread: " << c.unread("general", "ravi") << "\n";
    c.markRead("general", "ravi", 3);
    c.markRead("general", "ravi", 1);                   // an old, slow request: ignored
    cout << "ravi unread after reading: " << c.unread("general", "ravi") << "\n";
    cout << "online at 20: " << join(c.online("general", 20), ", ") << " | at 40: " << join(c.online("general", 40), ", ") << "\n";
    c.post("general", "asha", "anyone?");
    c.post("general", "asha", "hello?");
    vector<string> ids;
    for (auto& m : c.since("general", 0)) ids.push_back(to_string(m.id));
    cout << "kept ids: [" << join(ids, ", ") << "]\n";
}
```

```java
import java.util.*;
import java.util.regex.Pattern;

public class Main {
    record Message(int id, String user, String text, double at) {}

    static class Chat {
        static final Pattern USER = Pattern.compile("^[A-Za-z0-9_]{2,20}$");
        final int maxHistory;
        final Map<String, List<Message>> rooms = new HashMap<>();          // room -> messages, oldest first
        final Map<String, Integer> nextId = new HashMap<>();               // room -> next message ID
        final Map<String, Integer> lastRead = new HashMap<>();             // room + user -> last read ID
        final Map<String, TreeMap<String, Double>> lastSeen = new HashMap<>();
        Chat(int maxHistory) { this.maxHistory = maxHistory; }

        int post(String room, String user, String text, double now) {
            text = text.strip();
            if (!USER.matcher(user).matches()) throw new IllegalArgumentException("invalid user name");
            if (text.isEmpty()) throw new IllegalArgumentException("empty message");
            if (text.length() > 500) throw new IllegalArgumentException("message too long");
            int id = nextId.getOrDefault(room, 1);
            nextId.put(room, id + 1);
            List<Message> msgs = rooms.computeIfAbsent(room, k -> new ArrayList<>());
            msgs.add(new Message(id, user, text, now));
            if (msgs.size() > maxHistory) msgs.remove(0);                  // drop the oldest
            return id;
        }

        List<Message> since(String room, int afterId, int limit) {
            List<Message> msgs = rooms.getOrDefault(room, List.of());
            int lo = 0, hi = msgs.size();
            while (lo < hi) {                                              // binary search: first ID > afterId
                int mid = (lo + hi) >>> 1;
                if (msgs.get(mid).id() <= afterId) lo = mid + 1; else hi = mid;
            }
            return msgs.subList(lo, Math.min(msgs.size(), (int) Math.min((long) lo + limit, Integer.MAX_VALUE)));
        }
        List<Message> since(String room, int afterId) { return since(room, afterId, 50); }

        void markRead(String room, String user, int id) {
            lastRead.merge(room + "/" + user, id, Math::max);              // never move backwards
        }
        int unread(String room, String user) {
            int n = 0;
            for (Message m : since(room, lastRead.getOrDefault(room + "/" + user, 0), Integer.MAX_VALUE))
                if (!m.user().equals(user)) n++;
            return n;
        }
        void seen(String room, String user, double now) { lastSeen.computeIfAbsent(room, k -> new TreeMap<>()).put(user, now); }
        List<String> online(String room, double now) {
            List<String> out = new ArrayList<>();
            lastSeen.getOrDefault(room, new TreeMap<>()).forEach((u, t) -> { if (now - t <= 30) out.add(u); });
            return out;
        }
    }

    interface Action { void run(); }
    static String attempt(Action a) {
        try { a.run(); return "ok"; } catch (IllegalArgumentException e) { return "error: " + e.getMessage(); }
    }

    public static void main(String[] args) {
        Chat c = new Chat(4);
        c.seen("general", "asha", 0);
        c.seen("general", "ravi", 15);
        int a = c.post("general", "asha", "hi all", 0);
        int b = c.post("general", "ravi", "hey asha", 0);
        int d = c.post("general", "asha", "lunch at 1?", 0);
        int r = c.post("random", "ravi", "first!", 0);
        System.out.println("ids: " + a + " " + b + " " + d + " | other room: " + r);
        List<String> parts = new ArrayList<>();
        for (Message m : c.since("general", 1)) parts.add(m.id() + " " + m.user() + ": " + m.text());
        System.out.println("since 1: " + String.join(" / ", parts));
        System.out.println("since 3: " + c.since("general", 3).size() + " messages");
        System.out.println(attempt(() -> c.post("general", "ravi", "   ", 0)));
        System.out.println(attempt(() -> c.post("general", "a b", "hello", 0)));
        System.out.println(attempt(() -> c.post("general", "ravi", "x".repeat(501), 0)));
        System.out.println("ravi unread: " + c.unread("general", "ravi"));
        c.markRead("general", "ravi", 3);
        c.markRead("general", "ravi", 1);                                  // an old, slow request: ignored
        System.out.println("ravi unread after reading: " + c.unread("general", "ravi"));
        System.out.println("online at 20: " + String.join(", ", c.online("general", 20)) + " | at 40: " + String.join(", ", c.online("general", 40)));
        c.post("general", "asha", "anyone?", 0);
        c.post("general", "asha", "hello?", 0);
        List<Integer> ids = new ArrayList<>();
        for (Message m : c.since("general", 0)) ids.add(m.id());
        System.out.println("kept ids: " + ids);
    }
}
```

```javascript
const USER = /^[A-Za-z0-9_]{2,20}$/;

class Chat {
    constructor(maxHistory = 1000) {
        this.maxHistory = maxHistory;
        this.rooms = new Map();        // room -> messages, oldest first
        this.nextId = new Map();       // room -> next message ID
        this.lastRead = new Map();     // "room/user" -> last read ID
        this.lastSeen = new Map();     // room -> Map(user -> time)
    }
    post(room, user, text, now = 0) {
        text = text.trim();
        if (!USER.test(user)) throw new Error('invalid user name');
        if (!text) throw new Error('empty message');
        if (text.length > 500) throw new Error('message too long');
        const id = this.nextId.get(room) ?? 1;
        this.nextId.set(room, id + 1);
        if (!this.rooms.has(room)) this.rooms.set(room, []);
        const msgs = this.rooms.get(room);
        msgs.push({ id, user, text, at: now });
        if (msgs.length > this.maxHistory) msgs.shift();          // drop the oldest
        return id;
    }
    since(room, afterId, limit = 50) {
        const msgs = this.rooms.get(room) ?? [];
        let lo = 0, hi = msgs.length;
        while (lo < hi) {                                         // binary search: first ID > afterId
            const mid = (lo + hi) >> 1;
            if (msgs[mid].id <= afterId) lo = mid + 1; else hi = mid;
        }
        return msgs.slice(lo, lo + limit);
    }
    markRead(room, user, id) {
        const key = `${room}/${user}`;
        this.lastRead.set(key, Math.max(this.lastRead.get(key) ?? 0, id));   // never move backwards
    }
    unread(room, user) {
        return this.since(room, this.lastRead.get(`${room}/${user}`) ?? 0, Infinity).filter(m => m.user !== user).length;
    }
    seen(room, user, now) {
        if (!this.lastSeen.has(room)) this.lastSeen.set(room, new Map());
        this.lastSeen.get(room).set(user, now);
    }
    online(room, now, window = 30) {
        return [...(this.lastSeen.get(room) ?? new Map())].filter(([, t]) => now - t <= window).map(([u]) => u).sort();
    }
}

function attempt(action) {
    try { action(); return 'ok'; } catch (e) { return 'error: ' + e.message; }
}

const c = new Chat(4);
c.seen('general', 'asha', 0);
c.seen('general', 'ravi', 15);
const ids = [c.post('general', 'asha', 'hi all'), c.post('general', 'ravi', 'hey asha'), c.post('general', 'asha', 'lunch at 1?')];
console.log('ids:', ids.join(' '), '| other room:', c.post('random', 'ravi', 'first!'));
console.log('since 1:', c.since('general', 1).map(m => `${m.id} ${m.user}: ${m.text}`).join(' / '));
console.log('since 3:', c.since('general', 3).length, 'messages');
console.log(attempt(() => c.post('general', 'ravi', '   ')));
console.log(attempt(() => c.post('general', 'a b', 'hello')));
console.log(attempt(() => c.post('general', 'ravi', 'x'.repeat(501))));
console.log('ravi unread:', c.unread('general', 'ravi'));
c.markRead('general', 'ravi', 3);
c.markRead('general', 'ravi', 1);                               // an old, slow request: ignored
console.log('ravi unread after reading:', c.unread('general', 'ravi'));
console.log('online at 20:', c.online('general', 20).join(', '), '| at 40:', c.online('general', 40).join(', '));
c.post('general', 'asha', 'anyone?');
c.post('general', 'asha', 'hello?');
console.log('kept ids:', '[' + c.since('general', 0).map(m => m.id).join(', ') + ']');
```

## Stretch goals

- **WebSockets.** Rewrite the live part with a WebSocket library (for example `websockets` in Python or `ws` in Node.js) and compare the code and the number of requests.
- **Typing indicator.** Show "Ravi is typing…" for three seconds after a key press. This is where WebSockets clearly beat polling.
- **Store messages in SQLite** and load older ones when the user scrolls up, using `since` with a `before` ID.
- **Several server processes.** With two servers, a message posted on one must wake waiters on the other. Publish each new message through Redis pub/sub, which is how real chat systems fan messages out.
- **Delivery ticks.** Show one tick when the server has a message and two when the other person has read it, using `mark_read`.

## Interview questions

**Q:** How does your chat show new messages without the user refreshing?

With long polling. The page asks for messages after the last ID it has, and if there are none the server holds the request open, up to 25 seconds, sleeping on a condition variable. A new post wakes all waiting requests, each returns its new messages, and the page immediately asks again. For heavier use I would switch to WebSockets.

**Q:** Why do clients ask for messages after an ID instead of after a time?

IDs only increase, so "after 41" is exact. Two messages can share a timestamp and clocks can be adjusted, so time-based queries can skip or repeat messages. IDs also make catching up after being offline trivial: ask from the last ID, page by page.

**Q:** When would you choose WebSockets over long polling or server-sent events?

WebSockets give one open, two-way connection, which suits busy chats, games and typing indicators where both sides send often. Server-sent events are simpler for one-way streams such as notifications. Long polling works through every proxy with plain HTTP and is a fine start or fallback.

**Q:** How do you decide whether a user is online?

The client sends a heartbeat, here every poll, and the server records the last time it saw each user. Anyone seen in the last 30 seconds is online. It is approximate by design: a closed tab drops off after the window, which is accurate enough for a presence dot.

**Q:** How would you scale this to many servers?

Clients connect to different servers, so a message posted on one must reach waiters on others. I would publish each message to a pub/sub channel per room, such as Redis pub/sub or Kafka, that every server subscribes to. Messages are stored in a database partitioned by room, and the per-room ID comes from that database or a sequence per room.

**Q:** What security problem do chat apps commonly have?

Cross-site scripting: if the page inserts messages with `innerHTML`, a message containing HTML can run script in every reader's browser. I insert text with `textContent`, validate lengths and names on the server, and would add rate limiting so one user cannot flood a room.

## Further reading

- [WebSockets API on MDN](https://developer.mozilla.org/en-US/docs/Web/API/WebSockets_API): the browser side of two-way connections.
- [Using server-sent events on MDN](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events): the simpler one-way alternative.
- [Python threading.Condition](https://docs.python.org/3/library/threading.html#condition-objects): the wait and notify used by the long-polling server.
- [Cross-site scripting on OWASP](https://owasp.org/www-community/attacks/xss/): what XSS is and how to prevent it.
