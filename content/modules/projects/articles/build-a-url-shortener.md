---
title: Build a URL shortener
summary: Build a working link shortener in four checkpoints: short codes with base62, a store with custom aliases, expiry and click counts, a small HTTP server that redirects, and a database table so links survive a restart.
level: beginner
minutes: 25
---
In this project you build a link shortener like the ones that turn a long address into `sho.rt/3fZ`. It is small enough to finish in an evening and big enough to touch most of what backend interviews ask about: generating IDs, validating input, choosing data structures, HTTP status codes and storage. By the end you will have a server you can run on your laptop, and a clear story to tell when an interviewer says "walk me through something you built".

You work in **checkpoints**. Each one has a goal, a few hints, and checks you can run. Try each checkpoint yourself first; the full reference solution is near the end, in Python, C++, Java and JavaScript.

## What you will build

- `POST /shorten` with a long URL returns a short code. The same long URL always gets the same code.
- An optional **custom alias**, such as `/docs`, if nobody has taken it.
- An optional **expiry**: a link that stops working after some seconds.
- `GET /<code>` **redirects** to the long URL and counts the click.
- Links stored in a database so they survive a restart.

```flow
title: Life of a short link
Browser -> Server: POST /shorten with the long URL
Server -> Store: save code and URL
Store -> Server: code 1
Server -> Browser: 201 with the short URL
Browser -> Server: GET /1
Server -> Store: look up 1 and add a click
Server -> Browser: 302 redirect to the long URL
```

## Starter code

Create a folder with two files: `shortener.py` for the logic and `server.py` for the web layer. Keeping logic separate from HTTP means you can test the logic without starting a server, which is a habit interviewers like to see. The starter below uses Python; if you prefer another language, keep the same method names.

```python
# shortener.py: fill in each TODO, then run the checks at the bottom
ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"

def encode(n):
    """Turn a whole number into a base62 string. TODO (checkpoint 1)."""
    raise NotImplementedError

class Shortener:
    def __init__(self):
        self.links = {}        # code -> link details
        self.next_id = 1

    def shorten(self, url, alias=None, ttl=None, now=0):
        """Return a short code for url. TODO (checkpoint 2)."""
        raise NotImplementedError

    def resolve(self, code, now=0):
        """Return the long URL, or None if unknown or expired. TODO (checkpoint 2)."""
        raise NotImplementedError

    def clicks(self, code):
        """How many times code was resolved. TODO (checkpoint 2)."""
        raise NotImplementedError

if __name__ == "__main__":
    assert encode(0) == "0" and encode(61) == "Z" and encode(62) == "10"
    s = Shortener()
    a = s.shorten("https://example.com/a")
    assert s.shorten("https://example.com/a") == a
    assert s.resolve(a) == "https://example.com/a" and s.clicks(a) == 1
    print("all checks passed")
```

The `now` argument looks odd at first. Passing the current time in, instead of calling the clock inside the class, makes expiry easy to test: the checks can say "pretend it is second 60" without waiting a minute.

## Checkpoint 1: short codes with base62

**Goal:** `encode(n)` turns 1, 2, 3 … into short strings.

Base62 uses the digits, the lower-case letters and the upper-case letters: 62 characters that are safe in a URL. Writing a number in base 62 works exactly like writing it in base 10: repeatedly divide by 62 and keep the remainders, which are the digits from right to left.

Why a counter and not a random string or a hash? A counter never collides, so you never have to check and retry. With 6 characters you get 62⁶, about 56 billion codes. The downside is that codes are predictable, which you fix in the stretch goals.

**Checks:** `encode(0)` is `"0"`, `encode(61)` is `"Z"`, `encode(62)` is `"10"`, and `encode(3844)` is `"100"`, because 3844 is 62 squared.

> **Tip:** Handle zero on its own. The divide loop never runs for 0, so without a special case you return an empty string.

## Checkpoint 2: the store

**Goal:** `shorten`, `resolve` and `clicks` work, including aliases and expiry.

Rules to implement, one at a time:

1. Reject anything that does not start with `http://` or `https://`. Raise an error with a clear message such as `invalid url`.
2. With no alias and no expiry, return the **existing** code if this URL was shortened before. Keep a second dictionary from URL to code so this check is O(1).
3. A custom alias must be 3 to 30 letters, digits or dashes, and must not be taken.
4. A generated code must also not clash with an alias. If someone picked the alias `5` earlier, skip it.
5. With `ttl` seconds, store `expires_at = now + ttl`. `resolve` returns nothing once `now >= expires_at`.
6. Each successful `resolve` adds one to that link's click count.

Two design questions to think about before coding. Should a temporary link reuse an existing permanent code? No: they have different lifetimes, so give each its own code. Should an expired link's code be reused? Not straight away, because old copies of it may still be in emails and chats; it would quietly send people to the wrong page.

**Checks:** shortening the same URL twice gives the same code; the alias `docs` works once and the second time gives `alias taken`; `ftp://example.com` gives `invalid url`; a link with `ttl=60` made at second 0 resolves at second 59 and not at second 60.

## Checkpoint 3: put it on the web

**Goal:** a server with `POST /shorten` and `GET /<code>`.

You need only Python's standard library. The handler reads JSON, calls your `Shortener`, and turns its answers into HTTP:

- `201 Created` with the code when shortening works, `400 Bad Request` with the error message when it does not.
- `302 Found` with a `Location` header for a known code, `404 Not Found` otherwise.

```python
# server.py
import json
import time
from http.server import BaseHTTPRequestHandler, HTTPServer
from shortener import Shortener

store = Shortener()

class Handler(BaseHTTPRequestHandler):
    def send_json(self, status, body):
        data = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_POST(self):
        if self.path != "/shorten":
            return self.send_json(404, {"error": "not found"})
        try:
            body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))))
            code = store.shorten(body["url"], alias=body.get("alias"), ttl=body.get("ttl"), now=time.time())
        except (ValueError, KeyError, TypeError) as e:
            return self.send_json(400, {"error": str(e)})
        host = self.headers.get("Host", "localhost:8000")
        self.send_json(201, {"code": code, "short_url": f"http://{host}/{code}"})

    def do_GET(self):
        url = store.resolve(self.path.lstrip("/"), now=time.time())
        if url is None:
            return self.send_json(404, {"error": "not found"})
        self.send_response(302)
        self.send_header("Location", url)
        self.end_headers()

if __name__ == "__main__":
    HTTPServer(("localhost", 8000), Handler).serve_forever()
```

Run `python3 server.py`, then try it from a second terminal:

```bash
curl -s -X POST localhost:8000/shorten -d '{"url": "https://example.com/a"}'
# {"code": "1", "short_url": "http://localhost:8000/1"}
curl -si localhost:8000/1 | head -3
# HTTP/1.0 302 Found ... Location: https://example.com/a
```

If you prefer JavaScript, the same server in Node.js needs no packages either:

```javascript
// server.js: save the reference JavaScript solution as shortener.js without its demo lines, then run node server.js
const http = require('http');
const { Shortener } = require('./shortener');
const store = new Shortener();

http.createServer((req, res) => {
    const send = (status, body) => {
        res.writeHead(status, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(body));
    };
    if (req.method === 'POST' && req.url === '/shorten') {
        let raw = '';
        req.on('data', chunk => (raw += chunk));
        req.on('end', () => {
            try {
                const body = JSON.parse(raw);
                const code = store.shorten(body.url, body.alias ?? null, body.ttl ?? null, Date.now() / 1000);
                send(201, { code, short_url: `http://${req.headers.host}/${code}` });
            } catch (e) {
                send(400, { error: e.message });
            }
        });
    } else if (req.method === 'GET') {
        const url = store.resolve(req.url.slice(1), Date.now() / 1000);
        if (url === null) return send(404, { error: 'not found' });
        res.writeHead(302, { Location: url });
        res.end();
    } else {
        send(404, { error: 'not found' });
    }
}).listen(8000, () => console.log('listening on http://localhost:8000'));
```

> **Common mistake:** using `301 Moved Permanently`. Browsers cache a 301 forever and stop asking your server, so your click counts freeze. Use 302 unless you truly never want to see the request again.

## Checkpoint 4: survive a restart

**Goal:** links are still there after you stop and start the server.

A dictionary lives in memory and vanishes when the process ends. Move the data into SQLite, which ships with Python (`import sqlite3`), and keep the same `Shortener` methods so `server.py` does not change.

```sql
CREATE TABLE IF NOT EXISTS links (
    code        TEXT PRIMARY KEY,
    url         TEXT NOT NULL,
    expires_at  REAL,                 -- NULL means it never expires
    clicks      INTEGER NOT NULL DEFAULT 0
);
-- Finds the existing code for a URL quickly; only permanent links are reused.
CREATE INDEX IF NOT EXISTS links_by_url ON links (url) WHERE expires_at IS NULL;

-- resolve: count the click in the database itself, so two requests at once cannot lose one
UPDATE links SET clicks = clicks + 1
WHERE code = ? AND (expires_at IS NULL OR expires_at > ?);
```

For the next ID, use SQLite's own `INTEGER PRIMARY KEY` row ID in a second table, or `SELECT MAX` inside a transaction. Do not keep the counter only in memory, or a restart hands out codes that already exist.

**Check:** shorten a URL, stop the server with Ctrl+C, start it again, and open the short link. It should still redirect, and `clicks` should keep counting from where it was.

## Reference solution

This is the full logic from checkpoints 1 and 2, with a short demo that runs the checks. All four versions print the same lines.

```python
import re

ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"
ALIAS = re.compile(r"^[A-Za-z0-9-]{3,30}$")

def encode(n):
    if n == 0:
        return ALPHABET[0]
    digits = []
    while n:
        n, r = divmod(n, 62)
        digits.append(ALPHABET[r])
    return "".join(reversed(digits))

class Link:
    def __init__(self, url, expires_at):
        self.url, self.expires_at, self.clicks = url, expires_at, 0

class Shortener:
    def __init__(self):
        self.links = {}                       # code -> Link
        self.by_url = {}                      # url -> code, permanent links only
        self.next_id = 1

    def shorten(self, url, alias=None, ttl=None, now=0):
        if not url.startswith(("http://", "https://")):
            raise ValueError("invalid url")
        if alias is not None:
            if not ALIAS.match(alias):
                raise ValueError("invalid alias")
            if alias in self.links:
                raise ValueError("alias taken")
            code = alias
        else:
            if ttl is None and url in self.by_url:
                return self.by_url[url]       # same long URL, same code
            code = encode(self.next_id)
            while code in self.links:         # skip codes an alias already uses
                self.next_id += 1
                code = encode(self.next_id)
            self.next_id += 1
        self.links[code] = Link(url, None if ttl is None else now + ttl)
        if alias is None and ttl is None:
            self.by_url[url] = code
        return code

    def resolve(self, code, now=0):
        link = self.links.get(code)
        if link is None or (link.expires_at is not None and now >= link.expires_at):
            return None
        link.clicks += 1
        return link.url

    def clicks(self, code):
        link = self.links.get(code)
        return link.clicks if link else 0

def attempt(action):
    try:
        return action()
    except ValueError as e:
        return "error: " + str(e)

s = Shortener()
print(encode(61), encode(62), encode(3844))
a = s.shorten("https://example.com/a")
print("first ->", a)
print("again ->", s.shorten("https://example.com/a"))
print("alias ->", s.shorten("https://docs.example.com", alias="docs"))
print("taken ->", attempt(lambda: s.shorten("https://other.example.com", alias="docs")))
print("bad url ->", attempt(lambda: s.shorten("ftp://example.com")))
t = s.shorten("https://example.com/sale", ttl=60, now=0)
print("temporary ->", t)
s.resolve(a)
s.resolve(a)
print("clicks on", a, "=", s.clicks(a))
print("at 59:", s.resolve(t, now=59) or "not found")
print("at 60:", s.resolve(t, now=60) or "not found")
print("unknown:", s.resolve("zzz") or "not found")
```

```cpp
#include <iostream>
#include <optional>
#include <regex>
#include <stdexcept>
#include <string>
#include <unordered_map>
using namespace std;

const string ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";

string encode(long long n) {
    if (n == 0) return string(1, ALPHABET[0]);
    string out;
    while (n) { out.insert(out.begin(), ALPHABET[n % 62]); n /= 62; }
    return out;
}

struct Link { string url; optional<double> expiresAt; int clicks = 0; };

class Shortener {
    unordered_map<string, Link> links;               // code -> Link
    unordered_map<string, string> byUrl;             // url -> code, permanent links only
    long long nextId = 1;
    const regex aliasRule{"^[A-Za-z0-9-]{3,30}$"};
public:
    string shorten(const string& url, optional<string> alias = nullopt,
                   optional<double> ttl = nullopt, double now = 0) {
        if (url.rfind("http://", 0) != 0 && url.rfind("https://", 0) != 0) throw invalid_argument("invalid url");
        string code;
        if (alias) {
            if (!regex_match(*alias, aliasRule)) throw invalid_argument("invalid alias");
            if (links.count(*alias)) throw invalid_argument("alias taken");
            code = *alias;
        } else {
            if (!ttl && byUrl.count(url)) return byUrl[url];   // same long URL, same code
            code = encode(nextId);
            while (links.count(code)) code = encode(++nextId); // skip codes an alias already uses
            ++nextId;
        }
        links[code] = Link{url, ttl ? optional<double>(now + *ttl) : nullopt};
        if (!alias && !ttl) byUrl[url] = code;
        return code;
    }
    optional<string> resolve(const string& code, double now = 0) {
        auto it = links.find(code);
        if (it == links.end() || (it->second.expiresAt && now >= *it->second.expiresAt)) return nullopt;
        it->second.clicks++;
        return it->second.url;
    }
    int clicks(const string& code) {
        auto it = links.find(code);
        return it == links.end() ? 0 : it->second.clicks;
    }
};

template <class F> string attempt(F action) {
    try { return action(); } catch (const invalid_argument& e) { return string("error: ") + e.what(); }
}

int main() {
    Shortener s;
    cout << encode(61) << " " << encode(62) << " " << encode(3844) << "\n";
    string a = s.shorten("https://example.com/a");
    cout << "first -> " << a << "\n";
    cout << "again -> " << s.shorten("https://example.com/a") << "\n";
    cout << "alias -> " << s.shorten("https://docs.example.com", string("docs")) << "\n";
    cout << "taken -> " << attempt([&] { return s.shorten("https://other.example.com", string("docs")); }) << "\n";
    cout << "bad url -> " << attempt([&] { return s.shorten("ftp://example.com"); }) << "\n";
    string t = s.shorten("https://example.com/sale", nullopt, 60.0, 0);
    cout << "temporary -> " << t << "\n";
    s.resolve(a);
    s.resolve(a);
    cout << "clicks on " << a << " = " << s.clicks(a) << "\n";
    cout << "at 59: " << s.resolve(t, 59).value_or("not found") << "\n";
    cout << "at 60: " << s.resolve(t, 60).value_or("not found") << "\n";
    cout << "unknown: " << s.resolve("zzz").value_or("not found") << "\n";
}
```

```java
import java.util.*;
import java.util.function.Supplier;
import java.util.regex.Pattern;

public class Main {
    static final String ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
    static final Pattern ALIAS = Pattern.compile("^[A-Za-z0-9-]{3,30}$");

    static String encode(long n) {
        if (n == 0) return String.valueOf(ALPHABET.charAt(0));
        StringBuilder out = new StringBuilder();
        while (n > 0) { out.append(ALPHABET.charAt((int) (n % 62))); n /= 62; }
        return out.reverse().toString();
    }

    static class Link {
        final String url; final Double expiresAt; int clicks = 0;
        Link(String url, Double expiresAt) { this.url = url; this.expiresAt = expiresAt; }
    }

    static class Shortener {
        private final Map<String, Link> links = new HashMap<>();     // code -> Link
        private final Map<String, String> byUrl = new HashMap<>();   // url -> code, permanent links only
        private long nextId = 1;

        String shorten(String url, String alias, Double ttl, double now) {
            if (!url.startsWith("http://") && !url.startsWith("https://")) throw new IllegalArgumentException("invalid url");
            String code;
            if (alias != null) {
                if (!ALIAS.matcher(alias).matches()) throw new IllegalArgumentException("invalid alias");
                if (links.containsKey(alias)) throw new IllegalArgumentException("alias taken");
                code = alias;
            } else {
                if (ttl == null && byUrl.containsKey(url)) return byUrl.get(url);   // same long URL, same code
                code = encode(nextId);
                while (links.containsKey(code)) code = encode(++nextId);           // skip codes an alias already uses
                nextId++;
            }
            links.put(code, new Link(url, ttl == null ? null : now + ttl));
            if (alias == null && ttl == null) byUrl.put(url, code);
            return code;
        }
        String shorten(String url) { return shorten(url, null, null, 0); }

        Optional<String> resolve(String code, double now) {
            Link link = links.get(code);
            if (link == null || (link.expiresAt != null && now >= link.expiresAt)) return Optional.empty();
            link.clicks++;
            return Optional.of(link.url);
        }
        int clicks(String code) { Link l = links.get(code); return l == null ? 0 : l.clicks; }
    }

    static String attempt(Supplier<String> action) {
        try { return action.get(); } catch (IllegalArgumentException e) { return "error: " + e.getMessage(); }
    }

    public static void main(String[] args) {
        Shortener s = new Shortener();
        System.out.println(encode(61) + " " + encode(62) + " " + encode(3844));
        String a = s.shorten("https://example.com/a");
        System.out.println("first -> " + a);
        System.out.println("again -> " + s.shorten("https://example.com/a"));
        System.out.println("alias -> " + s.shorten("https://docs.example.com", "docs", null, 0));
        System.out.println("taken -> " + attempt(() -> s.shorten("https://other.example.com", "docs", null, 0)));
        System.out.println("bad url -> " + attempt(() -> s.shorten("ftp://example.com")));
        String t = s.shorten("https://example.com/sale", null, 60.0, 0);
        System.out.println("temporary -> " + t);
        s.resolve(a, 0);
        s.resolve(a, 0);
        System.out.println("clicks on " + a + " = " + s.clicks(a));
        System.out.println("at 59: " + s.resolve(t, 59).orElse("not found"));
        System.out.println("at 60: " + s.resolve(t, 60).orElse("not found"));
        System.out.println("unknown: " + s.resolve("zzz", 0).orElse("not found"));
    }
}
```

```javascript
const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
const ALIAS = /^[A-Za-z0-9-]{3,30}$/;

function encode(n) {
    if (n === 0) return ALPHABET[0];
    let out = '';
    while (n > 0) { out = ALPHABET[n % 62] + out; n = Math.floor(n / 62); }
    return out;
}

class Shortener {
    constructor() {
        this.links = new Map();        // code -> { url, expiresAt, clicks }
        this.byUrl = new Map();        // url -> code, permanent links only
        this.nextId = 1;
    }
    shorten(url, alias = null, ttl = null, now = 0) {
        if (!url.startsWith('http://') && !url.startsWith('https://')) throw new Error('invalid url');
        let code;
        if (alias !== null) {
            if (!ALIAS.test(alias)) throw new Error('invalid alias');
            if (this.links.has(alias)) throw new Error('alias taken');
            code = alias;
        } else {
            if (ttl === null && this.byUrl.has(url)) return this.byUrl.get(url);   // same long URL, same code
            code = encode(this.nextId);
            while (this.links.has(code)) code = encode(++this.nextId);            // skip codes an alias already uses
            this.nextId++;
        }
        this.links.set(code, { url, expiresAt: ttl === null ? null : now + ttl, clicks: 0 });
        if (alias === null && ttl === null) this.byUrl.set(url, code);
        return code;
    }
    resolve(code, now = 0) {
        const link = this.links.get(code);
        if (!link || (link.expiresAt !== null && now >= link.expiresAt)) return null;
        link.clicks++;
        return link.url;
    }
    clicks(code) { return this.links.get(code)?.clicks ?? 0; }
}

function attempt(action) {
    try { return action(); } catch (e) { return 'error: ' + e.message; }
}

const s = new Shortener();
console.log(encode(61), encode(62), encode(3844));
const a = s.shorten('https://example.com/a');
console.log('first ->', a);
console.log('again ->', s.shorten('https://example.com/a'));
console.log('alias ->', s.shorten('https://docs.example.com', 'docs'));
console.log('taken ->', attempt(() => s.shorten('https://other.example.com', 'docs')));
console.log('bad url ->', attempt(() => s.shorten('ftp://example.com')));
const t = s.shorten('https://example.com/sale', null, 60, 0);
console.log('temporary ->', t);
s.resolve(a);
s.resolve(a);
console.log('clicks on', a, '=', s.clicks(a));
console.log('at 59:', s.resolve(t, 59) ?? 'not found');
console.log('at 60:', s.resolve(t, 60) ?? 'not found');
console.log('unknown:', s.resolve('zzz') ?? 'not found');
module.exports = { Shortener, encode };
```

## Stretch goals

Pick one or two. Each is a good thing to mention in an interview.

- **Codes people cannot guess.** Sequential codes let anyone walk through every link. Multiply the counter by a large number that shares no factor with 62⁶ (odd and not a multiple of 31), take the result modulo 62⁶, then encode. That shuffles the order but still never collides, because the multiplication is one-to-one.
- **A click log.** Instead of one counter, store each click's time and referrer, then show clicks per day.
- **Rate limiting.** Allow each IP address only 10 new links a minute. The next project in this track builds exactly that.
- **A tiny front end.** One HTML page with a text box and a Copy button.
- **Deploy it.** Run it on a free hosting tier and give it a real domain.

## Interview questions

**Q:** Why did you use a counter with base62 instead of hashing the URL?

A counter never collides, so creating a link is one write with no retries. A hash such as MD5 cut to 7 characters can collide, which means checking and retrying. The trade-off is that counter codes are predictable and need one shared counter, which I would split into ranges per server if I scaled out.

**Q:** Why return 302 instead of 301?

A 301 tells browsers the move is permanent, so they cache it and skip my server next time, which breaks click counting and stops me from changing or expiring the link. A 302 makes every visit come back to me. If analytics did not matter and I wanted less load, 301 would be fine.

**Q:** How do you avoid losing clicks when two requests arrive at once?

I increment inside the database with `UPDATE ... SET clicks = clicks + 1`, which is atomic, instead of reading the count, adding one in my code and writing it back. At high traffic I would push click events to a queue and count them in batches, so the redirect stays fast.

**Q:** What happens to a code after its link expires?

The link stops resolving, but I do not hand the code out again right away, because old copies of it live in emails and messages and would silently point people to someone else's page. A cleanup job can delete expired rows after a long grace period.

**Q:** How would this scale to billions of links and heavy read traffic?

Reads are far more common than writes, so I would put a cache such as Redis in front of the database for popular codes and serve redirects from several stateless servers behind a load balancer. The database can be split by code, since every lookup is by code. The system design module walks through this design in detail.

**Q:** How do you validate a custom alias?

I allow only 3 to 30 letters, digits and dashes, so the alias is safe in a URL and cannot clash with routes like `/shorten`. I also check it is not taken, ideally with a unique constraint in the database so two requests cannot claim it at the same moment.

## Further reading

- [HTTP redirections on MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Redirections): what 301, 302 and the others mean to browsers.
- [Python http.server](https://docs.python.org/3/library/http.server.html): the standard-library server used in checkpoint 3.
- [Node.js http module](https://nodejs.org/api/http.html): the same server in JavaScript.
- [Python sqlite3](https://docs.python.org/3/library/sqlite3.html): storing links for checkpoint 4.
