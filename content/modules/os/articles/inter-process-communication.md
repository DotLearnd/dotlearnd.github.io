---
title: Inter-process communication in depth
summary: How separate processes share data and signal each other - pipes and named pipes, signals, shared memory with synchronisation, message queues, Unix domain and network sockets, memory-mapped files - with the trade-offs in speed, safety and complexity that interviewers ask about.
level: intermediate
minutes: 16
---
Processes are isolated on purpose: each has its own address space, so one crashing or misbehaving cannot corrupt another. But real systems are many cooperating processes. A shell pipes `grep` into `sort`, a web server hands requests to worker processes, Chrome runs each tab as a process that talks to a browser process, and a database writer shares buffers with background workers. **Inter-process communication** (IPC) is the set of kernel mechanisms that let isolated processes exchange data and coordinate. Interviews ask you to name them, compare them and pick one for a scenario.

## Two families: message passing and shared memory

- **Message passing:** the kernel copies data from the sender to the receiver (pipes, message queues, sockets). Simple and safe, since nobody shares memory, but every message costs a system call and a copy.
- **Shared memory:** the kernel maps the same physical pages into both processes. After setup, reads and writes are ordinary memory accesses with no system call, so it is the fastest IPC. The cost is that you must synchronise access yourself.

```flow
title: Message passing versus shared memory
Process A -> Kernel buffer: write (copy 1)
Kernel buffer -> Process B: read (copy 2)
Process A -> Shared pages: store, no system call
Shared pages -> Process B: load, no system call
```

## Pipes

An **anonymous pipe** is a one-way byte stream with a read end and a write end, created with `pipe()` and usually shared between a parent and child after `fork()`. The shell's `|` is a pipe.

```c
int fd[2];
pipe(fd);                       /* fd[0] read end, fd[1] write end */
if (fork() == 0) {              /* child: reader */
    close(fd[1]);
    char buf[64];
    ssize_t n = read(fd[0], buf, sizeof buf);
    write(STDOUT_FILENO, buf, n);
    _exit(0);
}
close(fd[0]);                   /* parent: writer */
write(fd[1], "hello child\n", 12);
close(fd[1]);                   /* reader sees end of file */
wait(NULL);
```

Key behaviours worth knowing:

- The pipe has a kernel buffer (often 64 KiB on Linux). A writer **blocks** when it is full; a reader blocks when it is empty.
- When all write ends are closed, `read` returns 0 (end of file). Forgetting to close unused ends is the classic bug that makes a reader hang forever.
- Writing to a pipe with no readers raises **SIGPIPE**.
- Writes of up to `PIPE_BUF` bytes (at least 512, 4096 on Linux) are **atomic**, so several writers do not interleave small messages.

A **named pipe** (FIFO), made with `mkfifo`, has a path in the file system, so unrelated processes can open it by name. It still carries one-way bytes on one machine.

## Signals

**Signals** are tiny asynchronous notifications: a number, no data. `SIGINT` (Ctrl+C), `SIGTERM` (please exit), `SIGKILL` (cannot be caught), `SIGCHLD` (a child exited), `SIGHUP` (often "reload config"). A process installs a handler with `sigaction`.

Handlers interrupt the program at any point, so they must only call **async-signal-safe** functions and usually just set a flag that the main loop checks. Signals are for control, not for moving data. In containers, your process must handle `SIGTERM` to shut down gracefully before Kubernetes sends `SIGKILL`.

## Message queues

POSIX message queues (`mq_open`, `mq_send`, `mq_receive`) keep **discrete messages** with priorities, unlike a pipe's undivided byte stream. The receiver gets whole messages, never half of one. They suit producer and consumer patterns on one machine. (Distributed queues like Kafka or RabbitMQ are the networked equivalent, built on sockets.)

## Shared memory

POSIX shared memory (`shm_open` plus `mmap`) creates a region that several processes map:

```c
int fd = shm_open("/korkai_counter", O_CREAT | O_RDWR, 0600);
ftruncate(fd, sizeof(long));
long *counter = mmap(NULL, sizeof(long), PROT_READ | PROT_WRITE, MAP_SHARED, fd, 0);
/* another process doing the same shm_open and mmap sees the same long */
```

Because both processes write the same memory, you get the same race conditions as threads. Protect shared data with a **process-shared mutex** or semaphore (for example a POSIX named semaphore from `sem_open`), or use atomic operations. A common design is a **ring buffer** in shared memory with head and tail indexes, used by audio, video and trading systems where copying would be too slow.

## Memory-mapped files

`mmap` on an ordinary file with `MAP_SHARED` maps the file's pages into memory. Several processes mapping the same file share those pages through the page cache, and changes reach the file. Databases such as SQLite (in WAL mode) and LMDB rely on this. It doubles as IPC and fast file I/O.

## Sockets

- **Unix domain sockets** connect processes on the same machine through a path like `/var/run/docker.sock`. They support both stream and datagram modes, are faster than TCP over loopback, and can pass **file descriptors** and the sender's credentials between processes. Docker, PostgreSQL and systemd use them.
- **TCP and UDP sockets** connect processes on different machines. This is how almost every distributed system talks, usually with a protocol on top such as HTTP or gRPC.

## Choosing an IPC mechanism

| Mechanism | Data | Scope | Speed | Typical use |
|---|---|---|---|---|
| Anonymous pipe | Byte stream, one way | Related processes | Medium | Shell pipelines, parent and child |
| Named pipe (FIFO) | Byte stream, one way | Same machine | Medium | Simple tools talking by path |
| Signal | A number only | Same machine | Fast, no data | Shutdown, reload, child exit |
| Message queue | Discrete messages | Same machine | Medium | Local producer and consumer |
| Shared memory | Any, you design it | Same machine | Fastest | Large or high-rate data |
| Unix socket | Stream or datagrams | Same machine | Fast | Local services, daemons |
| TCP socket | Stream | Any machine | Network bound | Distributed systems |

A good interview answer explains the choice: "for a local daemon with request and response, a Unix socket; for gigabytes of video frames between two processes, shared memory with a ring buffer and a semaphore; for telling a worker to shut down, SIGTERM".

## Processes or threads for cooperation?

Threads share memory automatically, so they need no IPC setup, but a bug in one thread can crash or corrupt the whole process. Separate processes give **fault isolation** and security boundaries (Chrome's sandboxed renderers, Postgres backends), at the cost of explicit IPC. That trade-off is often the real question behind "why does Chrome use processes?".

## Interview questions

**Q:** Which IPC mechanism is fastest and why?

Shared memory, because after setup data moves with plain loads and stores and no kernel copy, though you must add synchronisation.

**Q:** Why does a pipe reader sometimes hang forever?

Some process still holds the write end open (often the reader itself forgot to close its copy after fork), so `read` never sees end of file.

**Q:** Pipe versus message queue?

A pipe carries an undivided byte stream with no message boundaries; a message queue keeps whole messages, optionally with priorities.

**Q:** Why should a signal handler only set a flag?

It can run at any instruction, so calling non-reentrant functions like `printf` or `malloc` inside it can deadlock or corrupt state.

**Q:** Unix domain socket or TCP on localhost?

A Unix socket avoids the TCP stack, is faster, uses file permissions for access control, and can pass file descriptors and credentials.

## Further reading

- [Beej's Guide to Unix IPC](https://beej.us/guide/bgipc/) friendly walkthrough of pipes, FIFOs, shared memory, message queues and sockets
- [pipe(7) Linux manual page](https://man7.org/linux/man-pages/man7/pipe.7.html) exact pipe behaviour, capacity and atomicity
