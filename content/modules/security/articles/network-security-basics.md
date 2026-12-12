---
title: Network security basics
summary: How networks are attacked and defended - firewalls and security groups, network segmentation and zero trust, TLS and what it actually protects, VPNs and bastion hosts, DDoS attacks and mitigation, and the common attacks (spoofing, man-in-the-middle, port scanning) interviewers ask about.
level: beginner
minutes: 16
---
Application security gets the headlines, but many breaches start with a network mistake: a database port open to the internet, a flat network where one compromised laptop can reach every server, or an admin panel without TLS. Security, SRE and backend interviews expect you to explain how traffic is filtered, how networks are split up, what TLS really guarantees and how services survive a flood of traffic. This lesson gives you that vocabulary and the reasoning behind it.

## The layered view

Defence in depth means no single control is trusted to stop everything. For a typical web service the layers are:

1. **Edge:** DNS, a CDN or DDoS protection service, and a web application firewall (WAF).
2. **Perimeter:** firewalls or cloud security groups that allow only expected ports.
3. **Segmentation:** separate subnets or networks for public, application and data tiers.
4. **Host:** a host firewall, patched OS, minimal open services.
5. **Application:** authentication, authorisation, input validation.
6. **Data:** encryption at rest and in transit, access logging.

An attacker who gets past one layer should still face the next.

## Firewalls and security groups

A **firewall** allows or blocks traffic using rules on source, destination, port and protocol.

- **Stateless** (packet filter): judges each packet alone. Fast, but you must write rules for return traffic too.
- **Stateful:** tracks connections, so replies to an allowed outbound connection are let back in automatically. Cloud security groups are stateful.
- **Next-generation / application-aware:** inspects layer 7 content, such as HTTP paths or known malware signatures.

Rules should **default deny**: block everything, then allow only what is needed. A good set of rules for a three-tier app:

```text
Load balancer SG:  allow 443 from 0.0.0.0/0
App SG:            allow 8080 only from Load balancer SG
Database SG:       allow 5432 only from App SG
Admin access:      allow 22 only from the bastion or VPN range
Everything else:   deny
```

Referencing other security groups instead of IP ranges keeps rules correct as instances come and go. The most common real-world finding is a database or Redis port open to `0.0.0.0/0`.

A **WAF** sits in front of web apps and blocks known attack patterns such as SQL injection strings or bot traffic. It helps, but it is not a replacement for fixing the code.

## Segmentation and zero trust

In a **flat network**, every machine can reach every other machine. Once an attacker lands anywhere, **lateral movement** is easy. **Segmentation** splits the network into zones (public subnet, private app subnet, isolated data subnet) with firewalls between them. In Kubernetes, **NetworkPolicies** do the same between Pods.

**Zero trust** goes further: being inside the network grants nothing. Every request is authenticated and authorised, devices are checked, and access is given per application rather than per network. Practical pieces include single sign-on with MFA in front of internal tools, mutual TLS (mTLS) between services, and short-lived credentials. The phrase to remember: "never trust, always verify".

## TLS: what it protects and what it does not

**TLS** (the S in HTTPS) gives three guarantees:

- **Confidentiality:** traffic is encrypted, so eavesdroppers on the Wi-Fi or ISP cannot read it.
- **Integrity:** tampering is detected.
- **Authentication of the server:** the certificate, signed by a trusted certificate authority, proves you are talking to the real domain.

The handshake in short:

```seq
title: TLS 1.3 handshake (simplified)
actors: Client, Server
Client -> Server: ClientHello (supported ciphers, key share)
Server -> Client: ServerHello, certificate, key share, Finished
note: both sides now derive the same session keys
Client -> Server: Finished, then encrypted HTTP request
Server -> Client: encrypted HTTP response
```

TLS does **not** protect against a compromised server, a malicious site with a valid certificate (phishing domains get certificates too), or anything after decryption. Good practice: TLS 1.2 or 1.3 only, automatic certificate renewal (for example with Let's Encrypt), **HSTS** so browsers refuse plain HTTP, and TLS on internal traffic as well, not just at the edge.

With **mutual TLS**, the client also presents a certificate, so the server knows which service is calling. Service meshes use mTLS to identify and encrypt service-to-service calls.

## Remote access: VPNs and bastions

Admin ports such as SSH (22) and RDP (3389) should never face the internet. Options:

- A **VPN** puts the engineer's device on the private network, encrypted.
- A **bastion host** (jump box) is the single hardened machine reachable from outside; engineers hop from it to private servers, and every session is logged.
- **Identity-aware proxies** and cloud session managers grant short sessions after SSO and MFA, with no open inbound port at all. This is the modern zero-trust choice.

## DDoS attacks and mitigation

A **denial-of-service** attack tries to make a service unavailable; a **distributed** one (DDoS) uses thousands of machines, often a botnet. Three families:

| Type | Example | Defence |
|---|---|---|
| Volumetric (layer 3/4) | UDP floods, DNS or NTP amplification | Absorb at a large network edge or scrubbing service; anycast spreads load |
| Protocol | SYN flood exhausting connection tables | SYN cookies, stateful edge protection |
| Application (layer 7) | Floods of expensive HTTP requests like search | Rate limiting, caching, WAF rules, bot challenges, autoscaling |

**Amplification** attacks send small requests with a spoofed source address to open servers that reply with large responses, so the victim gets flooded with replies. Rate limiting per IP or per API key, caching and a CDN in front of the origin are the everyday defences you can design into a system.

## Common network attacks

- **IP spoofing:** forging the source address. Works for floods, not for TCP sessions needing replies. Defended by ingress filtering at ISPs.
- **Man-in-the-middle (MITM):** an attacker relays and can alter traffic, for example on public Wi-Fi or by ARP spoofing on a LAN. TLS with proper certificate checking defeats it, which is why disabling certificate verification in code is so dangerous.
- **DNS spoofing / cache poisoning:** returning fake DNS answers. Mitigated by DNSSEC and by TLS, since the attacker cannot present a valid certificate.
- **Port scanning:** tools like nmap find open ports and services. Not an attack by itself but the first step of one; keep exposed ports minimal and monitor for scans.
- **Sniffing:** reading unencrypted traffic. Encrypt everything.

## Monitoring the network

Prevention fails sometimes, so you also need to detect. Collect **flow logs** (who talked to whom, on which port), firewall and WAF logs, and DNS query logs. An **IDS** (intrusion detection system) alerts on suspicious patterns; an **IPS** also blocks them. Alerts worth having: outbound traffic to unusual countries, a database talking to the internet, and spikes in denied connections.

## Interview questions

**Q:** What is the difference between a stateful and a stateless firewall?

A stateless firewall judges each packet by its rules alone; a stateful one tracks connections and automatically allows replies to permitted traffic.

**Q:** How would you lock down network access for a web app with a database?

Default deny. Public traffic only to the load balancer on 443, app servers only from the load balancer, the database only from the app tier, and admin access through a bastion, VPN or identity-aware proxy.

**Q:** What does TLS protect against and what does it not?

It protects confidentiality, integrity and server identity in transit. It does not protect a compromised server, stop phishing sites with valid certificates or secure data after decryption.

**Q:** What is zero trust?

No implicit trust from network location: every request is authenticated and authorised per application, using strong identity, device checks and least privilege.

**Q:** How do you defend against a layer 7 DDoS attack?

Rate limiting, caching and a CDN in front of the origin, WAF rules and bot challenges, and autoscaling with sensible limits so cost does not explode.

## Further reading

- [What is a firewall? (Cloudflare Learning Center)](https://www.cloudflare.com/learning/security/what-is-a-firewall/) clear explanation of firewall types
- [What is a DDoS attack? (Cloudflare Learning Center)](https://www.cloudflare.com/learning/ddos/what-is-a-ddos-attack/) attack types and how mitigation works
