---
title: Database schema design interviews, step by step
summary: A repeatable method for "design the database for X" questions - entities, relationships, keys, constraints, indexes and trade-offs - worked through for a food delivery app, with the follow-up questions interviewers ask.
level: intermediate
minutes: 16
---
"Design the database for a food delivery app" is one of the most common questions in SDE-1, backend and data interviews, and it is also the one where freshers lose marks by jumping straight into `CREATE TABLE`. The interviewer is not checking whether you remember syntax. They want to see that you can turn a fuzzy product into entities and relationships, choose keys and constraints that keep the data correct, and think about the queries the app will run. This lesson gives you a method you can use on any such question, then applies it to a food delivery app from start to finish.

## The method

1. **Clarify scope.** Ask which features matter. "Customers browse restaurants, order food, pay, and a delivery partner delivers it. Do we need reviews? Coupons? Multiple addresses?"
2. **List entities.** The nouns: customer, restaurant, menu item, order, order item, payment, delivery partner, address.
3. **Find relationships and their cardinality.** One-to-many, many-to-many, one-to-one.
4. **Choose keys.** A primary key for every table; foreign keys for every relationship.
5. **Add constraints.** Not null, unique, check, foreign key actions. These are how the database protects correctness.
6. **Write the main queries** and add indexes for them.
7. **Discuss trade-offs.** Normalisation versus speed, history, scale, and what would change at ten times the traffic.

Talk while you work. Saying "an order belongs to one customer and one restaurant, and has many items, so order items gets its own table" is worth more than a perfect diagram drawn in silence.

## Step 1 to 3: entities and relationships

| Relationship | Cardinality | How to store it |
|---|---|---|
| Customer places orders | One customer, many orders | `orders.customer_id` foreign key |
| Restaurant has menu items | One restaurant, many items | `menu_items.restaurant_id` |
| Order contains menu items | Many-to-many (with quantity and price) | Junction table `order_items` |
| Customer has addresses | One customer, many addresses | `addresses.customer_id` |
| Order has one payment (or several attempts) | One order, many payment attempts | `payments.order_id` |
| Delivery partner delivers orders | One partner, many orders over time | `orders.delivery_partner_id`, nullable until assigned |

The many-to-many between orders and menu items is the classic thing interviewers look for. You need a junction table, and it carries its own data: quantity and the price at the time of ordering.

## Step 4 and 5: tables, keys and constraints

```sql
CREATE TABLE customers (
  id          BIGSERIAL PRIMARY KEY,
  name        TEXT NOT NULL,
  phone       TEXT NOT NULL UNIQUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE restaurants (
  id        BIGSERIAL PRIMARY KEY,
  name      TEXT NOT NULL,
  city      TEXT NOT NULL,
  is_open   BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE delivery_partners (
  id        BIGSERIAL PRIMARY KEY,
  name      TEXT NOT NULL,
  phone     TEXT NOT NULL UNIQUE
);

CREATE TABLE menu_items (
  id             BIGSERIAL PRIMARY KEY,
  restaurant_id  BIGINT NOT NULL REFERENCES restaurants(id),
  name           TEXT NOT NULL,
  price_paise    INTEGER NOT NULL CHECK (price_paise > 0),
  is_available   BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE orders (
  id                   BIGSERIAL PRIMARY KEY,
  customer_id          BIGINT NOT NULL REFERENCES customers(id),
  restaurant_id        BIGINT NOT NULL REFERENCES restaurants(id),
  delivery_partner_id  BIGINT REFERENCES delivery_partners(id),
  address_snapshot     TEXT NOT NULL,
  status               TEXT NOT NULL CHECK (status IN ('placed','accepted','picked_up','delivered','cancelled')),
  total_paise          INTEGER NOT NULL CHECK (total_paise >= 0),
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE order_items (
  order_id        BIGINT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  menu_item_id    BIGINT NOT NULL REFERENCES menu_items(id),
  quantity        INTEGER NOT NULL CHECK (quantity > 0),
  unit_price_paise INTEGER NOT NULL,
  PRIMARY KEY (order_id, menu_item_id)
);
```

Points worth saying aloud:

- **Money in paise as an integer**, never a float, because floats cannot represent 0.1 exactly. (Or use `NUMERIC(12,2)`.)
- **`unit_price_paise` is copied into `order_items`.** If the restaurant raises the price tomorrow, yesterday's order must still show what the customer paid. This is deliberate denormalisation for history.
- **`address_snapshot` on the order** for the same reason: if the customer edits their saved address, past orders keep the address they were delivered to.
- **Composite primary key** `(order_id, menu_item_id)` stops the same item appearing twice in one order; you increase the quantity instead.
- **`ON DELETE CASCADE`** on order items, but not on orders: deleting a customer should not silently delete their order history. In practice many systems never hard-delete orders; they mark them instead.
- **Check constraints** make impossible states impossible: no negative prices, no unknown status.

## Step 6: queries and indexes

Write the queries the app will run most and index for them.

| Query | Index |
|---|---|
| A customer's recent orders | `(customer_id, created_at DESC)` on orders |
| A restaurant's live orders | `(restaurant_id, status)` on orders |
| Menu for a restaurant | `(restaurant_id)` on menu_items |
| Open restaurants in a city | `(city) WHERE is_open` (a partial index) |
| A delivery partner's active order | `(delivery_partner_id, status)` |

Mention that foreign key columns are not indexed automatically in PostgreSQL, so you usually add those indexes yourself, and that each index speeds reads but slows writes and uses space.

## Step 7: trade-offs and follow-ups

Interviewers usually push on one of these:

- **"How do you track order status history?"** Add an `order_status_events (order_id, status, at)` table, append a row on every change. The `status` column on orders stays as the current value for fast reads.
- **"Two customers order the last biryani at the same time."** Use a transaction: lock the item row (`SELECT … FOR UPDATE`) or keep a stock count with a check constraint `stock >= 0` and decrement it atomically.
- **"How do you prevent double payment?"** A unique constraint on the payment gateway's transaction id, and an idempotency key on the "place order" request.
- **"The orders table has a billion rows."** Partition by month on `created_at`, archive old partitions, move analytics to a warehouse, and consider sharding by city or customer id later.
- **"Would you use NoSQL?"** Orders, payments and stock need transactions and relationships, which fits a relational database. A document store or cache can serve the menu, which is read far more than it is written.
- **"Normalised or denormalised?"** Normalise the core to avoid update anomalies; denormalise deliberately where history or read speed needs it, and say which places you chose and why.

## Practice prompts

Try the same method on: a library management system, a parking lot, BookMyShow seat booking, a hostel mess with monthly bills, Instagram posts with likes and followers, and a college course registration system. For each, find the many-to-many relationships first; they are where most of the design lives.

## Interview questions

**Q:** How do you store the items in an order?

In an `order_items` junction table with the order id, menu item id, quantity and the unit price at the time of ordering, with a composite primary key on order id and item id.

**Q:** Why copy the price into the order instead of joining to the menu?

Because the menu price can change later. The order must keep what the customer actually paid, so the price is a snapshot.

**Q:** Why store money as integer paise?

Binary floating point cannot represent most decimal fractions exactly, so sums drift. Integers (or a fixed decimal type) are exact.

**Q:** How would you stop two people booking the same last item?

Do the check and the update in one transaction, either locking the row with `SELECT … FOR UPDATE` or decrementing a stock column with a constraint that it never goes below zero.

## Further reading

- [PostgreSQL: Constraints](https://www.postgresql.org/docs/current/ddl-constraints.html) check, unique, primary and foreign keys in detail
- [Use The Index, Luke](https://use-the-index-luke.com/) a free book on indexing for developers
