---
title: Sockets and network programming - from a TCP echo server to handling many clients
summary: How programs actually talk over the network - the socket API (socket, bind, listen, accept, connect, send, recv), message framing over TCP, UDP sockets, blocking versus non-blocking I/O, select/epoll and event loops, and the bugs every beginner hits.
level: intermediate
minutes: 16
---
TCP, UDP and ports are easy to describe and surprisingly easy to misuse in code. The **socket API** is the thin layer every web server, database driver and chat app is built on, and a few of its behaviours (partial sends, no message boundaries in TCP, blocking calls) cause bugs that confuse even experienced developers. Backend and systems interviews ask about these because they show whether you understand what your framework does underneath. This lesson builds a working TCP server and client, explains framing and concurrency, and finishes with how real servers handle thousands of connections.

## What a socket is

A **socket** is an endpoint for communication, identified by an IP address and a port. A TCP connection is uniquely identified by four values: **source IP, source port, destination IP, destination port**. That is why one server port (443) can serve thousands of clients at once: each connection has a different client IP and port.

The operating system does the hard work (handshakes, retransmission, ordering). Your program asks it to create sockets and move bytes.

## A TCP server and client

The server calls `socket`, `bind`, `listen`, then loops on `accept`. The client calls `socket` then `connect`.

```python
# server.py - an echo server that handles one client at a time
import socket

with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as srv:
    srv.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)  # restart without "address in use"
    srv.bind(("0.0.0.0", 9000))
    srv.listen(100)                                             # backlog of pending connections
    while True:
        conn, addr = srv.accept()                               # blocks until a client connects
        with conn:
            while True:
                data = conn.recv(4096)
                if not data:                                    # b"" means the client closed
                    break
                conn.sendall(data)
```

```python
# client.py
import socket

with socket.create_connection(("127.0.0.1", 9000), timeout=5) as c:
    c.sendall(b"hello")
    print(c.recv(4096))
```

The listening socket never sends data itself; `accept` returns a **new socket** for each client. That detail is a common interview question.

```seq
title: What the calls do on the wire
actors: Client, Server OS, Server app
Client -> Server OS: SYN (connect)
Server OS -> Client: SYN-ACK
Client -> Server OS: ACK, connection queued in the backlog
Server app -> Server OS: accept() returns a new socket
Client -> Server app: send "hello"
Server app -> Client: send "hello" back
```

Note that the handshake is finished by the operating system; the connection waits in the **backlog** queue until the app calls `accept`.

## Bug 1: TCP is a byte stream, not messages

TCP guarantees the bytes arrive in order, but **not** that one `send` matches one `recv`. Two sends of "hello" and "world" may arrive as "helloworld", or as "hel" then "loworld". If your protocol assumes one recv is one message, it will work on your laptop and fail under load.

You must **frame** messages. The common ways:

| Framing | How | Used by |
|---|---|---|
| Delimiter | End each message with `\n` | Redis protocol lines, SMTP, simple chat servers |
| Length prefix | Send a 4-byte length, then that many bytes | Many binary protocols, gRPC frames |
| Fixed size | Every message is N bytes | Some low-level protocols |
| Close the connection | One message per connection | Early HTTP/1.0 |

A length-prefixed receiver:

```python
import struct

def recv_exact(sock, n):
    buf = b""
    while len(buf) < n:
        chunk = sock.recv(n - len(buf))
        if not chunk:
            raise ConnectionError("peer closed")
        buf += chunk
    return buf

def recv_message(sock):
    (length,) = struct.unpack("!I", recv_exact(sock, 4))   # ! = network byte order (big-endian)
    return recv_exact(sock, length)
```

## Bug 2: partial sends

`send` may send fewer bytes than you gave it and return the count. Use `sendall` (or loop) when you need everything sent.

## Bug 3: forgetting byte order

Integers sent as raw bytes must agree on byte order. Networks use **big-endian** ("network byte order"); most CPUs are little-endian. Convert with `htonl`/`ntohl` in C, or `struct` with `!` in Python.

## UDP sockets

UDP has no connection and no stream: each `sendto` is one datagram, delivered whole or not at all, possibly out of order or duplicated.

```python
import socket
s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
s.sendto(b"ping", ("127.0.0.1", 9001))
```

With UDP, message boundaries are kept, but reliability, ordering and congestion control are your problem. That is why DNS (small, one question one answer), games and video calls use it, and why QUIC (under HTTP/3) builds its own reliability on top of UDP.

## Handling many clients

The echo server above serves one client at a time: while it waits in `recv` for client A, client B waits. Options:

1. **A thread (or process) per connection.** Simple, works for hundreds of clients; memory and context switches become a problem at tens of thousands.
2. **A thread pool.** Caps the number of threads; extra connections queue.
3. **Non-blocking sockets with an event loop.** One thread asks the OS which sockets are ready (`select`, `poll`, and on Linux the scalable `epoll`; `kqueue` on macOS) and handles only those. This is how Nginx, Node.js, Redis and Python's `asyncio` handle huge numbers of connections.

```python
# The same echo server with asyncio: one thread, many clients
import asyncio

async def handle(reader, writer):
    while data := await reader.read(4096):
        writer.write(data)
        await writer.drain()
    writer.close()

async def main():
    server = await asyncio.start_server(handle, "0.0.0.0", 9000)
    async with server:
        await server.serve_forever()

asyncio.run(main())
```

The classic name for this challenge is the **C10K problem**: serving ten thousand concurrent connections on one machine, solved by event-driven I/O.

## Timeouts and closing

- Always set **timeouts**; a peer that vanishes without closing can leave a blocking `recv` waiting a very long time.
- `recv` returning zero bytes means the peer closed its side.
- Close sockets explicitly. Many sockets stuck in **TIME_WAIT** after closing is normal for a short while on the side that closed first; `SO_REUSEADDR` lets a server restart on the same port.

## Interview questions

**Q:** How can one server port handle thousands of TCP connections?

Each connection is identified by the four values source IP, source port, destination IP and destination port. Clients have different IPs or ports, so every connection is distinct, and `accept` returns a separate socket for each.

**Q:** Why can't you assume one `recv` returns one message in TCP?

TCP is a byte stream with no message boundaries; data can be split or merged. You need framing, such as a delimiter or a length prefix, and a loop that reads until a full message arrives.

**Q:** What is the difference between blocking and non-blocking sockets?

A blocking call waits until it can complete; a non-blocking call returns immediately if it would have to wait, which lets one thread manage many sockets with `select` or `epoll`.

**Q:** What does `epoll` give you over a thread per connection?

One thread can watch tens of thousands of sockets and act only on the ready ones, avoiding the memory and context-switch cost of a thread per client.

## Further reading

- [Socket programming HOWTO (Python docs)](https://docs.python.org/3/howto/sockets.html) client and server sockets, framing and non-blocking I/O
- [Beej's Guide to Network Programming](https://beej.us/guide/bgnet/) the classic free guide to sockets in C
