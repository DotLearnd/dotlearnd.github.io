---
title: Load balancers and API gateways
summary: How traffic gets spread across many servers, the difference between layer 4 and layer 7 balancing, the common algorithms, health checks, and what an API gateway adds on top.
level: intermediate
minutes: 13
---
Every design with more than one server needs something in front that decides which server handles each request. That something is a load balancer, and in most modern systems an API gateway sits beside or in front of it. After this lesson you will be able to place both in a diagram, choose a balancing algorithm, explain health checks and sticky sessions, and say what belongs in a gateway and what does not.

## The problem a load balancer solves

Picture one app server handling 2,000 requests per second at 70 percent CPU. Traffic doubles. You add a second server, but clients only know one address. Something has to accept every request on one address and hand it to a server that is alive and not overloaded.

A load balancer does three jobs:

1. **Spreads load** so no single server is overwhelmed.
2. **Hides failures**: if a server dies, it stops sending traffic there.
3. **Gives one stable address** so you can add, remove and replace servers without clients noticing.

```flow
title: A load balancer in front of three app servers
Client -> DNS: api.example.com?
DNS -> Client: 203.0.113.10 (the load balancer)
Client -> Load balancer: GET /orders/7
Load balancer -> App server 2: forward (least busy)
App server 2 -> Load balancer: 200 OK
Load balancer -> Client: 200 OK
note: The client never learns which app server answered.
```

## Layer 4 and layer 7

Load balancers work at one of two levels of the network stack.

| | Layer 4 (transport) | Layer 7 (application) |
|---|---|---|
| Sees | IP addresses and ports | Full HTTP request: path, headers, cookies |
| Can route by | Connection only | URL, host, header, cookie, method |
| Speed | Very fast, little CPU | Slower, must parse each request |
| TLS | Usually passes it through | Usually ends TLS itself |
| Examples | AWS NLB, LVS, HAProxy in TCP mode | AWS ALB, Nginx, Envoy, HAProxy in HTTP mode |

A layer 4 balancer picks a server when a TCP connection opens and sends every packet of that connection there. It cannot tell `/images` from `/checkout`. A layer 7 balancer reads each HTTP request, so it can send `/api/*` to API servers and `/static/*` to a cache, retry a failed request on another server, or add a header.

In an interview, say "a layer 7 load balancer" for web traffic unless you need raw speed or non-HTTP protocols, such as a game server over UDP.

## Balancing algorithms

How does the balancer choose a server? Start with the simplest and see where each breaks.

**Round robin** sends request 1 to server A, 2 to B, 3 to C, then back to A. It is fair when every request costs the same and every server is the same size. It goes wrong when one request takes 5 seconds and another 5 milliseconds.

**Weighted round robin** gives a bigger server a bigger share. A server with weight 2 gets twice as many requests as one with weight 1. Useful during a migration to larger machines.

**Least connections** sends the request to the server with the fewest open connections. Slow requests keep their connection open, so a server stuck on slow work naturally gets less new work. This is a strong default for mixed workloads.

**Least response time** picks the server that has been answering fastest. It adapts to a server that is slow because of a noisy neighbour or a long garbage collection pause.

**Hash-based** routing hashes something stable, such as the client IP or a user ID, to pick a server. The same user always lands on the same server, which helps when servers keep a local cache per user. Use consistent hashing so adding a server moves only a small share of users.

**Power of two choices** picks two servers at random and sends the request to the less busy one. It gets close to least connections with very little coordination, which matters when there are many balancer nodes that cannot share exact counts.

> **Tip:** If asked which algorithm to use, say least connections for general web traffic and consistent hashing when you need affinity, and give the reason.

## Health checks

A balancer must know which servers are alive. Two kinds of check work together:

- **Active checks**: every few seconds the balancer calls a health endpoint, such as `GET /healthz`. After, say, three failures in a row it marks the server down; after two successes it brings it back.
- **Passive checks**: the balancer watches real traffic. If a server returns many 5xx errors or times out, it is pulled out even before the next active check.

A good health endpoint checks that the process can do its job, for example that it can reach its database connection pool, but stays cheap. A health check that runs a heavy query on every server every 2 seconds can itself cause an outage.

> **Common mistake:** Making the health check depend on a shared downstream service. If the database blips, every server fails its check at once and the balancer has nowhere to send traffic. Keep "am I alive" separate from "is everything I depend on alive".

## Sticky sessions and why to avoid them

If a server keeps a user's session in memory, the user must keep returning to that server. Balancers support this with **sticky sessions**, usually a cookie that names the server.

Sticky sessions cause three problems. Load becomes uneven, because a few heavy users can pin one server. When a server dies, its users lose their sessions. And you cannot freely scale down, because removing a server logs people out.

The better design is **stateless servers**: keep session data in a shared store such as Redis, or in a signed token like a JWT that the client sends each time. Then any server can handle any request and the balancer is free to use any algorithm. Stateless app servers are the default answer in system design rounds.

## Is the load balancer a single point of failure?

One balancer in front of ten servers just moves the weak spot. Real setups remove it in layers:

- Run balancers in **pairs or groups**, with a floating IP that moves to the standby if the active one fails, or with all of them active behind DNS.
- Cloud balancers like AWS ALB are already spread across several machines and zones.
- For global traffic, use **DNS-based or anycast routing** to send each user to the nearest region, where a regional balancer takes over.

```flow
title: Global traffic to regional balancers
User in Mumbai -> GeoDNS: api.example.com?
GeoDNS -> User in Mumbai: Mumbai region address
User in Mumbai -> Mumbai balancer -> Mumbai app servers
note: A user in Frankfurt gets the Frankfurt region's address instead.
```

## What an API gateway adds

A load balancer answers "which server?". An API gateway answers "should this request go through at all, and to which service?". In a system with many microservices, clients should not need to know every service's address. The gateway is the single front door.

Typical gateway jobs:

| Job | Example |
|---|---|
| Routing | `/users/*` to the user service, `/orders/*` to the order service |
| Authentication | Check the JWT or API key once, pass the user ID downstream |
| Rate limiting | 100 requests per minute per API key |
| Request shaping | Add a request ID, strip internal headers, convert protocols |
| Aggregation | One call from a mobile app fans out to three services and returns one response |
| Observability | Log, measure and trace every request in one place |

```flow
title: API gateway in front of microservices
Mobile app -> API gateway: GET /home (JWT)
API gateway -> Auth check: token valid?
API gateway -> User service: profile
API gateway -> Order service: recent orders
API gateway -> Mobile app: combined response
note: Each service sits behind its own internal load balancer.
```

Examples include Kong, AWS API Gateway, Apigee, and Envoy-based gateways.

### Keep the gateway thin

The gateway is on every request path, so it must be fast and reliable. Business logic does not belong there. "Apply a 10 percent discount for premium users" goes in the order service, not the gateway. A gateway that knows too much becomes a bottleneck every team must change, which defeats the point of separate services.

A related pattern is **backend for frontend (BFF)**: one small gateway per client type, such as one for mobile and one for web, each shaping responses for its own screens.

## Putting it in a design

When you draw a design in an interview, a solid default is:

1. DNS sends users to the nearest region.
2. A CDN serves static files.
3. A layer 7 load balancer or gateway ends TLS, authenticates, rate limits and routes.
4. Stateless app servers in an auto-scaling group sit behind it.
5. State lives in caches, databases and queues behind the app tier.

Say the reasons as you draw: stateless servers so the balancer can use any server, health checks so failures are hidden, and a gateway so cross-cutting concerns are handled once.

## Interview questions

**Q:** What is the difference between a layer 4 and a layer 7 load balancer?

A layer 4 balancer routes TCP or UDP connections using only IPs and ports, so it is fast but cannot see the request. A layer 7 balancer parses HTTP, so it can route by path, header or cookie, end TLS and retry requests. For web APIs I would use layer 7; for very high throughput or non-HTTP traffic, layer 4.

**Q:** Which balancing algorithm would you choose and why?

Least connections is a good default because slow requests keep connections open, so busy servers get less new work automatically. If servers keep per-user caches, I would use consistent hashing on the user ID so each user returns to the same server and only a small share moves when servers change.

**Q:** Why are sticky sessions a problem?

They make load uneven, lose sessions when a server dies, and make scaling down disruptive. Moving session state to Redis or a signed token makes servers stateless, so any server can handle any request.

**Q:** How do you stop the load balancer from being a single point of failure?

Run several balancer nodes, active-active behind DNS or active-passive with a floating IP, across availability zones. Managed cloud balancers already do this. For multiple regions, GeoDNS or anycast spreads users across regional balancers.

**Q:** What is the difference between an API gateway and a load balancer?

A load balancer spreads requests across copies of one service. A gateway is the front door to many services: it routes by path, authenticates, rate limits and can combine calls. In practice a gateway often sits in front, and each service has its own internal load balancer.

**Q:** What should not go in an API gateway?

Business logic. The gateway is on every request and shared by every team, so it should only handle cross-cutting concerns such as auth, rate limits, routing and logging. Rules like pricing or discounts belong in the owning service.

## Further reading

- [NGINX HTTP load balancing guide](https://docs.nginx.com/nginx/admin-guide/load-balancer/http-load-balancer/)
- [What is Elastic Load Balancing? (AWS docs)](https://docs.aws.amazon.com/elasticloadbalancing/latest/userguide/what-is-load-balancing.html)
- [The System Design Primer (GitHub)](https://github.com/donnemartin/system-design-primer)
