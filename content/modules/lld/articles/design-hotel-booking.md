---
title: Design a hotel booking system
summary: Design a hotel reservation system around date ranges: search free rooms by type, book without double booking, price stays with pluggable rules, and handle holds, cancellations and check-in.
level: intermediate
minutes: 15
---
A hotel booking system is a scheduling problem in disguise. Every rule comes down to one question: does this stay overlap another stay on the same room? Interviewers want to see that you get the overlap test right, keep room types separate from rooms, stop two guests getting the same room, and keep pricing rules out of the booking code. After this article you can lay out the classes, write search and booking in four languages, and handle the follow-ups.

## Step 1: Clarify requirements

- *Who uses it?* Guests search and book; front desk staff check guests in and out; managers set prices.
- *What is booked?* A guest books a **room type** (Deluxe King) for a date range. A specific room number is usually assigned at check-in.
- *Dates?* Check-in date and check-out date, with the check-out day free for the next guest.
- *Payment?* A hold while the guest pays, then a confirmed booking. Cancellation rules depend on the rate.
- *One hotel or many?* Start with one; mention a chain as an extension.

**Non-functional:** never sell the same room for the same night twice; search must be fast for the common "next few weeks" query.

## Step 2: Entities

| Entity | Responsibility |
|---|---|
| `Hotel` | Rooms, room types and the booking service |
| `RoomType` | Name, capacity, base nightly rate, amenities |
| `Room` | Number, floor, type, status (clean, needs cleaning, out of order) |
| `Guest` | Name and contact details |
| `Booking` | Guest, room type, assigned room, check-in, check-out, total price, status |
| `DateRange` | Check-in and check-out, with an `overlaps` test |
| `PricingRule` (interface) | Adjusts the price: weekend rate, long-stay discount, seasonal rate |
| `BookingService` | Search, hold, confirm, cancel, check in, check out |

## Step 3: The overlap test

Treat a stay as a half-open range `[checkIn, checkOut)`: the guest sleeps on every night from check-in up to, but not including, check-out. Two stays on the same room clash exactly when

```text
a.checkIn < b.checkOut  AND  b.checkIn < a.checkOut
```

With half-open ranges, a guest leaving on the 12th and another arriving on the 12th do not clash, which matches how hotels work. Getting this condition wrong (using `<=`, or checking only whether one endpoint falls inside the other) is the most common bug in this question.

## Step 4: Booking lifecycle

```flow
title: Booking states
Searching -> Held: guest picks a room type
Held -> Confirmed: payment succeeds
Held -> Expired: payment not done in 10 minutes
Confirmed -> Checked in: guest arrives, room assigned
Confirmed -> Cancelled: guest cancels
Checked in -> Checked out: guest leaves
note: A held booking blocks the room like a confirmed one, so two guests cannot pay for the same last room.
```

A **hold** is the trick for payments. The guest gets a booking in `HELD` state with an expiry time. It counts as taken in searches, so nobody else can grab the room while they type card details. If payment fails or times out, a background job expires the hold and the room is free again.

## Step 5: Key code

The example books specific rooms to keep it short; booking by room type works the same way with a count check per type.

```python
from dataclasses import dataclass, field
from datetime import date, timedelta
import threading

@dataclass(frozen=True)
class DateRange:
    check_in: date
    check_out: date
    def overlaps(self, other):
        return self.check_in < other.check_out and other.check_in < self.check_out
    def nights(self):
        d = self.check_in
        while d < self.check_out:
            yield d
            d += timedelta(days=1)

@dataclass
class RoomType:
    name: str
    base_rate: int

@dataclass
class Room:
    number: str
    type: RoomType
    bookings: list = field(default_factory=list)

class WeekendRule:
    def apply(self, night, price):
        return price * 125 // 100 if night.weekday() >= 5 else price

class LongStayRule:
    def apply_total(self, nights, total):
        return total * 90 // 100 if nights >= 7 else total

class BookingService:
    def __init__(self, rooms, nightly_rules, total_rules):
        self.rooms, self.nightly, self.totals = rooms, nightly_rules, total_rules
        self.lock = threading.Lock()

    def available(self, type_name, stay):
        return [r for r in self.rooms if r.type.name == type_name
                and not any(b.overlaps(stay) for b in r.bookings)]

    def price(self, room_type, stay):
        total, n = 0, 0
        for night in stay.nights():
            p = room_type.base_rate
            for rule in self.nightly:
                p = rule.apply(night, p)
            total, n = total + p, n + 1
        for rule in self.totals:
            total = rule.apply_total(n, total)
        return total

    def book(self, type_name, stay):
        with self.lock:                      # check and insert together
            free = self.available(type_name, stay)
            if not free:
                return None
            room = free[0]
            room.bookings.append(stay)
            return room.number, self.price(room.type, stay)

deluxe = RoomType("Deluxe", 4000)
svc = BookingService([Room("101", deluxe), Room("102", deluxe)], [WeekendRule()], [LongStayRule()])
stay = DateRange(date(2026, 3, 6), date(2026, 3, 9))       # Fri, Sat, Sun nights
print(svc.book("Deluxe", stay))                             # ('101', 14000)
print(svc.book("Deluxe", stay))                             # ('102', 14000)
print(svc.book("Deluxe", DateRange(date(2026, 3, 8), date(2026, 3, 10))))   # None: both taken on the 8th
print(svc.book("Deluxe", DateRange(date(2026, 3, 9), date(2026, 3, 16))))   # ('101', 27000) checks in on checkout day
```

```cpp
#include <ctime>
#include <iostream>
#include <memory>
#include <mutex>
#include <optional>
#include <string>
#include <vector>
using namespace std;

// Days are counted from a fixed Monday (day 0) to keep dates simple.
struct DateRange {
    int checkIn, checkOut;
    bool overlaps(const DateRange& o) const { return checkIn < o.checkOut && o.checkIn < checkOut; }
};

struct RoomType { string name; int baseRate; };
struct Room { string number; const RoomType* type; vector<DateRange> bookings; };

struct NightlyRule { virtual ~NightlyRule() = default; virtual int apply(int day, int price) const = 0; };
struct WeekendRule : NightlyRule {
    int apply(int day, int price) const override { return day % 7 >= 5 ? price * 125 / 100 : price; }
};
struct TotalRule { virtual ~TotalRule() = default; virtual int apply(int nights, int total) const = 0; };
struct LongStayRule : TotalRule {
    int apply(int nights, int total) const override { return nights >= 7 ? total * 90 / 100 : total; }
};

class BookingService {
    vector<Room> rooms;
    vector<unique_ptr<NightlyRule>> nightly;
    vector<unique_ptr<TotalRule>> totals;
    mutex m;
    int price(const RoomType& t, const DateRange& s) const {
        int total = 0;
        for (int d = s.checkIn; d < s.checkOut; ++d) {
            int p = t.baseRate;
            for (auto& r : nightly) p = r->apply(d, p);
            total += p;
        }
        for (auto& r : totals) total = r->apply(s.checkOut - s.checkIn, total);
        return total;
    }
public:
    BookingService(vector<Room> r) : rooms(std::move(r)) {
        nightly.push_back(make_unique<WeekendRule>());
        totals.push_back(make_unique<LongStayRule>());
    }
    optional<pair<string, int>> book(const string& type, const DateRange& stay) {
        lock_guard<mutex> g(m);                     // check and insert together
        for (Room& room : rooms) {
            if (room.type->name != type) continue;
            bool clash = false;
            for (auto& b : room.bookings) clash = clash || b.overlaps(stay);
            if (clash) continue;
            room.bookings.push_back(stay);
            return make_pair(room.number, price(*room.type, stay));
        }
        return nullopt;
    }
};

void show(const optional<pair<string, int>>& r) {
    if (r) cout << r->first << " " << r->second << "\n"; else cout << "none free\n";
}

int main() {
    RoomType deluxe{"Deluxe", 4000};
    BookingService svc({Room{"101", &deluxe, {}}, Room{"102", &deluxe, {}}});
    DateRange stay{4, 7};          // Fri, Sat, Sun nights
    show(svc.book("Deluxe", stay));          // 101 14000
    show(svc.book("Deluxe", stay));          // 102 14000
    show(svc.book("Deluxe", {6, 8}));        // none free
    show(svc.book("Deluxe", {7, 14}));       // 101 27000
}
```

```java
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.*;

record DateRange(LocalDate checkIn, LocalDate checkOut) {
    boolean overlaps(DateRange o) { return checkIn.isBefore(o.checkOut) && o.checkIn.isBefore(checkOut); }
    List<LocalDate> nights() { return checkIn.datesUntil(checkOut).toList(); }
}

record RoomType(String name, int baseRate) {}

class Room {
    final String number; final RoomType type;
    final List<DateRange> bookings = new ArrayList<>();
    Room(String number, RoomType type) { this.number = number; this.type = type; }
}

interface NightlyRule { int apply(LocalDate night, int price); }
interface TotalRule { int apply(int nights, int total); }

public class BookingService {
    private final List<Room> rooms;
    private final List<NightlyRule> nightly = List.of(
        (night, p) -> night.getDayOfWeek().compareTo(DayOfWeek.SATURDAY) >= 0 ? p * 125 / 100 : p);
    private final List<TotalRule> totals = List.of(
        (n, t) -> n >= 7 ? t * 90 / 100 : t);

    BookingService(List<Room> rooms) { this.rooms = rooms; }

    int price(RoomType type, DateRange stay) {
        int total = 0;
        for (LocalDate night : stay.nights()) {
            int p = type.baseRate();
            for (NightlyRule r : nightly) p = r.apply(night, p);
            total += p;
        }
        for (TotalRule r : totals) total = r.apply(stay.nights().size(), total);
        return total;
    }

    synchronized Optional<String> book(String type, DateRange stay) {   // check and insert together
        for (Room room : rooms) {
            if (!room.type.name().equals(type)) continue;
            if (room.bookings.stream().anyMatch(b -> b.overlaps(stay))) continue;
            room.bookings.add(stay);
            return Optional.of(room.number + " " + price(room.type, stay));
        }
        return Optional.empty();
    }

    public static void main(String[] args) {
        RoomType deluxe = new RoomType("Deluxe", 4000);
        BookingService svc = new BookingService(List.of(new Room("101", deluxe), new Room("102", deluxe)));
        DateRange stay = new DateRange(LocalDate.of(2026, 3, 6), LocalDate.of(2026, 3, 9));
        System.out.println(svc.book("Deluxe", stay));
        System.out.println(svc.book("Deluxe", stay));
        System.out.println(svc.book("Deluxe", new DateRange(LocalDate.of(2026, 3, 8), LocalDate.of(2026, 3, 10))));
        System.out.println(svc.book("Deluxe", new DateRange(LocalDate.of(2026, 3, 9), LocalDate.of(2026, 3, 16))));
    }
}
```

```javascript
const DAY = 86400000;
const d = (y, m, day) => new Date(Date.UTC(y, m - 1, day));

class DateRange {
  constructor(checkIn, checkOut) { this.checkIn = checkIn; this.checkOut = checkOut; }
  overlaps(o) { return this.checkIn < o.checkOut && o.checkIn < this.checkOut; }
  *nights() { for (let t = this.checkIn.getTime(); t < this.checkOut.getTime(); t += DAY) yield new Date(t); }
}

const weekendRule = (night, p) => ([0, 6].includes(night.getUTCDay()) ? Math.floor(p * 125 / 100) : p);
const longStayRule = (n, total) => (n >= 7 ? Math.floor(total * 90 / 100) : total);

class BookingService {
  constructor(rooms, nightly, totals) { Object.assign(this, { rooms, nightly, totals }); }
  price(type, stay) {
    let total = 0, n = 0;
    for (const night of stay.nights()) {
      total += this.nightly.reduce((p, rule) => rule(night, p), type.baseRate);
      n++;
    }
    return this.totals.reduce((t, rule) => rule(n, t), total);
  }
  // JavaScript runs one call at a time on its event loop, so this check and insert cannot interleave.
  book(typeName, stay) {
    const room = this.rooms.find(r => r.type.name === typeName && !r.bookings.some(b => b.overlaps(stay)));
    if (!room) return null;
    room.bookings.push(stay);
    return [room.number, this.price(room.type, stay)];
  }
}

const deluxe = { name: 'Deluxe', baseRate: 4000 };
const svc = new BookingService(
  [{ number: '101', type: deluxe, bookings: [] }, { number: '102', type: deluxe, bookings: [] }],
  [weekendRule], [longStayRule]);
const stay = new DateRange(d(2026, 3, 6), d(2026, 3, 9));
console.log(svc.book('Deluxe', stay));                                   // [ '101', 14000 ]
console.log(svc.book('Deluxe', stay));                                   // [ '102', 14000 ]
console.log(svc.book('Deluxe', new DateRange(d(2026, 3, 8), d(2026, 3, 10))));  // null
console.log(svc.book('Deluxe', new DateRange(d(2026, 3, 9), d(2026, 3, 16))));  // [ '101', 27000 ]
```

The stay on the 9th lands on room 101 the same day the first guest checks out, because the ranges are half-open. Its price is seven nights with one Saturday and one Sunday at the weekend rate, then the 10% long-stay discount.

## Step 6: No double booking at scale

The in-memory lock works for one server. With a database and many servers there are two common designs:

- **One row per room per night** (`room_night(room_id, night, booking_id)`) with a unique key on `(room_id, night)`. Booking inserts one row per night inside a transaction; if any insert fails the unique check, the whole booking rolls back. Simple and fully safe.
- **Inventory counts per room type per night** (`inventory(type, night, booked, total)`). Booking runs `UPDATE inventory SET booked = booked + 1 WHERE type = ? AND night BETWEEN ? AND ? AND booked < total` and checks that the number of updated rows equals the number of nights. Room numbers are assigned later at check-in. This is how most hotels sell by type and allow controlled overbooking.

## Step 7: Pricing and cancellation rules

Prices change by season, weekday, length of stay, member status and promotions. Keep each as a `PricingRule` the service applies in order, the **Strategy** idea used as a list. Store the price *on the booking* at the time of sale, so later rate changes never alter what a guest was charged.

Cancellation policy belongs to the rate: "free until 48 hours before check-in", "non-refundable". Store the policy with the booking too, and compute the refund from it when the guest cancels.

## Interview questions

**Q:** How do you test whether two stays overlap?

Treat each stay as `[checkIn, checkOut)`. They overlap exactly when `a.checkIn < b.checkOut` and `b.checkIn < a.checkOut`. A check-out and a check-in on the same day do not clash.

**Q:** Should guests book a room or a room type?

Usually a room type for a date range, with the specific room assigned at check-in. That lets the hotel move guests between identical rooms, plan cleaning and handle a room that goes out of order.

**Q:** How do you stop two guests paying for the last room?

Create a held booking before payment that blocks the room, with an expiry. The check and the hold are one atomic step: a lock, a unique key on room and night, or a guarded inventory update.

**Q:** How do you store availability in a database?

Either one row per room per night with a unique key, or per-type inventory counts per night updated with a guarded `UPDATE`. Both make double booking impossible at the database level.

**Q:** How do you add a new pricing rule such as a festival surcharge?

Write a new pricing rule class and add it to the list. The booking code applies the list in order and does not change. The final price is saved on the booking.

**Q:** How would you support a hotel chain?

Add a `Hotel` id to rooms and bookings, shard data by hotel, and put a search service in front that queries availability across hotels in a city.

## Further reading

- [Wikipedia: Interval (mathematics), half-open intervals](https://en.wikipedia.org/wiki/Interval_(mathematics))
- [Refactoring.Guru: Strategy pattern](https://refactoring.guru/design-patterns/strategy)
- [PostgreSQL docs: Exclusion constraints](https://www.postgresql.org/docs/current/ddl-constraints.html#DDL-CONSTRAINTS-EXCLUSION)
