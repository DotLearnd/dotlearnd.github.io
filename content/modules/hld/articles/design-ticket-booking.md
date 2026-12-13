---
title: Design a ticket booking system
summary: A walkthrough of a BookMyShow or Ticketmaster style system - seat inventory, temporary holds with expiry, preventing double booking with locks or conditional updates, payment integration, and surviving a flash sale.
level: advanced
minutes: 14
---
A blockbuster's first-day shows open for booking, or concert tickets go on sale, and a million people try to grab a few thousand seats in the same minute. Each seat can be sold exactly once. People pick seats, then take a minute or two to pay, and many give up halfway. This lesson designs a system that never double-books, releases abandoned seats, and stays up during a flash sale.

## Step 1: Requirements

Functional:

- Browse events or shows by city, venue and date.
- View a seat map with live availability.
- Select seats and **hold** them while paying.
- Pay and receive a confirmed booking; cancel within rules.

Non-functional:

- **No double booking**, ever. This is the core correctness rule.
- Holds expire if payment does not complete, typically within 5 to 10 minutes.
- Handle huge spikes at sale start.
- Browsing can be slightly stale; booking must be exact.

Estimates: on a normal day, a ticketing site might handle a few hundred bookings per second at most. During a big release, 1 million users may arrive in minutes while only 50,000 seats exist. The challenge is contention on a small inventory, not raw data size.

## Step 2: Data model

```sql
CREATE TABLE shows (
  show_id     BIGINT PRIMARY KEY,
  movie_id    BIGINT,
  screen_id   BIGINT,
  starts_at   TIMESTAMPTZ
);

CREATE TABLE show_seats (
  show_id     BIGINT,
  seat_id     TEXT,          -- e.g. 'F12'
  status      TEXT,          -- available | held | booked
  hold_id     BIGINT,
  held_until  TIMESTAMPTZ,
  booking_id  BIGINT,
  version     INT,
  PRIMARY KEY (show_id, seat_id)
);
```

One row per seat per show. A 300-seat screen with 5 shows a day is 1,500 rows per screen per day, which is tiny. Browsing data (movies, theatres, show times) is read-heavy and cached; seat rows are the contended part.

## Step 3: The booking flow

```seq
title: Hold, pay, confirm
actors: User, Booking service, Seat DB, Payment
User -> Booking service: hold F12, F13 for show 77
Booking service -> Seat DB: mark held if available (one transaction)
Seat DB --> Booking service: both held until 10:07
Booking service --> User: pay within 7 minutes
User -> Payment: pay
Payment -> Booking service: payment succeeded (hold 501)
Booking service -> Seat DB: mark booked if still held by hold 501
Booking service --> User: booking confirmed
```

Two phases:

1. **Hold**: reserve seats for a short time. Cheap and reversible.
2. **Confirm**: after payment succeeds, convert the hold to a booking.

## Step 4: Preventing double booking

Two users click F12 at the same moment. Both see it as available. Only one may get it.

### Option A: conditional update (optimistic)

```sql
UPDATE show_seats
SET status = 'held', hold_id = 501, held_until = now() + interval '7 minutes'
WHERE show_id = 77 AND seat_id IN ('F12', 'F13')
  AND (status = 'available' OR (status = 'held' AND held_until < now()));
```

Check the number of rows updated. If it is 2, the user has both seats. If it is less, someone else got one: roll back the transaction and tell the user. The database guarantees that only one of two concurrent updates can change a row from available to held.

Selecting several seats is all-or-nothing: wrap it in a transaction so the user never ends up with only one seat of a pair.

### Option B: row locks (pessimistic)

`SELECT ... FOR UPDATE` locks the seat rows, checks them, then updates. Correct, but locks are held for the transaction's duration and can queue up under heavy contention. Keep these transactions very short.

### Option C: a distributed lock in Redis

`SET seat:77:F12 hold501 NX EX 420` takes a lock that expires in 7 minutes. Fast and offloads contention from the database. But the database must remain the source of truth: confirm the booking with a conditional update there, so a Redis failure cannot cause a double sale.

In interviews, the conditional update or row lock in the database is the safest core answer; mention Redis for extra speed during flash sales.

> **Common mistake:** Holding seats only in application memory or relying on a read-then-write check ("SELECT available, then UPDATE"). Two servers can both read "available" before either writes.

## Step 5: Hold expiry

Users abandon checkouts all the time. Expired holds must free seats.

- **Lazy expiry**: treat a held seat with `held_until < now()` as available in queries, as in the update above. Correct even if nothing cleans up.
- **Active cleanup**: a background job releases expired holds every few seconds, so the seat map looks right and analytics stay clean.
- **Payment arriving after expiry**: confirmation must check that the hold is still valid (`status = 'held' AND hold_id = 501`). If it expired and someone else took the seat, refund the payment automatically and tell the user. Keep the payment window a bit shorter than the hold to make this rare.

## Step 6: Payments

Integrate as in the payment system lesson:

- Create the payment with an **idempotency key** tied to the hold.
- Confirm the booking from the payment webhook or callback, idempotently.
- If confirmation fails after payment succeeds, retry; if the seat is truly gone, refund.

A booking is only final after both the payment succeeded and the seat update committed.

## Step 7: The seat map

The seat map is read far more often than seats are booked. Thousands of people may be staring at the same show.

- Serve seat availability from a **cache** (Redis), updated whenever seats change, rather than querying the database for every viewer.
- Push updates over WebSockets or refresh every few seconds so grey seats appear quickly.
- Accept that the map can be a second or two stale. The hold step is the real check; if a seat was just taken, tell the user and refresh the map.

## Step 8: Surviving a flash sale

When 1 million users arrive for 50,000 seats, the system must protect itself and treat people fairly.

```flow
title: Flash sale with a virtual waiting room
Users -> CDN: static event page
Users -> Waiting room: join queue
Waiting room -> Users: your turn (signed token)
Users -> Booking service: hold seats (token required)
Booking service -> Seat DB: conditional updates
note: Only as many users as the booking service can handle are let in at a time.
```

- **Virtual waiting room**: users join a queue and are admitted in batches at a rate the booking service can handle. Admitted users carry a signed, short-lived token. This turns a stampede into an orderly flow and feels fairer than random errors.
- **Static content on the CDN**: event pages, images and scripts never hit your servers.
- **Rate limits** per user and IP, and bot detection, to stop scalpers' scripts.
- **Limit seats per user**, for example 6 per booking.
- **Pre-scale** servers and warm caches before the sale starts; you know the start time.
- **Partition by show**: each show's seats are independent, so seat data can be spread across database shards by show ID, and one hot show does not slow others.

## Step 9: Other features

- **Cancellation**: mark the booking cancelled, return the seat to available, refund per policy. All in one transaction plus a payment refund.
- **Notifications**: confirmation email and SMS through a notification service.
- **Search and browse**: movies and shows in a search index and cache, kept in sync from the main database.

## Interview questions

**Q:** How do you guarantee a seat is never sold twice?

Make the database the source of truth and change seat status with a conditional update, only if the seat is available, or under a row lock, inside a transaction. Check the affected row count; if it is lower than expected, someone else got the seat first.

**Q:** Why hold seats instead of booking immediately?

Payment takes time and often fails or is abandoned. A short hold with an expiry reserves the seats for the paying user without locking them forever, and expired holds return to stock automatically.

**Q:** What happens if payment completes after the hold expired?

Confirmation checks that the hold is still valid. If the seat went to someone else, the payment is refunded automatically and the user is told. Making the payment window shorter than the hold keeps this rare.

**Q:** How do you handle a million users at sale start?

Use a virtual waiting room that admits users at a controlled rate with signed tokens, serve static pages from the CDN, rate limit and block bots, cap seats per user, pre-scale ahead of the known start time, and partition seat data by show.

**Q:** Would you use Redis locks for seats?

Redis locks with NX and an expiry are fast and help absorb flash-sale contention, but I would still confirm in the database with a conditional update so a Redis failure cannot cause double booking.

**Q:** Why is the seat map allowed to be stale?

Viewing is far more frequent than booking, so caching availability keeps load manageable. Correctness is enforced at hold time, so a slightly stale map only means a user occasionally sees a seat that was just taken.

## Further reading

- [PostgreSQL explicit locking (SELECT FOR UPDATE)](https://www.postgresql.org/docs/current/explicit-locking.html)
- [PostgreSQL transaction isolation](https://www.postgresql.org/docs/current/transaction-iso.html)
- [Redis SET command, including NX and expiry options](https://redis.io/docs/latest/commands/set/)
