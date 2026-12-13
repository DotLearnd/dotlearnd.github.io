---
title: Design a cab booking app
summary: Design the classes behind a ride app: riders, drivers and trips, a trip state machine, a pluggable driver-matching strategy, fare calculation with surge, and safe assignment when two riders want the same driver.
level: intermediate
minutes: 15
---
"Design Uber" comes in two flavours. The system design version is about location services and scale; this low-level version is about classes. Interviewers want a clean trip lifecycle, a matching algorithm you can swap, fares that are easy to change, and a driver who can never be given two trips at once. After this article you can lay out the model, write matching and the trip flow in four languages, and handle the follow-ups.

## Step 1: Clarify requirements

- *Who?* Riders request trips; drivers go online, accept trips and complete them.
- *Flow?* Rider enters pickup and drop, sees a fare estimate, requests; the app finds a nearby driver; the driver arrives, starts and ends the trip; the rider pays and both rate each other.
- *Vehicle types?* Mini, Sedan and SUV, each with its own rates.
- *Matching?* Nearest available driver of the right type, within a radius. Ask whether the driver must accept, with a timeout before trying the next one.
- *Cancellation?* Either side can cancel before the trip starts, perhaps with a fee.

**Non-functional:** a driver must never be assigned two trips at the same time; matching and fare rules should be easy to change.

## Step 2: Entities

| Entity | Responsibility |
|---|---|
| `Location` | Latitude and longitude, with a distance function |
| `Rider` | Profile, rating, payment method |
| `Driver` | Profile, vehicle, current location, status (offline, available, on trip), rating |
| `Vehicle` | Number plate, type (Mini, Sedan, SUV) |
| `Trip` | Rider, driver, pickup, drop, vehicle type, status, fare, timestamps |
| `MatchingStrategy` (interface) | Picks a driver for a trip request: nearest, best rated, fewest idle minutes |
| `FareCalculator` | Base fare, per-km and per-minute rates by vehicle type, surge multiplier |
| `TripService` | Request, assign, start, end and cancel trips |

## Step 3: Trip lifecycle

```flow
title: Trip states
Requested -> Driver assigned: driver accepts
Requested -> Cancelled: no driver found or rider cancels
Driver assigned -> Driver arrived: at the pickup point
Driver assigned -> Cancelled: either side cancels
Driver arrived -> In progress: rider is in, trip starts
In progress -> Completed: reached the drop point
Completed -> Paid: payment succeeds
note: Each transition checks the current state first, so an end-trip call on a cancelled trip is simply rejected.
```

Put the allowed transitions in one table and one `moveTo(newStatus)` method. Every action, from the driver app or the rider app, goes through it, so no screen can push a trip into an impossible state.

## Step 4: Matching

The `TripService` asks a `MatchingStrategy` for candidates and offers the trip to them one at a time:

1. Find available drivers of the requested vehicle type within the radius, sorted by the strategy (nearest first by default).
2. **Atomically** move the chosen driver from `AVAILABLE` to `ON_TRIP`. If another request grabbed them first, try the next candidate.
3. Send the offer. If the driver declines or does not answer in 15 seconds, release them back to `AVAILABLE` and try the next.

Step 2 is the concurrency answer. With one server it is a lock or a compare-and-set on the driver's status. With a database it is `UPDATE driver SET status = 'ON_TRIP' WHERE id = ? AND status = 'AVAILABLE'`, which only one request can win.

Finding nearby drivers by scanning everyone is fine for the LLD round. Mention that real systems index driver locations in a geospatial grid (geohash or H3 cells) so they only look at nearby cells.

## Step 5: Key code

```python
import math, threading

class Location:
    def __init__(self, lat, lng):
        self.lat, self.lng = lat, lng
    def km_to(self, o):            # equirectangular approximation, fine for city distances
        x = math.radians(o.lng - self.lng) * math.cos(math.radians((self.lat + o.lat) / 2))
        y = math.radians(o.lat - self.lat)
        return 6371 * math.hypot(x, y)

class Driver:
    def __init__(self, name, vehicle_type, loc):
        self.name, self.vehicle_type, self.loc = name, vehicle_type, loc
        self.status = "AVAILABLE"

class NearestFirst:
    def rank(self, drivers, pickup):
        return sorted(drivers, key=lambda d: d.loc.km_to(pickup))

RATES = {"MINI": (40, 12, 1), "SEDAN": (60, 15, 2)}   # base, per km, per minute

def fare(vehicle_type, km, minutes, surge=1.0):
    base, per_km, per_min = RATES[vehicle_type]
    return round((base + per_km * km + per_min * minutes) * surge)

ALLOWED = {
    "REQUESTED": {"ASSIGNED", "CANCELLED"},
    "ASSIGNED": {"STARTED", "CANCELLED"},
    "STARTED": {"COMPLETED"},
}

class Trip:
    def __init__(self, rider, pickup, drop, vehicle_type):
        self.rider, self.pickup, self.drop, self.vehicle_type = rider, pickup, drop, vehicle_type
        self.status, self.driver, self.fare = "REQUESTED", None, None
    def move_to(self, new):
        if new not in ALLOWED.get(self.status, set()):
            raise ValueError(f"cannot go from {self.status} to {new}")
        self.status = new

class TripService:
    def __init__(self, drivers, strategy, radius_km=3):
        self.drivers, self.strategy, self.radius = drivers, strategy, radius_km
        self.lock = threading.Lock()

    def _claim(self, driver):
        with self.lock:                        # compare-and-set on driver status
            if driver.status != "AVAILABLE":
                return False
            driver.status = "ON_TRIP"
            return True

    def request(self, rider, pickup, drop, vehicle_type, accepts=lambda d: True):
        trip = Trip(rider, pickup, drop, vehicle_type)
        near = [d for d in self.drivers if d.vehicle_type == vehicle_type
                and d.status == "AVAILABLE" and d.loc.km_to(pickup) <= self.radius]
        for d in self.strategy.rank(near, pickup):
            if not self._claim(d):
                continue
            if accepts(d):
                trip.driver = d
                trip.move_to("ASSIGNED")
                return trip
            d.status = "AVAILABLE"             # declined: release and try the next
        trip.move_to("CANCELLED")
        return trip

    def end(self, trip, minutes):
        trip.move_to("COMPLETED")
        trip.fare = fare(trip.vehicle_type, trip.pickup.km_to(trip.drop), minutes)
        trip.driver.status, trip.driver.loc = "AVAILABLE", trip.drop
        return trip.fare

pickup, drop = Location(12.9716, 77.5946), Location(12.9352, 77.6245)
drivers = [Driver("Kiran", "MINI", Location(12.975, 77.60)),
           Driver("Meera", "MINI", Location(12.972, 77.595)),
           Driver("Arjun", "SEDAN", Location(12.971, 77.594))]
svc = TripService(drivers, NearestFirst())
t1 = svc.request("Asha", pickup, drop, "MINI", accepts=lambda d: d.name != "Meera")
print(t1.status, t1.driver.name)                 # ASSIGNED Kiran (Meera declined)
t2 = svc.request("Ravi", pickup, drop, "MINI")
print(t2.status, t2.driver.name)                 # ASSIGNED Meera
t3 = svc.request("Dev", pickup, drop, "MINI")
print(t3.status)                                 # CANCELLED: no Mini left
t1.move_to("STARTED")
print("fare", svc.end(t1, minutes=22))           # fare 124
```

```cpp
#include <algorithm>
#include <array>
#include <cmath>
#include <functional>
#include <iostream>
#include <map>
#include <mutex>
#include <set>
#include <stdexcept>
#include <string>
#include <vector>
using namespace std;

struct Location {
    double lat, lng;
    double kmTo(const Location& o) const {
        const double r = M_PI / 180;
        double x = (o.lng - lng) * r * cos((lat + o.lat) / 2 * r), y = (o.lat - lat) * r;
        return 6371 * hypot(x, y);
    }
};

struct Driver { string name, vehicleType; Location loc; string status = "AVAILABLE"; };

struct MatchingStrategy {
    virtual ~MatchingStrategy() = default;
    virtual void rank(vector<Driver*>& ds, const Location& pickup) const = 0;
};
struct NearestFirst : MatchingStrategy {
    void rank(vector<Driver*>& ds, const Location& p) const override {
        sort(ds.begin(), ds.end(), [&](Driver* a, Driver* b) { return a->loc.kmTo(p) < b->loc.kmTo(p); });
    }
};

long fare(const string& type, double km, int minutes, double surge = 1.0) {
    static const map<string, array<int, 3>> rates{{"MINI", {40, 12, 1}}, {"SEDAN", {60, 15, 2}}};
    auto [base, perKm, perMin] = rates.at(type);
    return lround((base + perKm * km + perMin * minutes) * surge);
}

struct Trip {
    string rider; Location pickup, drop; string vehicleType;
    string status = "REQUESTED"; Driver* driver = nullptr;
    void moveTo(const string& next) {
        static const map<string, set<string>> allowed{
            {"REQUESTED", {"ASSIGNED", "CANCELLED"}}, {"ASSIGNED", {"STARTED", "CANCELLED"}}, {"STARTED", {"COMPLETED"}}};
        auto it = allowed.find(status);
        if (it == allowed.end() || !it->second.count(next)) throw logic_error("cannot go from " + status + " to " + next);
        status = next;
    }
};

class TripService {
    vector<Driver>& drivers;
    const MatchingStrategy& strategy;
    double radius;
    mutex m;
    bool claim(Driver& d) {
        lock_guard<mutex> g(m);                  // compare-and-set on driver status
        if (d.status != "AVAILABLE") return false;
        d.status = "ON_TRIP";
        return true;
    }
public:
    TripService(vector<Driver>& d, const MatchingStrategy& s, double r = 3) : drivers(d), strategy(s), radius(r) {}
    Trip request(const string& rider, Location p, Location drop, const string& type,
                 function<bool(const Driver&)> accepts = [](const Driver&) { return true; }) {
        Trip t{rider, p, drop, type};
        vector<Driver*> near;
        for (auto& d : drivers)
            if (d.vehicleType == type && d.status == "AVAILABLE" && d.loc.kmTo(p) <= radius) near.push_back(&d);
        strategy.rank(near, p);
        for (Driver* d : near) {
            if (!claim(*d)) continue;
            if (accepts(*d)) { t.driver = d; t.moveTo("ASSIGNED"); return t; }
            d->status = "AVAILABLE";             // declined: release and try the next
        }
        t.moveTo("CANCELLED");
        return t;
    }
    long end(Trip& t, int minutes) {
        t.moveTo("COMPLETED");
        long f = fare(t.vehicleType, t.pickup.kmTo(t.drop), minutes);
        t.driver->status = "AVAILABLE";
        t.driver->loc = t.drop;
        return f;
    }
};

int main() {
    Location pickup{12.9716, 77.5946}, drop{12.9352, 77.6245};
    vector<Driver> drivers{{"Kiran", "MINI", {12.975, 77.60}}, {"Meera", "MINI", {12.972, 77.595}},
                           {"Arjun", "SEDAN", {12.971, 77.594}}};
    NearestFirst nearest;
    TripService svc(drivers, nearest);
    Trip t1 = svc.request("Asha", pickup, drop, "MINI", [](const Driver& d) { return d.name != "Meera"; });
    cout << t1.status << " " << t1.driver->name << "\n";
    Trip t2 = svc.request("Ravi", pickup, drop, "MINI");
    cout << t2.status << " " << t2.driver->name << "\n";
    Trip t3 = svc.request("Dev", pickup, drop, "MINI");
    cout << t3.status << "\n";
    t1.moveTo("STARTED");
    cout << "fare " << svc.end(t1, 22) << "\n";
}
```

```java
import java.util.*;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.Predicate;

record Location(double lat, double lng) {
    double kmTo(Location o) {
        double x = Math.toRadians(o.lng - lng) * Math.cos(Math.toRadians((lat + o.lat) / 2));
        double y = Math.toRadians(o.lat - lat);
        return 6371 * Math.hypot(x, y);
    }
}

enum DriverStatus { OFFLINE, AVAILABLE, ON_TRIP }
enum TripStatus { REQUESTED, ASSIGNED, STARTED, COMPLETED, CANCELLED }

class Driver {
    final String name, vehicleType; Location loc;
    final AtomicReference<DriverStatus> status = new AtomicReference<>(DriverStatus.AVAILABLE);
    Driver(String name, String vehicleType, Location loc) { this.name = name; this.vehicleType = vehicleType; this.loc = loc; }
}

interface MatchingStrategy { List<Driver> rank(List<Driver> drivers, Location pickup); }

class NearestFirst implements MatchingStrategy {
    public List<Driver> rank(List<Driver> ds, Location p) {
        return ds.stream().sorted(Comparator.comparingDouble(d -> d.loc.kmTo(p))).toList();
    }
}

class Trip {
    private static final Map<TripStatus, Set<TripStatus>> ALLOWED = Map.of(
        TripStatus.REQUESTED, EnumSet.of(TripStatus.ASSIGNED, TripStatus.CANCELLED),
        TripStatus.ASSIGNED, EnumSet.of(TripStatus.STARTED, TripStatus.CANCELLED),
        TripStatus.STARTED, EnumSet.of(TripStatus.COMPLETED));
    final String rider, vehicleType; final Location pickup, drop;
    TripStatus status = TripStatus.REQUESTED; Driver driver;
    Trip(String rider, Location pickup, Location drop, String vehicleType) {
        this.rider = rider; this.pickup = pickup; this.drop = drop; this.vehicleType = vehicleType;
    }
    void moveTo(TripStatus next) {
        if (!ALLOWED.getOrDefault(status, Set.of()).contains(next))
            throw new IllegalStateException("cannot go from " + status + " to " + next);
        status = next;
    }
}

public class TripService {
    private static final Map<String, int[]> RATES = Map.of("MINI", new int[] {40, 12, 1}, "SEDAN", new int[] {60, 15, 2});
    private final List<Driver> drivers; private final MatchingStrategy strategy; private final double radius = 3;

    TripService(List<Driver> drivers, MatchingStrategy strategy) { this.drivers = drivers; this.strategy = strategy; }

    static long fare(String type, double km, int minutes, double surge) {
        int[] r = RATES.get(type);
        return Math.round((r[0] + r[1] * km + r[2] * minutes) * surge);
    }

    Trip request(String rider, Location pickup, Location drop, String type, Predicate<Driver> accepts) {
        Trip t = new Trip(rider, pickup, drop, type);
        List<Driver> near = drivers.stream().filter(d -> d.vehicleType.equals(type)
            && d.status.get() == DriverStatus.AVAILABLE && d.loc.kmTo(pickup) <= radius).toList();
        for (Driver d : strategy.rank(near, pickup)) {
            if (!d.status.compareAndSet(DriverStatus.AVAILABLE, DriverStatus.ON_TRIP)) continue;   // someone else won
            if (accepts.test(d)) { t.driver = d; t.moveTo(TripStatus.ASSIGNED); return t; }
            d.status.set(DriverStatus.AVAILABLE);                                              // declined
        }
        t.moveTo(TripStatus.CANCELLED);
        return t;
    }

    long end(Trip t, int minutes) {
        t.moveTo(TripStatus.COMPLETED);
        long f = fare(t.vehicleType, t.pickup.kmTo(t.drop), minutes, 1.0);
        t.driver.loc = t.drop;
        t.driver.status.set(DriverStatus.AVAILABLE);
        return f;
    }

    public static void main(String[] args) {
        Location pickup = new Location(12.9716, 77.5946), drop = new Location(12.9352, 77.6245);
        List<Driver> drivers = List.of(new Driver("Kiran", "MINI", new Location(12.975, 77.60)),
            new Driver("Meera", "MINI", new Location(12.972, 77.595)), new Driver("Arjun", "SEDAN", new Location(12.971, 77.594)));
        TripService svc = new TripService(drivers, new NearestFirst());
        Trip t1 = svc.request("Asha", pickup, drop, "MINI", d -> !d.name.equals("Meera"));
        System.out.println(t1.status + " " + t1.driver.name);
        Trip t2 = svc.request("Ravi", pickup, drop, "MINI", d -> true);
        System.out.println(t2.status + " " + t2.driver.name);
        Trip t3 = svc.request("Dev", pickup, drop, "MINI", d -> true);
        System.out.println(t3.status);
        t1.moveTo(TripStatus.STARTED);
        System.out.println("fare " + svc.end(t1, 22));
    }
}
```

```javascript
const rad = x => (x * Math.PI) / 180;
const kmBetween = (a, b) => {
  const x = rad(b.lng - a.lng) * Math.cos(rad((a.lat + b.lat) / 2)), y = rad(b.lat - a.lat);
  return 6371 * Math.hypot(x, y);
};

const RATES = { MINI: [40, 12, 1], SEDAN: [60, 15, 2] };
const fare = (type, km, minutes, surge = 1) => {
  const [base, perKm, perMin] = RATES[type];
  return Math.round((base + perKm * km + perMin * minutes) * surge);
};

const ALLOWED = { REQUESTED: ['ASSIGNED', 'CANCELLED'], ASSIGNED: ['STARTED', 'CANCELLED'], STARTED: ['COMPLETED'] };

class Trip {
  constructor(rider, pickup, drop, vehicleType) {
    Object.assign(this, { rider, pickup, drop, vehicleType, status: 'REQUESTED', driver: null });
  }
  moveTo(next) {
    if (!(ALLOWED[this.status] || []).includes(next)) throw new Error(`cannot go from ${this.status} to ${next}`);
    this.status = next;
  }
}

const nearestFirst = { rank: (ds, p) => [...ds].sort((a, b) => kmBetween(a.loc, p) - kmBetween(b.loc, p)) };

class TripService {
  constructor(drivers, strategy, radiusKm = 3) { Object.assign(this, { drivers, strategy, radiusKm }); }
  claim(d) {                       // one call runs at a time, so check-then-set is safe here
    if (d.status !== 'AVAILABLE') return false;
    d.status = 'ON_TRIP';
    return true;
  }
  request(rider, pickup, drop, type, accepts = () => true) {
    const trip = new Trip(rider, pickup, drop, type);
    const near = this.drivers.filter(d => d.vehicleType === type && d.status === 'AVAILABLE'
      && kmBetween(d.loc, pickup) <= this.radiusKm);
    for (const d of this.strategy.rank(near, pickup)) {
      if (!this.claim(d)) continue;
      if (accepts(d)) { trip.driver = d; trip.moveTo('ASSIGNED'); return trip; }
      d.status = 'AVAILABLE';      // declined: release and try the next
    }
    trip.moveTo('CANCELLED');
    return trip;
  }
  end(trip, minutes) {
    trip.moveTo('COMPLETED');
    const f = fare(trip.vehicleType, kmBetween(trip.pickup, trip.drop), minutes);
    Object.assign(trip.driver, { status: 'AVAILABLE', loc: trip.drop });
    return f;
  }
}

const pickup = { lat: 12.9716, lng: 77.5946 }, drop = { lat: 12.9352, lng: 77.6245 };
const drivers = [
  { name: 'Kiran', vehicleType: 'MINI', loc: { lat: 12.975, lng: 77.6 }, status: 'AVAILABLE' },
  { name: 'Meera', vehicleType: 'MINI', loc: { lat: 12.972, lng: 77.595 }, status: 'AVAILABLE' },
  { name: 'Arjun', vehicleType: 'SEDAN', loc: { lat: 12.971, lng: 77.594 }, status: 'AVAILABLE' },
];
const svc = new TripService(drivers, nearestFirst);
const t1 = svc.request('Asha', pickup, drop, 'MINI', d => d.name !== 'Meera');
console.log(t1.status, t1.driver.name);
const t2 = svc.request('Ravi', pickup, drop, 'MINI');
console.log(t2.status, t2.driver.name);
console.log(svc.request('Dev', pickup, drop, 'MINI').status);
t1.moveTo('STARTED');
console.log('fare', svc.end(t1, 22));
```

Meera is nearest, declines, goes back to available and gets the next request. The third Mini request finds nobody and is cancelled, while Arjun's Sedan is never offered because the type does not match.

## Step 6: Fares, surge and estimates

- **Fare = (base + per km × distance + per minute × time) × surge**, with rates per vehicle type. Keep the calculator separate from trips so a new formula (a minimum fare, airport fees, tolls) is one change.
- **Estimate before the trip** uses the route's expected distance and time; the **final fare** uses the actual ones. Many apps lock the estimate as an upfront price unless the route changes a lot.
- **Surge** is a multiplier per area and time, raised when requests outnumber available drivers. Compute it in a separate pricing service and stamp the multiplier on the trip at request time, so the rider pays what they were shown.

## Step 7: Ratings, payments and notifications

- After `COMPLETED`, both sides can rate. Store each rating on the trip and update a running average on the profile.
- Payment runs after completion through a `PaymentService` interface (card, wallet, cash). A failed card payment leaves the trip `COMPLETED` but unpaid, and the rider must settle before the next ride.
- Every state change publishes an event (`TripAssigned`, `DriverArrived`, `TripCompleted`). Push notifications, receipts and analytics subscribe to them, the **Observer pattern**, so the trip code does not call them directly.

## Interview questions

**Q:** How do you stop one driver being assigned to two riders at the same time?

Claim the driver with an atomic compare-and-set from available to on trip: a lock or atomic field on one server, or a guarded `UPDATE … WHERE status = 'AVAILABLE'` in the database. Whoever loses moves on to the next candidate.

**Q:** How do you make matching rules easy to change?

Put ranking behind a `MatchingStrategy` interface. Nearest first, highest rated, or a weighted score of distance, rating and idle time are separate classes, and the trip service just asks the strategy for an ordered list.

**Q:** What happens if a driver does not respond to an offer?

Wait a fixed time, then release the driver back to available and offer the trip to the next candidate. After a few tries or a maximum wait, cancel the request and tell the rider no driver was found.

**Q:** How do you stop impossible state changes, like ending a trip that never started?

Keep an allowed-transitions table and route every change through one method that checks it. Invalid moves throw an error instead of corrupting the trip.

**Q:** How is the fare calculated?

Base fare plus per-kilometre and per-minute charges for the vehicle type, multiplied by the surge multiplier saved on the trip when it was requested. A separate calculator class owns the formula.

**Q:** How do you find nearby drivers quickly at scale?

Index drivers by location cells (geohash or H3). For a request, look only at the pickup's cell and its neighbours, then rank those drivers, instead of scanning every driver in the city.

## Further reading

- [Refactoring.Guru: Strategy pattern](https://refactoring.guru/design-patterns/strategy)
- [Uber Engineering: H3, a hexagonal hierarchical geospatial indexing system](https://www.uber.com/blog/h3/)
- [Wikipedia: Compare-and-swap](https://en.wikipedia.org/wiki/Compare-and-swap)
