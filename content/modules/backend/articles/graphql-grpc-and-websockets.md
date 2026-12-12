---
title: Beyond REST - GraphQL, gRPC, WebSockets and webhooks
summary: The other ways services talk - GraphQL queries and the N+1 problem, gRPC with protocol buffers and streaming, WebSockets and server-sent events for real-time updates, webhooks for events between companies - and how to choose between them in a design round.
level: intermediate
minutes: 16
---
REST over HTTP and JSON is the default for public APIs, and the REST lesson covered it in depth. But in real systems you will meet several other styles: a mobile app fetching data through GraphQL, microservices calling each other with gRPC, a chat screen kept live over WebSockets, and a payment provider calling your server through a webhook. System design and backend interviews often ask "why would you use X here instead of REST?", and the honest answer is always about trade-offs. This lesson explains each style, shows what it looks like, and ends with a table to help you choose.

## GraphQL: the client asks for exactly what it needs

With REST, a mobile screen that shows a user, their last three orders and each order's restaurant might need several requests (`/users/7`, `/users/7/orders`, `/restaurants/…`), and each returns fields the screen does not use. **GraphQL** exposes one endpoint and a typed **schema**; the client sends a query describing the exact shape it wants.

```graphql
query {
  user(id: 7) {
    name
    orders(last: 3) {
      total
      restaurant { name }
    }
  }
}
```

The response mirrors the query:

```json
{ "data": { "user": { "name": "Asha", "orders": [
  { "total": 420, "restaurant": { "name": "Meghana Foods" } }
] } } }
```

**Strengths**

- No over-fetching or under-fetching; one round trip for a whole screen, which matters on slow mobile networks.
- A strongly typed schema that doubles as documentation and lets tools generate client code.
- Frontend teams can change what they fetch without waiting for new backend endpoints.

**Costs**

- **The N+1 problem:** a naive server resolves `restaurant` once per order, issuing one database query per row. The standard fix is batching with a **DataLoader**, which collects all restaurant ids requested in one tick and loads them in a single query.
- **HTTP caching is harder**, because everything is a POST to one URL; caching moves to the client (Apollo, Relay) or to persisted queries.
- **Expensive queries:** a client can ask for deeply nested data. Servers limit query depth and complexity and apply rate limits by cost.
- Errors often come back with HTTP 200 and an `errors` array, so monitoring must look inside responses.

## gRPC: fast, typed calls between services

**gRPC** is a remote procedure call framework from Google. You define services and messages in a **`.proto` file**, and tools generate client and server code in many languages.

```protobuf
syntax = "proto3";

service OrderService {
  rpc GetOrder (GetOrderRequest) returns (Order);
  rpc TrackOrder (GetOrderRequest) returns (stream OrderUpdate);   // server streaming
}

message GetOrderRequest { int64 id = 1; }
message Order { int64 id = 1; int64 total_paise = 2; string status = 3; }
message OrderUpdate { string status = 1; int64 at_unix = 2; }
```

**Strengths**

- **Protocol Buffers** are a compact binary format, much smaller and faster to parse than JSON.
- Runs over **HTTP/2**, with many calls multiplexed on one connection.
- **Streaming** in either direction or both: server streaming, client streaming, bidirectional.
- Strict contracts: field numbers make it safe to add fields without breaking old clients.
- Deadlines (timeouts) propagate across service calls.

**Costs**

- Browsers cannot call gRPC directly without a proxy (gRPC-Web), so it is mostly used **between backend services** and by mobile apps.
- Binary messages are not human-readable; you need tools to inspect traffic.

## WebSockets and server-sent events: pushing updates

HTTP is request-response: the client asks, the server answers. For chat, live order tracking, stock prices or multiplayer games, the server needs to **push**.

**Polling** (ask every few seconds) is simple but wasteful and slow to react. **Long polling** holds each request open until there is news, then the client immediately asks again. Two better options:

- **WebSockets:** after an HTTP "upgrade" handshake, the connection becomes a full-duplex channel; both sides send messages at any time. Good for chat, games and collaborative editing.
- **Server-sent events (SSE):** the server streams events one way over a normal HTTP response. Simpler, works through most proxies, reconnects automatically. Good for notifications, live feeds and streaming AI responses token by token.

```javascript
const ws = new WebSocket('wss://example.com/orders/42/live');
ws.onmessage = (e) => render(JSON.parse(e.data));
ws.onclose = () => setTimeout(reconnect, 1000);   // always plan to reconnect
```

Scaling notes interviewers like: each open connection uses server memory; a client connected to server A must still receive events published on server B, so servers share events through a **pub/sub** system (Redis, Kafka); load balancers need to support long-lived connections; and clients must reconnect and catch up on missed messages.

## Webhooks: other companies calling you

A **webhook** is an HTTP request a provider sends to your URL when something happens: a payment succeeded, a repository received a push, a form was submitted. It is the push model between organisations.

Handle webhooks carefully:

- **Verify the signature** the provider sends (usually an HMAC of the body with a shared secret), so attackers cannot fake events.
- **Respond quickly** (return 200 and process in a background job), or the provider times out and retries.
- **Be idempotent:** providers retry, so the same event can arrive twice. Store event ids and ignore repeats.
- **Do not trust order:** events can arrive out of sequence; check timestamps or re-fetch the current state from the provider's API.

## How to choose

| Need | Good fit |
|---|---|
| Public API for many unknown clients | REST (simple, cacheable, every tool supports it) |
| Mobile or web app with varied screens and many related entities | GraphQL |
| Internal service-to-service calls with high volume or streaming | gRPC |
| Two-way real-time interaction (chat, games, collaboration) | WebSockets |
| One-way live updates (notifications, progress, AI token streaming) | Server-sent events |
| Telling another company's system that something happened | Webhooks |

Mixing is normal: a company might expose REST publicly, use gRPC internally, GraphQL as a gateway for its apps, and WebSockets for live tracking.

## Interview questions

**Q:** What is the N+1 problem in GraphQL and how do you fix it?

Resolving a list field causes one query for the list and one more per item. Fix it by batching and caching loads per request with a DataLoader, so all items are fetched in one query.

**Q:** Why use gRPC between microservices instead of REST?

Smaller, faster binary messages, HTTP/2 multiplexing, built-in streaming, strict generated contracts across languages, and deadline propagation.

**Q:** WebSockets or server-sent events for a live delivery-tracking screen?

Server-sent events are enough if only the server sends updates; they are simpler and reconnect automatically. Use WebSockets if the client also needs to send frequent messages on the same channel.

**Q:** How do you safely handle a payment webhook?

Verify the signature, return 200 quickly and process asynchronously, store the event id to ignore duplicates, and confirm the current payment state with the provider's API before acting.

## Further reading

- [Learn GraphQL (graphql.org)](https://graphql.org/learn/) the official introduction to queries, schemas and execution
- [Introduction to gRPC (grpc.io)](https://grpc.io/docs/what-is-grpc/introduction/) services, protocol buffers and streaming
- [WebSocket API (MDN)](https://developer.mozilla.org/en-US/docs/Web/API/WebSockets_API) the browser API for two-way connections
