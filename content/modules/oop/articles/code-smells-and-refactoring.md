---
title: Code smells and refactoring
summary: How to spot design problems in real code and fix them safely - the common smells (long methods, large classes, duplication, feature envy, primitive obsession, long parameter lists, switch on type), the refactorings that fix them, working with tests, and how to handle "review this code" interview rounds.
level: intermediate
minutes: 16
---
Knowing SOLID and design patterns is useful, but most real work is improving code that already exists. Some interviews test this directly: you get 80 lines of working but messy code and are asked to review or refactor it. Others test it indirectly in LLD follow-ups. This lesson covers the smells you should recognise, the refactorings that fix them, and a safe process for changing code without breaking it.

## What a code smell is

A code smell is a surface sign that the design may be wrong. It is not always a bug, and not every smell needs fixing. The skill is to notice it, explain the cost (harder to change, easy to break, hard to test), and choose whether a fix is worth it now.

Refactoring means changing the structure of code without changing its behaviour. Martin Fowler's book of that name popularised the catalogue of smells and refactorings used below, and Refactoring Guru presents them in a free, readable form.

## The process: small steps with tests

1. **Make sure tests cover the behaviour you are about to touch.** If there are none, write a few "characterisation tests" that record what the code does today, even if the behaviour looks odd.
2. **Change one thing at a time:** rename, extract, move. Run the tests after each step.
3. **Commit often**, so any step can be undone.
4. **Separate refactoring from behaviour changes.** A pull request that both restructures and changes logic is hard to review.

IDEs automate many refactorings (rename, extract method, inline, move) safely. Use them.

## Smell: long method

A method that does many things is hard to read and test. Signs: comments that label sections, deep nesting, many local variables.

```python
def checkout(cart, user):
    # validate
    if not cart.items:
        raise ValueError("empty cart")
    # compute total
    total = 0
    for item in cart.items:
        total += item.price * item.qty
    if user.is_member:
        total *= 0.9
    # charge and notify
    payment_id = gateway.charge(user.card_token, total)
    mailer.send(user.email, f"Paid {total:.2f}")
    return payment_id
```

**Fix: Extract Method.** Each commented section becomes a well-named function.

```python
def checkout(cart, user):
    ensure_not_empty(cart)
    total = order_total(cart, user)
    payment_id = gateway.charge(user.card_token, total)
    send_receipt(user, total)
    return payment_id

def order_total(cart, user):
    subtotal = sum(item.price * item.qty for item in cart.items)
    return subtotal * 0.9 if user.is_member else subtotal
```

Now `order_total` can be tested without a payment gateway.

## Smell: large class (god object)

A class with dozens of fields and methods covering many responsibilities, such as an `OrderManager` that validates, prices, stores, emails and reports. It changes for many reasons, which breaks the single responsibility principle.

**Fix: Extract Class.** Move each cohesive group of fields and methods into its own class (`PriceCalculator`, `OrderRepository`, `ReceiptSender`) and have the original delegate to them.

## Smell: duplicated code

The same logic in two places will drift apart: one copy gets a bug fix and the other does not.

**Fix:** Extract Method or Extract Class for the shared part, or move it into a common place both callers use. Be careful with code that only looks the same but represents different rules; merging those creates coupling. A useful test: if one copy changes, must the other change too?

## Smell: long parameter list

```java
createUser(String first, String last, String email, String phone,
           String street, String city, String pin, boolean marketing)
```

Long lists are easy to call in the wrong order and hard to extend.

**Fix: Introduce Parameter Object** (an `Address` class) or **Preserve Whole Object** (pass the object instead of picking its fields). Builders help when many parameters are optional.

## Smell: primitive obsession

Using raw strings and numbers for domain ideas: an email as a `String`, money as a `double`, a status as `"A"`, `"P"` or `"C"`. Validation gets repeated everywhere and mistakes slip through (adding rupees to dollars, or using floating point for currency).

**Fix: Replace Primitive with Object.** Create small value types such as `Email`, `Money` and an `OrderStatus` enum that validate once in the constructor.

## Smell: feature envy

A method that uses another object's data more than its own.

```java
// In ReportService
double discount(Customer c) {
    return c.getOrders().size() > 10 && c.getYearsActive() > 2 ? 0.15 : 0.0;
}
```

**Fix: Move Method** to the class whose data it uses (`customer.loyaltyDiscount()`). Data and the behaviour that depends on it belong together.

## Smell: switch on type

The same `switch` or `if` chain on a type code appears in several places.

```java
double area(Shape s) {
    switch (s.type) {
        case CIRCLE: return Math.PI * s.r * s.r;
        case SQUARE: return s.side * s.side;
        default: throw new IllegalArgumentException();
    }
}
```

Adding a new shape means finding and editing every switch.

**Fix: Replace Conditional with Polymorphism.** Each shape class implements `area()`. A single switch in one factory is fine; the smell is the same switch repeated across the codebase. In languages with sealed types and exhaustive matching, a switch can be acceptable because the compiler finds every place to update.

## Other smells worth naming

- **Data class:** a class with only fields and getters while all logic lives elsewhere. Move behaviour onto it.
- **Shotgun surgery:** one change requires edits in many classes. Gather the related code together.
- **Divergent change:** one class changes for many unrelated reasons. Split it.
- **Message chains:** `order.getCustomer().getAddress().getCity().getName()` couples the caller to a whole structure. Add a method closer to the data (Hide Delegate).
- **Speculative generality:** abstractions, hooks and parameters added "in case we need them". Remove them until there is a real need.
- **Comments explaining unclear code:** often a sign to rename or extract instead. Comments explaining why are still valuable.
- **Magic numbers:** unexplained constants such as `0.9`. Name them (`MEMBER_DISCOUNT`).

## Handling a "review this code" round

Interviewers want structured thinking, not a list of every nitpick.

1. **Understand first:** say what the code does and ask about anything unclear.
2. **Correctness and risk first:** bugs, missing error handling, security issues (unvalidated input, secrets in code), concurrency problems.
3. **Then design:** the two or three smells that most hurt change and testing, with the refactoring you would apply.
4. **Then readability:** names, constants, small style points, briefly.
5. **Prioritise:** "If I had an hour, I would add tests around pricing, extract the total calculation, and replace the status strings with an enum."
6. **Stay kind:** phrase points as suggestions with reasons, the way you would review a teammate's code.

## Interview questions

1. **What is refactoring, and how is it different from rewriting?** Changing structure without changing behaviour, in small tested steps; a rewrite replaces code wholesale and changes risk entirely.
2. **How do you refactor code that has no tests?** Write characterisation tests for current behaviour first, then make small changes, running the tests after each.
3. **What is feature envy and how do you fix it?** A method that mostly uses another class's data; move it to that class.
4. **Why is primitive obsession risky for money?** Floating-point errors and mixed currencies; a Money value type with integer minor units and a currency prevents both.
5. **When is a switch statement fine and when is it a smell?** Fine once in a factory or with exhaustive sealed types; a smell when the same type switch is repeated across the code.
6. **You are given messy code to review in 20 minutes. How do you organise your feedback?** Understand it, then correctness and security, then the top design smells with refactorings, then readability, ending with priorities.

## Further reading

- [Refactoring Guru: code smells](https://refactoring.guru/refactoring/smells) - a free catalogue of smells with matching refactorings and examples.
- [Martin Fowler: Refactoring catalogue](https://refactoring.com/catalog/) - short definitions of the standard refactorings.
