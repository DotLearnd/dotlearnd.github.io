---
title: Design a ride-hailing app
summary: A walkthrough of an Uber or Ola style system - streaming driver locations, geospatial indexes with geohash and H3, matching riders to drivers without double booking, trip state, pricing and real-time updates.
level: advanced
minutes: 15
---
A rider taps "Book", and within seconds a nearby driver accepts, both see each other moving on a map, and the fare is calculated at the end. Behind that are millions of moving points updating every few seconds, a search for "nearest available drivers" that must answer instantly, and a matching step that must never give one driver two rides. After this lesson you will be able to design each piece and explain the geospatial ideas interviewers expect.

## Step 1: Requirements

Functional:

- Drivers go online and share their location.
- Riders see nearby cars, request a ride with pickup and drop.
- The system matches a rider with a driver, who accepts or declines.
- Both see live locations during the trip; the fare is computed at the end; payment is charged.

Non-functional:

- Matching in a few seconds.
- Location updates handled at very high write rates.
- A driver must never be assigned two rides at once.
- Highly available; a city should not go dark because one server failed.

Estimates: say 5 million active drivers at peak, each sending a location every 4 seconds. That is 1.25 million location writes per second. This number shapes the design: the location store must be built for heavy writes and quick nearby searches, and it does not need to be a durable database.

## Step 2: High-level design

```flow
title: Ride-hailing services
Driver app -> Location service: lat, lng every 4 s
Location service -> Geo index: update driver cell
Rider app -> Ride service: request ride
Ride service -> Matching service: find driver
Matching service -> Geo index: nearby available drivers
Matching service -> Driver app: offer ride
Ride service -> Trip DB: trip record
Ride service -> Pricing service: estimate and final fare
note: Location updates are a high-volume stream; trips are low-volume, durable records.
```

Split by data shape:

- **Location service**: ephemeral, huge write volume, kept in memory.
- **Ride and trip service**: durable state machine for each trip, in a database.
- **Matching service**: reads from the geo index, coordinates offers.
- **Pricing, payments, notifications**: separate services.

## Step 3: Location updates

Drivers' apps send location over a persistent connection (WebSocket or a lightweight protocol) or HTTP every few seconds. The location service:

1. Validates and stores the latest position for each driver in memory (for example Redis), keyed by driver ID, with a short expiry so offline drivers fade out.
2. Updates the driver's entry in the **geo index** if they moved to a new cell.
3. Publishes the update to a stream (Kafka) for consumers: live trip tracking, analytics, ETA models, fraud checks.

Storing the full history of every point in a hot database is unnecessary. Write raw points to cheap storage through the stream for later analysis.

## Step 4: Finding nearby drivers

The naive query, "compute the distance from the rider to all 5 million drivers", is far too slow. We need a **spatial index** that narrows the search to the area around the rider.

### Geohash

Geohash divides the world into a grid and gives each cell a string. Each extra character splits a cell into 32 smaller ones. Nearby points usually share a prefix:

| Precision | Cell size (roughly) |
|---|---|
| 5 characters | 5 km × 5 km |
| 6 characters | 1.2 km × 0.6 km |
| 7 characters | 150 m × 150 m |

Store drivers by their 6-character geohash: `tdr1v9 → {driver 17, driver 902, ...}`. To find drivers near a rider, compute the rider's cell and look in it **plus its 8 neighbours**, because a driver 50 metres away might sit just across a cell border.

Redis has built-in geo commands (`GEOADD`, `GEOSEARCH`) based on the same idea, which is a fine answer for a first design.

### H3 and S2

Square cells have uneven neighbour distances: diagonal neighbours are further away than side neighbours. Uber's **H3** uses hexagons, where every neighbour is the same distance away, which makes "rings" around a point clean. Google's **S2** uses cells on a sphere. Mentioning either shows depth; the core idea is the same: map positions to cells, index by cell, search the cell and its neighbours.

### Quadtree

A quadtree recursively splits an area into four until each square holds at most N drivers. Dense downtown areas get small squares; empty countryside gets large ones. It adapts to density well but is harder to update with millions of moving points every few seconds, which is why cell-based schemes are more common for live driver locations.

### Search procedure

1. Compute the rider's cell.
2. Get available drivers in that cell and its neighbours.
3. If too few, expand by another ring.
4. Rank candidates by **estimated time of arrival** (using road routing and traffic, not straight-line distance), plus driver rating and acceptance rate.

## Step 5: Partitioning the geo index

One machine cannot take 1.25 million writes per second. Partition by geography: each **city or region** maps to its own set of shards, further split by cell. Riders and drivers in Bengaluru never touch Mumbai's shards. This also contains failures: one region's trouble does not affect others.

Busy cities may need finer splits by cell prefix. Watch for **hot cells** such as airports and stadiums at event end, and split those further.

## Step 6: Matching without double booking

The matching service takes the ranked candidates and offers the ride to the best one. Two riders nearby may want the same driver at the same moment. We must guarantee a driver gets at most one offer at a time.

Use an atomic **lock or status change** per driver:

```text
SET driver:17:lock ride:8812 NX PX 15000
```

`NX` means "only if not already set", so exactly one matcher wins the driver for 15 seconds. The winner sends the offer. If the driver declines or the lock expires without an answer, release the driver and try the next candidate.

```seq
title: Offering a ride
actors: Matcher, Lock store, Driver, Trip DB
Matcher -> Lock store: lock driver 17 for ride 8812 (if free)
Lock store --> Matcher: ok
Matcher -> Driver: offer ride 8812, 15 s to accept
Driver --> Matcher: accept
Matcher -> Trip DB: trip 8812 assigned to driver 17
note: A second matcher trying to lock driver 17 fails and moves to its next candidate.
```

Some systems offer to several drivers at once and take the first acceptance, cancelling the rest. It is faster but needs careful cancellation. Sequential offers with short timeouts are simpler to explain.

## Step 7: Trip state machine

A trip moves through clear states, stored durably in a database:

`requested → matched → driver_arriving → in_progress → completed` (or `cancelled` at several points).

Every transition is a conditional update ("set to in_progress only if currently driver_arriving"), so duplicate or late events cannot corrupt the trip. Each transition emits an event for notifications, billing and analytics. Trips are partitioned by trip ID or by city; they are low volume compared with locations.

## Step 8: Live tracking

During a trip the rider sees the driver's car move. The rider's app holds a WebSocket connection to a gateway. The location stream feeds a tracking service that pushes the driver's updates to the right rider connection. When connections land on different gateway servers, a pub/sub layer (Redis pub/sub or Kafka) routes each driver's updates to the gateway holding the rider's connection.

The app smooths the car's movement between updates so it glides rather than jumps.

## Step 9: Pricing and ETA

- **Upfront estimate**: routing service computes distance and duration with live traffic; pricing applies base fare, per-km, per-minute and any surge multiplier.
- **Surge**: computed per area (for example per H3 cell) from open requests versus available drivers over the last few minutes, updated every minute or so.
- **Final fare**: from the recorded trip path, usually reconciled with the upfront price.

## Step 10: Reliability

- If a location node fails, drivers re-send within seconds and the index rebuilds itself; it is ephemeral by design.
- Trip and payment data live in replicated, durable databases.
- Payments use idempotency keys so a retried charge never bills twice.
- Region-level isolation keeps an outage in one city from spreading.

## Interview questions

**Q:** How do you find the nearest drivers quickly?

Map driver locations to grid cells with geohash, H3 or S2, and index drivers by cell in memory. For a rider, search their cell and its neighbours, expand rings if needed, and rank candidates by road ETA rather than straight-line distance.

**Q:** Why search neighbouring cells as well?

A driver just across a cell border can be closer than drivers inside the rider's own cell. Checking the surrounding ring avoids missing them.

**Q:** How do you prevent a driver from being matched to two riders?

Take an atomic per-driver lock, such as a Redis SET with NX and an expiry, before sending an offer. Only one matcher can hold it; others move to their next candidate. Trip assignment is also a conditional update in the trip database.

**Q:** How do you handle 1 million location updates per second?

Keep only the latest position per driver in memory, partitioned by city and cell, and stream raw updates to Kafka for other consumers. Locations are ephemeral, so we avoid writing every point to a durable database on the hot path.

**Q:** Why are hexagons (H3) attractive for this problem?

Every neighbour of a hexagon is the same distance from its centre, so rings around a point are uniform. Square grids have farther diagonal neighbours, which complicates distance-based searches and area metrics like surge.

**Q:** How does the rider see the car move in real time?

The rider's app keeps a WebSocket open. Driver location updates flow through a stream to a tracking service, and a pub/sub layer routes them to whichever gateway holds that rider's connection.

## Further reading

- [H3: Uber's hexagonal hierarchical spatial index (Uber engineering blog)](https://www.uber.com/blog/h3/)
- [H3 documentation](https://h3geo.org/docs/)
- [Redis geospatial indexes](https://redis.io/docs/latest/develop/data-types/geospatial/)
