---
title: Design a food delivery app
summary: Design the classes behind a food delivery app: restaurants, menus and carts, an order state machine shared by customer, restaurant and rider, rider assignment, and price breakdowns with fees, taxes and coupons.
level: intermediate
minutes: 15
---
A food delivery app has three parties who all touch the same order: the customer, the restaurant and the delivery rider. That makes it a great LLD question about **one object with many actors**. Interviewers look for a single order state machine that every app goes through, a cart that cannot mix restaurants, a pricing breakdown that is easy to change, and a sensible way to pick a rider. After this article you can model it, write the order flow in four languages, and answer the usual follow-ups.

## Step 1: Clarify requirements

- *Customers* browse restaurants and menus, build a cart from **one** restaurant, apply a coupon, pay and track the order.
- *Restaurants* accept or reject orders, mark them as preparing and ready, and switch items off when they run out.
- *Riders* go online, get offered orders, pick them up and deliver them.
- *Pricing*: item total, packaging and delivery fees, taxes and a discount.
- *Cancellation*: the customer can cancel until the restaurant starts cooking.

**Non-functional:** an order must always be in exactly one valid state; a rider should not hold two orders unless batching is designed for it; fee and tax rules change often.

## Step 2: Entities

| Entity | Responsibility |
|---|---|
| `Restaurant` | Name, location, open hours, menu, whether it is accepting orders |
| `MenuItem` | Name, price, veg or not, available or not |
| `Cart` | Customer's chosen items and quantities, from one restaurant |
| `Order` | Snapshot of the cart's items and prices, the price breakdown, status, rider and timestamps |
| `PriceBreakdown` | Item total, fees, tax, discount and grand total |
| `Coupon` (interface) | Checks eligibility and computes a discount |
| `Rider` | Location, status (offline, available, delivering) |
| `RiderAssigner` | Picks a rider for a ready-soon order |
| `OrderService` | Place, accept, reject, mark ready, pick up, deliver, cancel |

## Step 3: The order lifecycle

```flow
title: Order states and who moves them
Placed -> Accepted: restaurant accepts
Placed -> Rejected: restaurant rejects
Placed -> Cancelled: customer cancels
Accepted -> Preparing: restaurant starts cooking
Accepted -> Cancelled: customer cancels
Preparing -> Ready: food packed
Ready -> Picked up: rider collects it
Picked up -> Delivered: rider hands it over
note: Each arrow is allowed only for one kind of actor; the service checks both the state and who is asking.
```

Encode each transition as **(from state, to state, allowed actor)**. A customer cannot mark an order ready, and a rider cannot accept on behalf of the restaurant. Keeping this table in one place is what stops three different apps from drifting apart.

## Step 4: Cart, order snapshot and pricing

- The `Cart` belongs to one restaurant. Adding an item from another restaurant either fails or asks the customer to clear the cart, the familiar "Start a new cart?" prompt.
- Placing an order **copies** item names and prices into the `Order`. If the restaurant changes a price tomorrow, today's order and its receipt must not change.
- The `PriceBreakdown` is built by a list of steps: item total, packaging fee, delivery fee (by distance), coupon discount, then tax. Each step is its own small rule, so adding "small order fee under 150" or "free delivery for members" is one new rule.

## Step 5: Key code

```python
from dataclasses import dataclass, field

@dataclass
class MenuItem:
    name: str
    price: int
    available: bool = True

@dataclass
class Restaurant:
    name: str
    menu: dict

class Cart:
    def __init__(self):
        self.restaurant, self.items = None, {}
    def add(self, restaurant, item_name, qty=1):
        if self.restaurant and self.restaurant is not restaurant:
            return "cart has items from another restaurant"
        item = restaurant.menu[item_name]
        if not item.available:
            return f"{item_name} is unavailable"
        self.restaurant = restaurant
        self.items[item_name] = self.items.get(item_name, 0) + qty
        return "added"

class FlatOff:
    def __init__(self, amount, min_total):
        self.amount, self.min_total = amount, min_total
    def discount(self, item_total):
        return self.amount if item_total >= self.min_total else 0

def price(lines, km, coupon=None):
    items = sum(p * q for _, p, q in lines)
    delivery = 20 + 8 * max(0, round(km) - 2)       # first 2 km at a flat 20
    discount = coupon.discount(items) if coupon else 0
    tax = (items - discount) * 5 // 100
    return {"items": items, "delivery": delivery, "discount": discount,
            "tax": tax, "total": items + delivery - discount + tax}

TRANSITIONS = {
    ("PLACED", "ACCEPTED"): "restaurant", ("PLACED", "REJECTED"): "restaurant",
    ("PLACED", "CANCELLED"): "customer", ("ACCEPTED", "CANCELLED"): "customer",
    ("ACCEPTED", "PREPARING"): "restaurant", ("PREPARING", "READY"): "restaurant",
    ("READY", "PICKED_UP"): "rider", ("PICKED_UP", "DELIVERED"): "rider",
}

@dataclass
class Order:
    id: int
    restaurant: str
    lines: list                  # (name, price at order time, qty)
    bill: dict
    status: str = "PLACED"
    rider: str | None = None

class OrderService:
    def __init__(self, riders):
        self.riders, self.orders, self.next_id = riders, {}, 1   # riders: name -> km from restaurant

    def place(self, cart, km, coupon=None):
        r = cart.restaurant
        lines = [(n, r.menu[n].price, q) for n, q in cart.items.items()]
        order = Order(self.next_id, r.name, lines, price(lines, km, coupon))
        self.orders[order.id], self.next_id = order, self.next_id + 1
        return order

    def move(self, order_id, new_status, actor):
        o = self.orders[order_id]
        if TRANSITIONS.get((o.status, new_status)) != actor:
            return f"{actor} cannot move order from {o.status} to {new_status}"
        o.status = new_status
        if new_status == "PREPARING" and self.riders:      # book a rider while food cooks
            o.rider = min(self.riders, key=self.riders.get)
            del self.riders[o.rider]
        return new_status

r = Restaurant("Dosa Corner", {"Masala dosa": MenuItem("Masala dosa", 120),
                               "Filter coffee": MenuItem("Filter coffee", 40)})
other = Restaurant("Pizza Hub", {"Margherita": MenuItem("Margherita", 250)})
cart = Cart()
cart.add(r, "Masala dosa", 2)
cart.add(r, "Filter coffee", 2)
print(cart.add(other, "Margherita"))       # cart has items from another restaurant
svc = OrderService({"Kiran": 1.8, "Meera": 0.6})
order = svc.place(cart, km=4.2, coupon=FlatOff(50, 300))
print(order.bill)    # items 320, delivery 36, discount 50, tax 13, total 319
print(svc.move(order.id, "READY", "restaurant"))      # restaurant cannot move order from PLACED to READY
for step, actor in [("ACCEPTED", "restaurant"), ("PREPARING", "restaurant"), ("READY", "restaurant"),
                    ("PICKED_UP", "rider"), ("DELIVERED", "rider")]:
    svc.move(order.id, step, actor)
print(order.status, "by", order.rider)    # DELIVERED by Meera
```

```cpp
#include <cmath>
#include <iostream>
#include <map>
#include <optional>
#include <string>
#include <tuple>
#include <vector>
using namespace std;

struct MenuItem { string name; int price; bool available = true; };
struct Restaurant { string name; map<string, MenuItem> menu; };

class Cart {
public:
    Restaurant* restaurant = nullptr;
    map<string, int> items;
    string add(Restaurant& r, const string& name, int qty = 1) {
        if (restaurant && restaurant != &r) return "cart has items from another restaurant";
        if (!r.menu.at(name).available) return name + " is unavailable";
        restaurant = &r;
        items[name] += qty;
        return "added";
    }
};

struct Line { string name; int price, qty; };
struct Bill { int items, delivery, discount, tax, total; };

Bill price(const vector<Line>& lines, double km, int flatOff, int minTotal) {
    int items = 0;
    for (auto& l : lines) items += l.price * l.qty;
    int delivery = 20 + 8 * max(0, (int)lround(km) - 2);
    int discount = items >= minTotal ? flatOff : 0;
    int tax = (items - discount) * 5 / 100;
    return {items, delivery, discount, tax, items + delivery - discount + tax};
}

struct Order { int id; string restaurant; vector<Line> lines; Bill bill; string status = "PLACED"; string rider; };

class OrderService {
    map<pair<string, string>, string> transitions{
        {{"PLACED", "ACCEPTED"}, "restaurant"}, {{"PLACED", "REJECTED"}, "restaurant"},
        {{"PLACED", "CANCELLED"}, "customer"}, {{"ACCEPTED", "CANCELLED"}, "customer"},
        {{"ACCEPTED", "PREPARING"}, "restaurant"}, {{"PREPARING", "READY"}, "restaurant"},
        {{"READY", "PICKED_UP"}, "rider"}, {{"PICKED_UP", "DELIVERED"}, "rider"}};
    map<string, double> riders;   // name -> km from restaurant
    map<int, Order> orders;
    int nextId = 1;
public:
    explicit OrderService(map<string, double> r) : riders(std::move(r)) {}
    Order& place(const Cart& cart, double km, int flatOff, int minTotal) {
        vector<Line> lines;
        for (auto& [n, q] : cart.items) lines.push_back({n, cart.restaurant->menu.at(n).price, q});
        Order o{nextId, cart.restaurant->name, lines, price(lines, km, flatOff, minTotal)};
        return orders[nextId++] = o;
    }
    string move(int id, const string& next, const string& actor) {
        Order& o = orders.at(id);
        auto it = transitions.find({o.status, next});
        if (it == transitions.end() || it->second != actor)
            return actor + " cannot move order from " + o.status + " to " + next;
        o.status = next;
        if (next == "PREPARING" && !riders.empty()) {      // book a rider while food cooks
            auto best = riders.begin();
            for (auto i = riders.begin(); i != riders.end(); ++i) if (i->second < best->second) best = i;
            o.rider = best->first;
            riders.erase(best);
        }
        return next;
    }
    const Order& get(int id) const { return orders.at(id); }
};

int main() {
    Restaurant r{"Dosa Corner", {{"Masala dosa", {"Masala dosa", 120}}, {"Filter coffee", {"Filter coffee", 40}}}};
    Restaurant other{"Pizza Hub", {{"Margherita", {"Margherita", 250}}}};
    Cart cart;
    cart.add(r, "Masala dosa", 2);
    cart.add(r, "Filter coffee", 2);
    cout << cart.add(other, "Margherita") << "\n";
    OrderService svc({{"Kiran", 1.8}, {"Meera", 0.6}});
    Order& o = svc.place(cart, 4.2, 50, 300);
    cout << "items " << o.bill.items << ", delivery " << o.bill.delivery << ", discount " << o.bill.discount
         << ", tax " << o.bill.tax << ", total " << o.bill.total << "\n";
    cout << svc.move(o.id, "READY", "restaurant") << "\n";
    for (auto [s, a] : vector<pair<string, string>>{{"ACCEPTED", "restaurant"}, {"PREPARING", "restaurant"},
                                                    {"READY", "restaurant"}, {"PICKED_UP", "rider"}, {"DELIVERED", "rider"}})
        svc.move(o.id, s, a);
    cout << o.status << " by " << o.rider << "\n";
}
```

```java
import java.util.*;

record MenuItem(String name, int price, boolean available) {
    MenuItem(String name, int price) { this(name, price, true); }
}
record Restaurant(String name, Map<String, MenuItem> menu) {}

class Cart {
    Restaurant restaurant;
    final Map<String, Integer> items = new LinkedHashMap<>();
    String add(Restaurant r, String name, int qty) {
        if (restaurant != null && restaurant != r) return "cart has items from another restaurant";
        if (!r.menu().get(name).available()) return name + " is unavailable";
        restaurant = r;
        items.merge(name, qty, Integer::sum);
        return "added";
    }
}

record Line(String name, int price, int qty) {}
record Bill(int items, int delivery, int discount, int tax, int total) {}

interface Coupon { int discount(int itemTotal); }

class Order {
    final int id; final String restaurant; final List<Line> lines; final Bill bill;
    String status = "PLACED", rider;
    Order(int id, String restaurant, List<Line> lines, Bill bill) { this.id = id; this.restaurant = restaurant; this.lines = lines; this.bill = bill; }
}

public class OrderService {
    private static final Map<String, String> TRANSITIONS = Map.of(
        "PLACED>ACCEPTED", "restaurant", "PLACED>REJECTED", "restaurant",
        "PLACED>CANCELLED", "customer", "ACCEPTED>CANCELLED", "customer",
        "ACCEPTED>PREPARING", "restaurant", "PREPARING>READY", "restaurant",
        "READY>PICKED_UP", "rider", "PICKED_UP>DELIVERED", "rider");
    private final Map<String, Double> riders;   // name -> km from restaurant
    private final Map<Integer, Order> orders = new HashMap<>();
    private int nextId = 1;

    OrderService(Map<String, Double> riders) { this.riders = new HashMap<>(riders); }

    static Bill price(List<Line> lines, double km, Coupon coupon) {
        int items = lines.stream().mapToInt(l -> l.price() * l.qty()).sum();
        int delivery = 20 + 8 * Math.max(0, (int) Math.round(km) - 2);
        int discount = coupon == null ? 0 : coupon.discount(items);
        int tax = (items - discount) * 5 / 100;
        return new Bill(items, delivery, discount, tax, items + delivery - discount + tax);
    }

    Order place(Cart cart, double km, Coupon coupon) {
        List<Line> lines = new ArrayList<>();
        cart.items.forEach((n, q) -> lines.add(new Line(n, cart.restaurant.menu().get(n).price(), q)));
        Order o = new Order(nextId++, cart.restaurant.name(), List.copyOf(lines), price(lines, km, coupon));
        orders.put(o.id, o);
        return o;
    }

    synchronized String move(int id, String next, String actor) {
        Order o = orders.get(id);
        if (!actor.equals(TRANSITIONS.get(o.status + ">" + next)))
            return actor + " cannot move order from " + o.status + " to " + next;
        o.status = next;
        if (next.equals("PREPARING") && !riders.isEmpty()) {        // book a rider while food cooks
            o.rider = Collections.min(riders.entrySet(), Map.Entry.comparingByValue()).getKey();
            riders.remove(o.rider);
        }
        return next;
    }

    public static void main(String[] args) {
        Restaurant r = new Restaurant("Dosa Corner", Map.of("Masala dosa", new MenuItem("Masala dosa", 120),
                                                            "Filter coffee", new MenuItem("Filter coffee", 40)));
        Restaurant other = new Restaurant("Pizza Hub", Map.of("Margherita", new MenuItem("Margherita", 250)));
        Cart cart = new Cart();
        cart.add(r, "Masala dosa", 2);
        cart.add(r, "Filter coffee", 2);
        System.out.println(cart.add(other, "Margherita", 1));
        OrderService svc = new OrderService(Map.of("Kiran", 1.8, "Meera", 0.6));
        Coupon flat50 = total -> total >= 300 ? 50 : 0;
        Order o = svc.place(cart, 4.2, flat50);
        System.out.println(o.bill);
        System.out.println(svc.move(o.id, "READY", "restaurant"));
        String[][] steps = {{"ACCEPTED", "restaurant"}, {"PREPARING", "restaurant"}, {"READY", "restaurant"},
                            {"PICKED_UP", "rider"}, {"DELIVERED", "rider"}};
        for (String[] s : steps) svc.move(o.id, s[0], s[1]);
        System.out.println(o.status + " by " + o.rider);
    }
}
```

```javascript
class Cart {
  constructor() { this.restaurant = null; this.items = new Map(); }
  add(restaurant, name, qty = 1) {
    if (this.restaurant && this.restaurant !== restaurant) return 'cart has items from another restaurant';
    if (!restaurant.menu[name].available) return `${name} is unavailable`;
    this.restaurant = restaurant;
    this.items.set(name, (this.items.get(name) ?? 0) + qty);
    return 'added';
  }
}

const flatOff = (amount, minTotal) => ({ discount: total => (total >= minTotal ? amount : 0) });

function price(lines, km, coupon) {
  const items = lines.reduce((s, l) => s + l.price * l.qty, 0);
  const delivery = 20 + 8 * Math.max(0, Math.round(km) - 2);
  const discount = coupon ? coupon.discount(items) : 0;
  const tax = Math.floor(((items - discount) * 5) / 100);
  return { items, delivery, discount, tax, total: items + delivery - discount + tax };
}

const TRANSITIONS = {
  'PLACED>ACCEPTED': 'restaurant', 'PLACED>REJECTED': 'restaurant',
  'PLACED>CANCELLED': 'customer', 'ACCEPTED>CANCELLED': 'customer',
  'ACCEPTED>PREPARING': 'restaurant', 'PREPARING>READY': 'restaurant',
  'READY>PICKED_UP': 'rider', 'PICKED_UP>DELIVERED': 'rider',
};

class OrderService {
  constructor(riders) { this.riders = new Map(Object.entries(riders)); this.orders = new Map(); this.nextId = 1; }
  place(cart, km, coupon) {
    const r = cart.restaurant;
    const lines = [...cart.items].map(([name, qty]) => ({ name, price: r.menu[name].price, qty }));
    const order = { id: this.nextId++, restaurant: r.name, lines, bill: price(lines, km, coupon), status: 'PLACED', rider: null };
    this.orders.set(order.id, order);
    return order;
  }
  move(id, next, actor) {
    const o = this.orders.get(id);
    if (TRANSITIONS[`${o.status}>${next}`] !== actor) return `${actor} cannot move order from ${o.status} to ${next}`;
    o.status = next;
    if (next === 'PREPARING' && this.riders.size) {    // book a rider while food cooks
      o.rider = [...this.riders].sort((a, b) => a[1] - b[1])[0][0];
      this.riders.delete(o.rider);
    }
    return next;
  }
}

const item = (price) => ({ price, available: true });
const r = { name: 'Dosa Corner', menu: { 'Masala dosa': item(120), 'Filter coffee': item(40) } };
const other = { name: 'Pizza Hub', menu: { Margherita: item(250) } };
const cart = new Cart();
cart.add(r, 'Masala dosa', 2);
cart.add(r, 'Filter coffee', 2);
console.log(cart.add(other, 'Margherita'));
const svc = new OrderService({ Kiran: 1.8, Meera: 0.6 });
const order = svc.place(cart, 4.2, flatOff(50, 300));
console.log(order.bill);
console.log(svc.move(order.id, 'READY', 'restaurant'));
for (const [s, a] of [['ACCEPTED', 'restaurant'], ['PREPARING', 'restaurant'], ['READY', 'restaurant'],
                      ['PICKED_UP', 'rider'], ['DELIVERED', 'rider']]) svc.move(order.id, s, a);
console.log(order.status, 'by', order.rider);
```

The bill reads: items 320, delivery 36 for 4 km, a 50 discount because the items reach 300, tax 13 on 270, and a total of 319. The restaurant's attempt to jump straight to ready is refused because the order has not been accepted yet.

## Step 6: Assigning a rider

Booking a rider at the right moment matters. Assign too early and riders wait at restaurants; too late and food goes cold. A common approach:

- When the restaurant accepts, it gives a **preparation time**. Start looking for a rider so that their travel time to the restaurant roughly matches the time left to cook.
- Rank candidates with a `RiderAssigner` strategy: nearest first in the example, or a score using distance, rider's current direction, rating and fairness (orders taken today).
- Claim the rider atomically, exactly as with cab drivers, then send the offer; on decline or timeout, release and try the next.
- **Batching**: one rider can carry two orders from the same restaurant, or from restaurants on the same route, if both customers stay within a delivery-time promise.

## Step 7: Live tracking, cancellation and refunds

- Riders send location updates every few seconds; the customer app subscribes to the order's updates. Events such as `OrderAccepted` and `RiderArrived` drive push notifications through the **Observer pattern**.
- Cancellation policy follows the state: free while `PLACED`, maybe partial refund once `PREPARING` because the food is already cooking, not allowed after pickup except through support.
- If the restaurant rejects or never accepts within a few minutes, the order is cancelled automatically and the payment is refunded in full. A scheduled check on `PLACED` orders handles the "never accepted" case.

## Interview questions

**Q:** Why can a cart hold items from only one restaurant?

Each order is cooked by one kitchen and picked up from one place by one rider. Allowing mixed carts would mean splitting into several orders, deliveries and fees, so most apps ask the customer to start a new cart instead.

**Q:** Why copy item prices into the order?

The order is a record of what was sold. If the restaurant changes a price or removes an item later, past orders, receipts and refunds must still use the price paid.

**Q:** How do you stop the wrong app from changing the order?

Each allowed transition records which actor may perform it. The service checks both the current state and who is calling, so a customer cannot mark food ready and a rider cannot accept for the restaurant.

**Q:** When should a rider be assigned?

Around the time that their trip to the restaurant matches the remaining preparation time. That keeps riders from waiting and food from sitting, and the strategy used to rank riders can change without touching orders.

**Q:** How do you add a new fee or offer?

Pricing is a list of small rules applied in order: item total, fees, discounts, tax. A new small-order fee or member offer is one new rule, and the breakdown is saved with the order.

**Q:** What happens if the restaurant never responds?

A scheduled job cancels orders that stay `PLACED` beyond a time limit, refunds the payment and notifies the customer, perhaps suggesting similar restaurants.

## Further reading

- [Refactoring.Guru: State pattern](https://refactoring.guru/design-patterns/state)
- [Refactoring.Guru: Observer pattern](https://refactoring.guru/design-patterns/observer)
- [Martin Fowler: Domain events](https://martinfowler.com/eaaDev/DomainEvent.html)
