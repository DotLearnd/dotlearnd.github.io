---
title: Design a logging framework
summary: Design a logging library with log levels, pluggable formatters and outputs, a chain of handlers, a thread-safe shared logger and an asynchronous queue so that logging never slows the application down.
level: intermediate
minutes: 14
---
"Design a logger" sounds small, but it touches four design patterns and one real performance problem. Interviewers want to see levels filtered cheaply, outputs you can add without editing the logger, safe use from many threads, and a plan for when writing to disk is slow. After this article you can sketch the classes of a library like Log4j or Python's `logging`, write a working version in four languages, and answer the usual follow-ups.

## Step 1: Clarify requirements

- *What does a caller do?* `log.info("user signed in", userId)` and similar calls for each level.
- *Levels?* DEBUG, INFO, WARN, ERROR, FATAL, in that order. A logger set to WARN drops DEBUG and INFO.
- *Where do logs go?* Console, files (with rotation by size or day), and later remote services. Several at once, each with its own minimum level.
- *Format?* Plain text or JSON lines with timestamp, level, logger name, thread and message.
- *Configuration?* Set levels and outputs from a config file without changing code.

**Non-functional:** a log call must be very cheap when the level is disabled, safe from many threads, and must not slow request handling even when the disk or network is slow.

## Step 2: Entities

| Entity | Responsibility |
|---|---|
| `Level` | Ordered enum: DEBUG < INFO < WARN < ERROR < FATAL |
| `LogRecord` | One event: time, level, logger name, thread, message, extra fields |
| `Logger` | What application code calls; has a name and a minimum level; passes records to its handlers |
| `Handler` (interface) | One output: `ConsoleHandler`, `FileHandler`, `RemoteHandler`; each has its own level and formatter |
| `Formatter` (interface) | Turns a record into text: `TextFormatter`, `JsonFormatter` |
| `LogManager` | Creates and caches loggers by name and loads configuration |

## Step 3: Patterns at work

- **Singleton (or registry)**: `LogManager.getLogger("payments")` returns the same logger every time, so configuration applies everywhere.
- **Strategy**: a `Formatter` is a strategy for turning records into text; swap text for JSON without touching handlers.
- **Observer / fan-out**: a logger sends each record to every attached handler. Adding a Slack handler means writing one class and attaching it.
- **Chain of responsibility**: named loggers form a tree (`app.payments` is a child of `app`). A record that passes the child's level travels up to the parents' handlers too, so one root file handler can catch everything.

```flow
title: Path of one log call
App code -> Logger: log.warn(...)
Logger -> Level check: is WARN enabled?
Level check -> LogRecord: yes, build the record
LogRecord -> Handler A: console, level INFO
LogRecord -> Handler B: file, level WARN
Handler A -> Formatter: text
Handler B -> Formatter: JSON
note: If the level check fails, nothing else runs, which keeps disabled DEBUG calls nearly free.
```

## Step 4: Keep disabled levels cheap

The first line of every log method compares two integers. If the level is disabled, it returns before building the message string, creating a record or taking any lock. Two habits help further:

- Pass arguments instead of pre-built strings: `log.debug("cart %s", cart)` formats only if DEBUG is on; `log.debug("cart " + cart.toString())` always pays for `toString`.
- For expensive messages, guard with `if log.isEnabled(DEBUG)`, or pass a lambda that is called only when needed.

## Step 5: Key code

```python
import sys, threading, json, time
from enum import IntEnum

class Level(IntEnum):
    DEBUG = 10
    INFO = 20
    WARN = 30
    ERROR = 40

class TextFormatter:
    def format(self, r):
        return f"{r['level']:<5} {r['logger']}: {r['msg']}"

class JsonFormatter:
    def format(self, r):
        return json.dumps(r)

class Handler:
    def __init__(self, level, formatter):
        self.level, self.formatter = level, formatter
        self.lock = threading.Lock()
    def handle(self, record):
        if Level[record["level"]] >= self.level:
            line = self.formatter.format(record)
            with self.lock:              # one line at a time per output
                self.write(line)

class ListHandler(Handler):
    """Collects lines in memory; stands in for a file or console."""
    def __init__(self, level, formatter):
        super().__init__(level, formatter)
        self.lines = []
    def write(self, line):
        self.lines.append(line)

class Logger:
    def __init__(self, name, level=Level.INFO, parent=None):
        self.name, self.level, self.parent, self.handlers = name, level, parent, []
    def log(self, level, msg, *args):
        if level < self.level:
            return                          # cheap exit, nothing built
        record = {"time": round(time.time()), "level": level.name,
                  "logger": self.name, "msg": msg % args if args else msg}
        node = self
        while node:                         # travel up the tree
            for h in node.handlers:
                h.handle(record)
            node = node.parent
    def debug(self, msg, *a): self.log(Level.DEBUG, msg, *a)
    def info(self, msg, *a): self.log(Level.INFO, msg, *a)
    def warn(self, msg, *a): self.log(Level.WARN, msg, *a)
    def error(self, msg, *a): self.log(Level.ERROR, msg, *a)

class LogManager:
    _loggers, _lock = {}, threading.Lock()
    root = Logger("root", Level.DEBUG)
    @classmethod
    def get(cls, name):
        with cls._lock:
            if name not in cls._loggers:
                cls._loggers[name] = Logger(name, Level.INFO, cls.root)
            return cls._loggers[name]

console = ListHandler(Level.INFO, TextFormatter())
errors = ListHandler(Level.ERROR, JsonFormatter())
LogManager.root.handlers += [console, errors]
log = LogManager.get("payments")
log.debug("cart %s", [1, 2])        # dropped: payments is at INFO
log.info("charged order %d", 42)
log.error("card declined for order %d", 43)
print(LogManager.get("payments") is log)   # True: one logger per name
print(console.lines)
print(len(errors.lines), "error line(s)")
```

```cpp
#include <iostream>
#include <map>
#include <memory>
#include <mutex>
#include <string>
#include <vector>
using namespace std;

enum class Level { Debug = 10, Info = 20, Warn = 30, Error = 40 };
const char* name(Level l) {
    switch (l) { case Level::Debug: return "DEBUG"; case Level::Info: return "INFO";
                 case Level::Warn: return "WARN"; default: return "ERROR"; }
}

struct LogRecord { Level level; string logger, msg; };

struct Formatter {
    virtual ~Formatter() = default;
    virtual string format(const LogRecord& r) const = 0;
};
struct TextFormatter : Formatter {
    string format(const LogRecord& r) const override { return string(name(r.level)) + " " + r.logger + ": " + r.msg; }
};
struct JsonFormatter : Formatter {
    string format(const LogRecord& r) const override {
        return "{\"level\":\"" + string(name(r.level)) + "\",\"logger\":\"" + r.logger + "\",\"msg\":\"" + r.msg + "\"}";
    }
};

class Handler {
    Level level;
    unique_ptr<Formatter> fmt;
    mutex m;
public:
    vector<string> lines;  // stands in for a file or console
    Handler(Level l, unique_ptr<Formatter> f) : level(l), fmt(std::move(f)) {}
    void handle(const LogRecord& r) {
        if (r.level < level) return;
        string line = fmt->format(r);
        lock_guard<mutex> g(m);
        lines.push_back(line);
    }
};

class Logger {
public:
    string name; Level level; Logger* parent; vector<Handler*> handlers;
    Logger(string n, Level l, Logger* p) : name(std::move(n)), level(l), parent(p) {}
    void log(Level l, const string& msg) {
        if (l < level) return;                          // cheap exit
        LogRecord r{l, name, msg};
        for (Logger* n = this; n; n = n->parent)
            for (Handler* h : n->handlers) h->handle(r);
    }
    void debug(const string& m) { log(Level::Debug, m); }
    void info(const string& m) { log(Level::Info, m); }
    void error(const string& m) { log(Level::Error, m); }
};

class LogManager {
    map<string, unique_ptr<Logger>> loggers;
    mutex m;
    LogManager() : root("root", Level::Debug, nullptr) {}
public:
    Logger root;
    static LogManager& instance() { static LogManager mgr; return mgr; }  // thread-safe since C++11
    Logger& get(const string& n) {
        lock_guard<mutex> g(m);
        auto& slot = loggers[n];
        if (!slot) slot = make_unique<Logger>(n, Level::Info, &root);
        return *slot;
    }
};

int main() {
    Handler console(Level::Info, make_unique<TextFormatter>());
    Handler errors(Level::Error, make_unique<JsonFormatter>());
    auto& mgr = LogManager::instance();
    mgr.root.handlers = {&console, &errors};
    Logger& log = mgr.get("payments");
    log.debug("cart [1, 2]");
    log.info("charged order 42");
    log.error("card declined for order 43");
    cout << boolalpha << (&mgr.get("payments") == &log) << "\n";
    for (auto& l : console.lines) cout << l << "\n";
    cout << errors.lines.size() << " error line(s)\n";
}
```

```java
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

enum Level { DEBUG, INFO, WARN, ERROR }

record LogRecord(Level level, String logger, String msg) {}

interface Formatter { String format(LogRecord r); }

class TextFormatter implements Formatter {
    public String format(LogRecord r) { return r.level() + " " + r.logger() + ": " + r.msg(); }
}
class JsonFormatter implements Formatter {
    public String format(LogRecord r) {
        return "{\"level\":\"" + r.level() + "\",\"logger\":\"" + r.logger() + "\",\"msg\":\"" + r.msg() + "\"}";
    }
}

class Handler {
    private final Level level; private final Formatter fmt;
    final List<String> lines = new ArrayList<>();   // stands in for a file or console
    Handler(Level level, Formatter fmt) { this.level = level; this.fmt = fmt; }
    void handle(LogRecord r) {
        if (r.level().compareTo(level) < 0) return;
        String line = fmt.format(r);
        synchronized (this) { lines.add(line); }
    }
}

class Logger {
    final String name; volatile Level level; final Logger parent;
    final List<Handler> handlers = new java.util.concurrent.CopyOnWriteArrayList<>();
    Logger(String name, Level level, Logger parent) { this.name = name; this.level = level; this.parent = parent; }
    void log(Level l, String fmt, Object... args) {
        if (l.compareTo(level) < 0) return;          // cheap exit
        LogRecord r = new LogRecord(l, name, args.length == 0 ? fmt : String.format(fmt, args));
        for (Logger n = this; n != null; n = n.parent)
            for (Handler h : n.handlers) h.handle(r);
    }
    void debug(String f, Object... a) { log(Level.DEBUG, f, a); }
    void info(String f, Object... a) { log(Level.INFO, f, a); }
    void error(String f, Object... a) { log(Level.ERROR, f, a); }
}

public class LogManager {
    static final Logger ROOT = new Logger("root", Level.DEBUG, null);
    private static final Map<String, Logger> LOGGERS = new ConcurrentHashMap<>();
    static Logger get(String name) { return LOGGERS.computeIfAbsent(name, n -> new Logger(n, Level.INFO, ROOT)); }

    public static void main(String[] args) {
        Handler console = new Handler(Level.INFO, new TextFormatter());
        Handler errors = new Handler(Level.ERROR, new JsonFormatter());
        ROOT.handlers.addAll(List.of(console, errors));
        Logger log = get("payments");
        log.debug("cart %s", List.of(1, 2));
        log.info("charged order %d", 42);
        log.error("card declined for order %d", 43);
        System.out.println(get("payments") == log);
        console.lines.forEach(System.out::println);
        System.out.println(errors.lines.size() + " error line(s)");
    }
}
```

```javascript
const Level = { DEBUG: 10, INFO: 20, WARN: 30, ERROR: 40 };
const levelName = n => Object.keys(Level).find(k => Level[k] === n);

class TextFormatter { format(r) { return `${r.level} ${r.logger}: ${r.msg}`; } }
class JsonFormatter { format(r) { return JSON.stringify(r); } }

class Handler {
  constructor(level, formatter) { this.level = level; this.formatter = formatter; this.lines = []; }
  handle(r) { if (Level[r.level] >= this.level) this.lines.push(this.formatter.format(r)); }
}

class Logger {
  constructor(name, level, parent = null) { Object.assign(this, { name, level, parent }); this.handlers = []; }
  log(level, msg, ...args) {
    if (level < this.level) return;                    // cheap exit
    let i = 0;
    const text = msg.replace(/%[sd]/g, () => String(args[i++]));
    const record = { level: levelName(level), logger: this.name, msg: text };
    for (let n = this; n; n = n.parent) n.handlers.forEach(h => h.handle(record));
  }
  debug(m, ...a) { this.log(Level.DEBUG, m, ...a); }
  info(m, ...a) { this.log(Level.INFO, m, ...a); }
  error(m, ...a) { this.log(Level.ERROR, m, ...a); }
}

// A module is loaded once, so this object is a natural singleton.
const LogManager = {
  root: new Logger('root', Level.DEBUG),
  loggers: new Map(),
  get(name) {
    if (!this.loggers.has(name)) this.loggers.set(name, new Logger(name, Level.INFO, this.root));
    return this.loggers.get(name);
  },
};

const consoleOut = new Handler(Level.INFO, new TextFormatter());
const errors = new Handler(Level.ERROR, new JsonFormatter());
LogManager.root.handlers.push(consoleOut, errors);
const log = LogManager.get('payments');
log.debug('cart %s', [1, 2]);
log.info('charged order %d', 42);
log.error('card declined for order %d', 43);
console.log(LogManager.get('payments') === log); // true
console.log(consoleOut.lines);
console.log(errors.lines.length, 'error line(s)');
```

Each handler formats outside its lock and only holds the lock to write one line, so two threads never interleave half-lines, and slow formatting does not block other threads.

## Step 6: Asynchronous logging

Writing to disk or over the network can take milliseconds; a request handler should not wait for that. The usual design:

- Handlers put records on a **bounded queue** and return at once.
- One background thread takes records off the queue and writes them in batches, which is also much faster for files.
- When the queue is full you must choose: **block** the caller (no logs lost, but the app slows down), **drop** low-level records (app stays fast; count drops so you know), or drop the oldest. Most libraries default to blocking and let you choose dropping for DEBUG.
- On shutdown, **flush**: stop accepting records, drain the queue, close files. Register a shutdown hook so a crash path still flushes ERROR records.

## Step 7: Files, rotation and configuration

- A `RollingFileHandler` starts a new file when the current one passes a size (100 MB) or a day boundary, and deletes files older than a retention period.
- Configuration (levels per logger name, handlers, formats) is read from a file at startup. Changing a logger's level at runtime is just updating one field, which is why it is `volatile` in the Java version.
- For services, structured JSON logs with a **request id** on every line let you search all lines for one request across services. A thread-local or async context (MDC in Java) adds that id automatically.

## Interview questions

**Q:** How do you make disabled log levels almost free?

Check the level first and return before building strings or records. Pass format arguments rather than concatenated strings, or a lambda, so expensive work only happens when the message will actually be written.

**Q:** How do you add a new output, such as sending errors to Slack?

Write a new `Handler` that implements `write`, give it a level of ERROR, and attach it to the root logger. The logger and other handlers do not change.

**Q:** Why are loggers arranged in a tree by name?

So configuration can be set at any level: `app` can write everything to a file while `app.payments` adds its own handler or a stricter level. Records travel up to the parents' handlers unless you turn that off.

**Q:** How do you keep logging thread-safe?

Logger lookup uses a concurrent map or a lock, the handler list is safe to read while others add, and each handler writes one whole line under its own lock so lines never interleave.

**Q:** What if the disk is slow and logging slows down requests?

Make handlers asynchronous: put records on a bounded queue and write them from a background thread in batches. Decide what to do when the queue is full, block or drop low-priority records, and flush on shutdown.

**Q:** Is a singleton LogManager a good idea?

It is the common choice because every part of the app should share one configuration. To keep code testable, let classes receive a logger rather than reaching for the global, so tests can pass one that writes to memory.

## Further reading

- [Python docs: Logging HOWTO](https://docs.python.org/3/howto/logging.html)
- [Apache Log4j 2: Architecture](https://logging.apache.org/log4j/2.x/manual/architecture.html)
- [Refactoring.Guru: Chain of Responsibility](https://refactoring.guru/design-patterns/chain-of-responsibility)
