---
title: HTTP, HTTPS and TLS
summary: HTTP requests and responses, methods, status codes, headers and cookies, how HTTP/1.1, HTTP/2 and HTTP/3 differ, and how the TLS 1.3 handshake and certificates make HTTPS secure.
level: intermediate
minutes: 16
---
HTTP is the language of the web and of almost every API you will build. TLS is what makes it safe to use. After this article you will be able to read raw HTTP, choose the right method and status code, explain cookie flags, compare HTTP versions, and walk an interviewer through the TLS 1.3 handshake and certificate checks.

## HTTP is text with a simple shape

HTTP is a **request and response** protocol. The client sends a request; the server sends one response. In HTTP/1.1 both are plain text you can read.

```http
GET /courses/networks?level=beginner HTTP/1.1
Host: korkai.example
User-Agent: curl/8.5.0
Accept: application/json
Cookie: session=7f3a9c
```

A request has a **method** (`GET`), a **target** (path plus query string), the version, then **headers** as `Name: value` lines, a blank line, and an optional **body**. `Host` is mandatory in HTTP/1.1 because one IP address often serves many sites.

```http
HTTP/1.1 200 OK
Content-Type: application/json
Content-Length: 46
Cache-Control: max-age=60

{"id": 12, "title": "Computer networks basics"}
```

A response has a **status line** with a code and reason phrase, headers, a blank line and a body.

HTTP is **stateless**: each request stands alone, and the server does not remember the previous one. Anything that feels like state, such as being logged in, is built on top with cookies or tokens.

## Methods: safe and idempotent

| Method | Meaning | Safe | Idempotent | Has body |
|--------|---------|------|------------|----------|
| GET | Read a resource | Yes | Yes | No |
| HEAD | Like GET but headers only | Yes | Yes | No |
| OPTIONS | Which methods are allowed (used by CORS preflight) | Yes | Yes | Rarely |
| POST | Create, or run an action | No | No | Yes |
| PUT | Replace a resource completely | No | Yes | Yes |
| PATCH | Change part of a resource | No | Not necessarily | Yes |
| DELETE | Remove a resource | No | Yes | Rarely |

- **Safe** means the request does not change server state. Crawlers and prefetchers may send safe requests freely, which is why a "delete" link built as a GET is a bug.
- **Idempotent** means sending the same request twice has the same effect as once. `PUT /users/7 {name: "Asha"}` twice leaves one user named Asha. `POST /orders` twice may create two orders. This matters for retries: clients and proxies may safely retry idempotent requests after a timeout. For POST, APIs use an **idempotency key** header so the server can detect a repeat.

## Status codes

The first digit gives the class.

| Code | Meaning | When you see it |
|------|---------|-----------------|
| 200 OK | Success | Normal response with a body |
| 201 Created | Resource created | After POST; `Location` header points to it |
| 204 No Content | Success, empty body | DELETE or PUT with nothing to return |
| 301 Moved Permanently | Use the new URL forever | Old URL redirects; browsers and search engines remember |
| 302 Found | Temporary redirect | Login redirects; method may change to GET |
| 304 Not Modified | Your cached copy is still fresh | Answer to a conditional request |
| 307 / 308 | Temporary / permanent redirect that keeps the method | Redirecting a POST safely |
| 400 Bad Request | Malformed request | Invalid JSON, missing field |
| 401 Unauthorized | Not authenticated | No or invalid credentials |
| 403 Forbidden | Authenticated but not allowed | Logged in, but not an admin |
| 404 Not Found | No such resource | Wrong path or ID |
| 409 Conflict | State conflict | Duplicate username, version mismatch |
| 429 Too Many Requests | Rate limited | Check `Retry-After` |
| 500 Internal Server Error | Bug on the server | Unhandled exception |
| 502 Bad Gateway | A proxy got a bad answer from upstream | App server crashed behind nginx |
| 503 Service Unavailable | Overloaded or in maintenance | Often with `Retry-After` |
| 504 Gateway Timeout | A proxy waited too long for upstream | Slow database query behind a load balancer |

> **Common mistake:** Mixing up 401 and 403. 401 means "I do not know who you are" (log in). 403 means "I know who you are, and the answer is no".

## Headers that matter

- **Content-Type** says what the body is (`application/json`, `text/html; charset=utf-8`). **Accept** says what the client wants back.
- **Content-Length** or **Transfer-Encoding: chunked** tells the receiver where the body ends.
- **Authorization** carries credentials, for example `Bearer <token>`.
- **Cache-Control**, **ETag** and **Last-Modified** control caching (covered in the APIs article).
- **Location** gives the target of a redirect or a newly created resource.
- **User-Agent**, **Referer** and **Origin** describe where the request came from.

## Cookies: state on a stateless protocol

The server sets a cookie in a response:

```http
HTTP/1.1 200 OK
Set-Cookie: session=7f3a9c; Path=/; Max-Age=3600; Secure; HttpOnly; SameSite=Lax
```

The browser stores it and sends `Cookie: session=7f3a9c` on later requests to the same site. The attributes are where security lives:

| Attribute | Effect |
|-----------|--------|
| Secure | Only sent over HTTPS |
| HttpOnly | JavaScript cannot read it, which limits damage from XSS |
| SameSite=Strict | Never sent on cross-site requests |
| SameSite=Lax | Sent on top-level navigations (clicking a link), not on cross-site POSTs or embedded requests; Chrome's default when the attribute is missing |
| SameSite=None | Always sent; must be combined with Secure |
| Max-Age / Expires | How long it lives; without them it is a session cookie |
| Domain / Path | Which hosts and paths receive it |

## HTTP/1.1, HTTP/2 and HTTP/3

| | HTTP/1.1 | HTTP/2 | HTTP/3 |
|--|---------|--------|--------|
| Format | Text | Binary frames | Binary frames |
| Transport | TCP | TCP | QUIC over UDP |
| Requests per connection | One at a time (pipelining exists but is rarely used) | Many, multiplexed as streams | Many, multiplexed as streams |
| Header compression | None | HPACK | QPACK |
| Head-of-line blocking | At HTTP level and TCP level | Only at TCP level | Removed (per stream) |
| Encryption | Optional | Required by all browsers in practice | Always (TLS 1.3 built in) |

**HTTP/1.1** added persistent (keep-alive) connections, so one TCP connection carries many requests in sequence. But each connection handles one request at a time, so browsers open about six connections per host and sites used tricks like sprite sheets and domain sharding.

**HTTP/2** splits each request and response into frames tagged with a stream ID and interleaves them on one connection. Many requests fly at once and headers are compressed. Server push was part of the standard but browsers have since dropped it, so do not plan around it. The weakness: one lost TCP packet still stalls every stream.

**HTTP/3** keeps HTTP/2's ideas but runs on QUIC, which delivers each stream independently and combines the transport and TLS handshakes. It helps most on lossy mobile networks. Servers advertise it with an `Alt-Svc` header or DNS HTTPS records, and browsers fall back to HTTP/2 if UDP is blocked.

The semantics (methods, status codes, headers) are the same in all three. Only the way bytes travel changes.

## HTTPS and what TLS guarantees

HTTPS is HTTP sent inside a **TLS** connection, usually on port 443. TLS gives three guarantees:

- **Confidentiality:** nobody on the path can read the data.
- **Integrity:** nobody can change it without detection.
- **Authentication:** you are really talking to the owner of the domain, proven by a certificate.

As of 2026, TLS 1.3 (RFC 8446) is the version to know and TLS 1.2 is still widely supported. TLS 1.0 and 1.1 are formally deprecated and disabled in modern browsers.

## The TLS 1.3 handshake

TLS 1.3 completes in one round trip, on top of the TCP handshake.

```seq
title: TLS 1.3 full handshake
actors: Client, Server
Client -> Server: ClientHello: versions, cipher suites, key_share, SNI
note: The client guesses the key exchange group (for example X25519) and sends its public share right away. SNI names the site so the server can pick the right certificate.
Server --> Client: ServerHello: chosen suite, key_share
note: Both sides can now compute the same shared secret with Diffie-Hellman. Everything after this is encrypted.
Server --> Client: EncryptedExtensions, Certificate, CertificateVerify
note: CertificateVerify is a signature over the handshake so far, made with the certificate's private key. It proves the server owns the certificate.
Server --> Client: Finished (MAC over the whole handshake)
Client -> Client: verify certificate chain, hostname and signature
Client -> Server: Finished, then the first HTTP request
note: One round trip after the TCP handshake, application data is flowing.
```

Points interviewers look for:

- **Key exchange is ephemeral Diffie-Hellman.** Each connection uses fresh key pairs that are thrown away afterwards. Even if the server's private key leaks later, recorded traffic cannot be decrypted. This is **forward secrecy**, and TLS 1.3 makes it mandatory by removing static RSA key exchange.
- **The certificate's key only signs.** It proves identity; it does not encrypt the session key.
- **Symmetric encryption carries the data.** After the handshake, both sides use fast authenticated ciphers such as AES-GCM or ChaCha20-Poly1305.
- **Fewer, safer choices.** TLS 1.3 removed old ciphers (RC4, CBC modes, SHA-1 based suites) and encrypts more of the handshake, including the certificate.
- **Resumption and 0-RTT.** A returning client can use a pre-shared key from an earlier session and even send data in its first flight (0-RTT). That early data can be replayed by an attacker, so servers should only accept it for safe, idempotent requests.
- **TLS 1.2 needed two round trips** for a full handshake, which is one reason TLS 1.3 feels faster.

## Certificates and the chain of trust

A certificate (X.509) binds a public key to names. It contains the **subject** and the list of names it covers (Subject Alternative Names, such as `korkai.example` and `*.korkai.example`), the **issuer**, a **validity period**, the **public key** and the issuer's **signature** over all of it.

Nobody can check a stranger's signature without trusting someone first. Your operating system and browser ship a **trust store** of root certificate authority (CA) certificates. Servers send their own certificate plus **intermediate** certificates; the client builds a chain up to a root it trusts.

```flow
title: Certificate chain validation
Root CA (in trust store) -> Intermediate CA: signs
Intermediate CA -> korkai.example certificate: signs
korkai.example certificate -> Browser: presented in the handshake
note: The browser checks each signature up to a trusted root, the dates, and that the hostname matches a SAN entry.
```

The client checks that every signature is valid, that no certificate has expired, that the hostname matches, and that the chain ends at a trusted root. If any check fails, the browser shows a full-page warning.

Free CAs like Let's Encrypt issue certificates automatically with the ACME protocol, which proves you control the domain. Certificate lifetimes are getting shorter (the CA/Browser Forum has scheduled public certificate lifetimes to fall in steps to 47 days by 2029), so automated renewal is now essential, not optional.

**HSTS** (`Strict-Transport-Security: max-age=31536000; includeSubDomains`) tells the browser to use HTTPS only for this site in future, which blocks attacks that downgrade the first request to plain HTTP.

## Watching it happen

```bash
curl -v https://example.com/
curl -I https://example.com/
openssl s_client -connect example.com:443 -servername example.com
```

`curl -v` prints the TLS version, cipher, certificate subject and issuer, then the request and response headers. `curl -I` sends a HEAD request. `openssl s_client` shows the full certificate chain the server sends.

## Interview questions

**Q:** What is the difference between PUT and PATCH, and which is idempotent?

PUT replaces the whole resource with the body sent, so repeating it gives the same result: it is idempotent. PATCH applies a partial change; whether it is idempotent depends on the change, for example "increment by one" is not. POST is neither safe nor idempotent.

**Q:** When would you return 401 versus 403?

401 when the request has no valid authentication, so the client should log in or send credentials. 403 when the client is authenticated but not permitted to do this action. Some APIs return 404 instead of 403 to avoid revealing that a resource exists.

**Q:** What do HttpOnly, Secure and SameSite do on a cookie?

HttpOnly hides the cookie from JavaScript, reducing the impact of XSS. Secure sends it only over HTTPS. SameSite controls whether it is sent on cross-site requests, which is a key defence against CSRF; Lax is the common default.

**Q:** How does HTTP/2 improve on HTTP/1.1, and what problem remains?

HTTP/2 uses binary frames and multiplexes many streams over one connection with compressed headers, so requests no longer wait for each other at the HTTP level. Because it still runs over one TCP connection, a single lost packet blocks all streams. HTTP/3 fixes that by moving to QUIC.

**Q:** Walk me through the TLS 1.3 handshake.

The client sends ClientHello with supported versions, cipher suites, SNI and a Diffie-Hellman key share. The server replies with ServerHello and its key share; both derive the session keys, and the server sends its certificate, a CertificateVerify signature and Finished, all encrypted. The client verifies the certificate and signature, sends Finished, and starts sending encrypted HTTP, all in one round trip.

**Q:** What is forward secrecy?

It means a leaked long-term private key cannot decrypt past sessions, because each session's keys came from ephemeral Diffie-Hellman values that were discarded. TLS 1.3 requires it.

**Q:** How does a browser decide to trust a certificate?

It builds a chain from the server's certificate through intermediates to a root CA in its trust store, verifies each signature, checks validity dates, and checks the hostname against the certificate's Subject Alternative Names. Any failure produces a warning.

**Q:** Why is the data encrypted with symmetric keys if the certificate has a public key?

Asymmetric operations are slow and the certificate key is only used to prove identity by signing. The handshake uses Diffie-Hellman to agree on a shared secret, then fast symmetric authenticated encryption such as AES-GCM protects the data.

## Further reading

- [MDN: HTTP guides](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides)
- [MDN: HTTP response status codes](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Status)
- [RFC 8446: TLS 1.3](https://www.rfc-editor.org/rfc/rfc8446)
- [Cloudflare Learning Center: What happens in a TLS handshake?](https://www.cloudflare.com/learning/ssl/what-happens-in-a-tls-handshake/)
- [The Illustrated TLS 1.3 Connection](https://tls13.xargs.org/)
