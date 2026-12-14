---
title: DNS, how names become addresses
summary: The DNS hierarchy, recursive and iterative resolution step by step, the record types you will meet, and how caching and TTL shape what users see.
level: beginner
minutes: 13
---
Every web request starts with a DNS lookup, and a surprising number of outages ("it works for me but not for them") end with "it was DNS". After this article you will be able to trace a lookup from your laptop to the authoritative server, pick the right record type for a job, use `dig` to debug, and explain why a DNS change takes time to reach everyone.

## The problem DNS solves

Computers route by IP address. People remember names. You could keep a file mapping names to addresses, and in the early internet everyone did: a single `HOSTS.TXT` file, downloaded from one place. That stopped working once there were thousands of hosts changing every day.

DNS (Domain Name System) replaces the single file with a **distributed, hierarchical database**. No one server knows every name. Instead, each part of the name is the responsibility of someone different, and servers point you to whoever knows more.

## The hierarchy

Read a name from right to left. `www.korkai.example.in.` really ends with a dot, the **root**.

```flow
title: The DNS hierarchy for www.shop.example.in
Root (.) -> .in TLD servers: delegates in
.in TLD servers -> example.in servers: delegates example.in
example.in servers -> www.shop.example.in: holds the A record
note: Each level only knows who is responsible for the level below it.
```

- **Root servers** know where each top-level domain lives. There are 13 named root server identities (`a.root-servers.net` to `m.root-servers.net`), run by 12 organisations, but each name is served by many machines around the world using **anycast** (many servers share one IP address and routing sends you to the nearest).
- **TLD servers** handle top-level domains like `.com`, `.org`, `.in` or `.dev`. They know which name servers are responsible for each registered domain.
- **Authoritative name servers** hold the actual records for a domain (a **zone**). When you buy `example.in` from a registrar and point it at Cloudflare, Route 53 or your hosting provider, those servers become authoritative for it.

## Resolution step by step

Two kinds of DNS clients take part in a lookup:

- the **stub resolver** inside your operating system, which is simple and asks one server to do all the work, and
- the **recursive resolver** (your ISP's, your company's, or a public one such as `8.8.8.8` or `1.1.1.1`), which does the walking and caches the results.

The stub sends a **recursive query** ("give me the final answer"). The recursive resolver then sends **iterative queries** to the hierarchy ("tell me the answer or who to ask next").

```seq
title: Resolving www.example.com with an empty cache
actors: Laptop, Resolver, Root, .com TLD, Authoritative
Laptop -> Resolver: A record for www.example.com? (recursive)
note: The laptop's OS checks /etc/hosts and its own cache first. On a miss it asks the configured resolver.
Resolver -> Root: www.example.com?
Root --> Resolver: referral: ask the .com servers (NS + glue IPs)
Resolver -> .com TLD: www.example.com?
.com TLD --> Resolver: referral: ask ns1.example-dns.net
Resolver -> Authoritative: www.example.com?
Authoritative --> Resolver: A 192.0.2.10, TTL 300
note: The answer is authoritative. The resolver caches it and every referral along the way.
Resolver --> Laptop: A 192.0.2.10
```

On a cold cache that is four network round trips from the resolver. In practice the resolver almost always has the root and `.com` referrals cached (their TTLs are one or two days), so most lookups need only one query to the authoritative server, or none at all if the answer is cached.

**Glue records.** If `example.com`'s name server is `ns1.example.com`, you would need to resolve `example.com` to find the server that resolves `example.com`. To break the loop, the parent zone (`.com`) also returns the name server's IP address. That extra address is called a glue record.

## Record types you should know

| Type | Maps a name to | Typical use |
|------|----------------|-------------|
| A | An IPv4 address | `www.example.com → 192.0.2.10` |
| AAAA | An IPv6 address | `www.example.com → 2001:db8::10` |
| CNAME | Another name (an alias) | `blog.example.com → example.ghost.io` |
| MX | Mail servers with priorities | `10 mail1.example.com`, lower number tried first |
| NS | The authoritative name servers for a zone | Delegation from parent to child |
| TXT | Free text | SPF, DKIM, DMARC email rules, domain ownership checks |
| SOA | Zone metadata | Primary server, serial number, negative caching TTL |
| PTR | A name, for reverse lookup | `10.2.0.192.in-addr.arpa → www.example.com` |
| SRV | Host and port for a service | `_sip._tcp.example.com` |
| CAA | Which certificate authorities may issue certificates | `0 issue "letsencrypt.org"` |

Some rules worth knowing:

- A **CNAME cannot sit beside other records** with the same name. That is why you cannot put a CNAME on the bare domain (`example.com`), which must also have NS and SOA records. DNS providers work around this with "ALIAS", "ANAME" or "CNAME flattening", which resolve the target on their side and return A records.
- A CNAME adds a lookup: the resolver must then resolve the target name too.
- **MX records point to names, not IP addresses**, and those names must have A or AAAA records.

## Caching and TTL

Every record carries a **TTL** (time to live) in seconds. Anyone who caches the record may reuse it for that long without asking again. Caches exist at several levels:

```flow
title: Where a DNS answer can come from
Browser cache -> OS resolver cache -> Home router -> Recursive resolver -> Authoritative server
note: Each layer answers from cache if it can. Only a miss everywhere reaches the authoritative server.
```

Caching is why DNS scales: the authoritative server for a popular site answers a tiny fraction of the lookups that happen. It is also why changes are slow to spread. If your A record has a TTL of 86,400 (one day) and you change it, some resolvers will keep serving the old address for up to a day.

**Planning a migration:** a day or more before moving a site to a new server, lower the TTL to something like 60 or 300 seconds. Wait for the old, long TTL to expire everywhere. Then change the record; caches pick up the new address within minutes. Raise the TTL again afterwards.

**Negative caching.** "This name does not exist" (NXDOMAIN) is cached too, for a time set by the zone's SOA record. If you query a name before creating it, you may keep getting NXDOMAIN for a while after you create it.

> **Common mistake:** Saying "DNS propagation" as if records are pushed out to the world. Nothing is pushed. Old answers simply sit in caches until their TTL runs out.

## DNS on the wire

DNS normally uses **UDP port 53**: one small datagram for the question and one for the answer, no handshake. It falls back to **TCP port 53** when an answer is too big for UDP (the server sets the "truncated" flag and the client retries over TCP) and for zone transfers between primary and secondary servers. The EDNS(0) extension lets UDP carry larger answers.

Classic DNS is unencrypted, so anyone on the path (your Wi-Fi, your ISP) can see and alter which names you look up. Two newer options encrypt it:

- **DNS over TLS (DoT)**, on port 853.
- **DNS over HTTPS (DoH)**, which looks like ordinary HTTPS traffic on port 443. Major browsers support it.

## Security: poisoning and DNSSEC

A resolver accepts an answer if it matches the question, the query ID (16 bits) and the port it sent from. In **cache poisoning**, an attacker floods the resolver with forged answers hoping one matches, so the resolver caches a fake address and sends every user to the attacker. The 2008 Kaminsky attack showed how practical this was. Resolvers now randomise the source port as well as the ID, making guesses far harder.

**DNSSEC** goes further: zones sign their records, and resolvers verify the signatures up a chain of trust to the root. DNSSEC proves an answer is genuine and unmodified; it does **not** encrypt anything. DoT and DoH provide privacy; DNSSEC provides integrity. They solve different problems.

## DNS as a traffic tool

DNS answers can change by who is asking, which makes it a simple load balancing and routing layer:

- **Round robin:** return several A records; clients spread across them.
- **GeoDNS:** return the address of the data centre nearest the resolver's location.
- **Failover:** the DNS provider health-checks servers and stops returning failed ones.

The catch is caching. A failed server can stay in caches until its TTL expires, so DNS-based failover is never instant.

## Debugging with dig

```bash
dig www.example.com
dig www.example.com AAAA +short
dig example.com MX
dig @1.1.1.1 www.example.com
dig +trace www.example.com
dig -x 8.8.8.8 +short
```

The first line shows the full answer, including the TTL counting down on repeated runs (a sign it came from cache). `+short` prints only the data. `@1.1.1.1` asks a specific resolver, useful to compare what different resolvers see. `+trace` performs the iterative walk itself, from the root down, so you can see each referral. `-x` does a reverse (PTR) lookup. On Windows, `nslookup` and the PowerShell command `Resolve-DnsName` do similar jobs.

## Interview questions

**Q:** Walk through what happens when you resolve a domain name.

The OS checks its hosts file and cache, then asks the configured recursive resolver. On a miss, the resolver asks a root server, which refers it to the TLD servers; the TLD servers refer it to the domain's authoritative servers; the authoritative server returns the record. The resolver caches every answer for its TTL and returns the result to the client.

**Q:** What is the difference between a recursive and an iterative query?

In a recursive query the client asks the server for the final answer and the server does all the work. In an iterative query the server answers with what it knows, often a referral to another server, and the asker follows it. Stub resolvers send recursive queries; recursive resolvers send iterative queries to the hierarchy.

**Q:** What is the difference between an A record and a CNAME?

An A record maps a name directly to an IPv4 address. A CNAME maps a name to another name, which must then be resolved. A CNAME cannot coexist with other records at the same name, so it cannot be used at a zone's apex.

**Q:** What is TTL and how would you use it during a server migration?

TTL tells caches how long they may reuse a record. Before a migration, lower the TTL well in advance and wait for the old TTL to expire, then change the record so caches pick up the new address quickly. Restore a longer TTL afterwards to reduce query load.

**Q:** Why does DNS mostly use UDP, and when does it use TCP?

Queries and answers are small, so one UDP datagram each way avoids a handshake and keeps lookups fast. TCP is used when a response is too large and comes back truncated, and for zone transfers.

**Q:** What is DNS cache poisoning and how is it prevented?

An attacker gets a resolver to cache a forged answer, sending users to the wrong address. Random query IDs and source ports make forging much harder, and DNSSEC lets resolvers verify signed records so forgeries are rejected.

**Q:** Which records are used for email?

MX records list the mail servers for a domain in priority order. TXT records hold SPF (which servers may send for the domain), DKIM public keys and the DMARC policy that tells receivers how to treat failures.

## Further reading

- [Cloudflare Learning Center: What is DNS?](https://www.cloudflare.com/learning/dns/what-is-dns/)
- [Domain Name System on Wikipedia](https://en.wikipedia.org/wiki/Domain_Name_System)
- [RFC 1035: Domain Names, Implementation and Specification](https://www.rfc-editor.org/rfc/rfc1035)
- [Root server information from root-servers.org](https://root-servers.org/)
