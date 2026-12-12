---
title: Equality, hashing and immutability
summary: A favourite OOP interview area - identity versus equality, the equals and hashCode contract in Java, __eq__ and __hash__ in Python, why mutable keys break hash maps, writing immutable classes, defensive copies, value objects, records and frozen dataclasses.
level: intermediate
minutes: 15
---
"Why must you override hashCode when you override equals?" is one of the most asked Java interview questions, and its Python twin is "why can't a list be a dictionary key?" Both come from the same idea: hash-based collections rely on a contract between equality and hashing, and mutable objects can break it. This lesson explains the contract, shows correct implementations in Java and Python, and covers immutability, which solves most of these problems.

## Identity versus equality

- **Identity** asks: are these the same object in memory? In Java that is `==` on references; in Python it is `is`.
- **Equality** asks: do these objects represent the same value? In Java that is `equals`; in Python it is `==`, which calls `__eq__`.

```java
String a = new String("hello");
String b = new String("hello");
System.out.println(a == b);       // false: two different objects
System.out.println(a.equals(b));  // true: same characters
```

The same idea in Python uses `is` and `==`:

```python
a = [1, 2, 3]
b = [1, 2, 3]
print(a == b)   # True: same contents
print(a is b)   # False: different objects
```

By default, a Java class inherits `equals` from `Object`, which compares identity. A Python class inherits `__eq__` from `object`, which also compares identity. If two `Money(100, "INR")` objects should count as equal, you must say so.

## The equals contract

Java's documentation for `Object.equals` lists rules any implementation must follow:

- **Reflexive:** `x.equals(x)` is true.
- **Symmetric:** if `x.equals(y)` then `y.equals(x)`.
- **Transitive:** if `x.equals(y)` and `y.equals(z)`, then `x.equals(z)`.
- **Consistent:** repeated calls give the same answer if nothing changed.
- **Non-null:** `x.equals(null)` is false.

Symmetry is easy to break with inheritance. If `ColorPoint extends Point` and adds a colour, a `Point` may say it equals a `ColorPoint` while the `ColorPoint` disagrees. Common fixes are to compare exact classes with `getClass()`, to make classes `final`, or to prefer composition (a `ColorPoint` that has a `Point`) over inheritance for value types.

## The hashCode contract

Hash maps and sets put objects into buckets by their hash code, then use `equals` within a bucket. The contract:

- If two objects are equal, they **must** have the same hash code.
- Unequal objects may share a hash code (a collision), though good hash functions make that rare.
- The hash code must not change while the object is in a hash collection, as long as the fields used by `equals` do not change.

If you override `equals` but not `hashCode`, two equal objects usually get different hash codes, land in different buckets, and the map cannot find your key.

```java
public final class Money {
    private final long amountPaise;
    private final String currency;

    public Money(long amountPaise, String currency) {
        this.amountPaise = amountPaise;
        this.currency = Objects.requireNonNull(currency);
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof Money)) return false;
        Money other = (Money) o;
        return amountPaise == other.amountPaise && currency.equals(other.currency);
    }

    @Override
    public int hashCode() {
        return Objects.hash(amountPaise, currency);
    }
}
```

The class is `final`, so the `instanceof` check cannot meet a subclass that breaks symmetry. Since Java 16 you can write the same value type in one line with a record, which generates `equals`, `hashCode` and `toString` from its components:

```java
public record Money(long amountPaise, String currency) {}
```

## Python: __eq__ and __hash__

Python follows the same rule: objects that compare equal must have the same hash. Python enforces part of it for you. If a class defines `__eq__` without defining `__hash__`, Python sets `__hash__` to `None`, making instances unhashable, so they cannot be dict keys or set members by accident.

```python
class Money:
    def __init__(self, amount_paise: int, currency: str):
        self._amount = amount_paise
        self._currency = currency

    def __eq__(self, other):
        if not isinstance(other, Money):
            return NotImplemented
        return (self._amount, self._currency) == (other._amount, other._currency)

    def __hash__(self):
        return hash((self._amount, self._currency))
```

Returning `NotImplemented` (not `False`) for other types lets Python try the other operand's comparison. The cleanest option is a frozen dataclass, which generates `__init__`, `__eq__` and `__hash__` and blocks attribute assignment:

```python
from dataclasses import dataclass

@dataclass(frozen=True)
class Money:
    amount_paise: int
    currency: str

prices = {Money(10000, "INR"): "basic plan"}
print(prices[Money(10000, "INR")])  # works: equal and same hash
```

## Why mutable keys break hash maps

Suppose a key's fields change after it is inserted. Its hash code changes, but the map still keeps it in the old bucket. Lookups now search the new bucket and fail, and the entry is effectively lost while still taking memory.

```python
key = [1, 2]
# d = {key: "x"}   # TypeError: unhashable type: 'list'
```

Python refuses lists as keys for exactly this reason; tuples of immutable items are allowed. Java will let you use a mutable object as a key, and the bug appears later. The rule: **use only immutable values, or at least never change the fields used in equals and hashCode, for keys and set members.**

## Writing immutable classes

An immutable object cannot change after construction. Benefits:

- Safe to share between threads without locks.
- Safe as map keys and set members.
- Easier to reason about: no method can surprise you by changing it.
- Can be cached and reused freely.

The recipe in Java:

1. Make the class `final` (or use a record).
2. Make all fields `private final`.
3. Provide no setters; "change" methods return a new object.
4. Copy mutable inputs in the constructor and mutable outputs in getters (defensive copies).

```java
public final class Order {
    private final List<String> items;

    public Order(List<String> items) {
        this.items = List.copyOf(items);   // defensive, unmodifiable copy
    }

    public List<String> items() {
        return items;                       // already unmodifiable
    }

    public Order withItem(String item) {
        List<String> next = new ArrayList<>(items);
        next.add(item);
        return new Order(next);
    }
}
```

Without the copy, a caller could keep a reference to the original list and change the order's contents from outside. Note that a record with a `List` component is only shallowly immutable unless you copy the list in a compact constructor.

In Python, immutability is by convention plus tools: frozen dataclasses, `NamedTuple`, tuples and `frozenset`. A frozen dataclass holding a list is still shallowly mutable, because the list itself can change; use a tuple instead.

## Value objects in design

In domain-driven design, a value object is defined by its values, not by an identity: money, a date range, an address, coordinates. Value objects should be immutable and compared by value. Entities, such as a customer or an order, have an identity that stays the same while their attributes change, and are usually compared by id. Saying "Money is a value object, so I made it immutable with value equality; Customer is an entity compared by id" is a strong signal in LLD rounds.

## Interview questions

1. **What is the difference between `==` and `equals` in Java?** `==` compares references (identity) for objects; `equals` compares logical value when the class overrides it.
2. **Why must you override hashCode when overriding equals?** Equal objects must have equal hash codes, or hash-based collections put them in different buckets and lookups fail.
3. **Can two unequal objects have the same hash code?** Yes, that is a collision; the map then uses equals to tell them apart.
4. **Why can't a Python list be a dictionary key?** Lists are mutable, so their hash could change while stored; Python makes them unhashable.
5. **How do you make a class immutable in Java?** Final class, private final fields, no setters, defensive copies of mutable inputs and outputs, or a record with copied components.
6. **What happens if you change a field used in hashCode after putting the object in a HashSet?** The set can no longer find it with contains or remove, though it still holds it.

## Further reading

- [Java SE 21: java.lang.Object](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Object.html) - the official equals and hashCode contracts.
- [Python data model](https://docs.python.org/3/reference/datamodel.html) - how `__eq__` and `__hash__` work together.
