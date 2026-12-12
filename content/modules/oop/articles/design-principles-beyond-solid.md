---
title: Design principles beyond SOLID - DRY, KISS, YAGNI, Law of Demeter, coupling and cohesion
summary: The other principles interviewers expect you to name and apply - DRY, KISS, YAGNI, the Law of Demeter, high cohesion and low coupling, composition over inheritance, and "tell, don't ask" - each with a bad and a fixed example and the code smells that point to them.
level: intermediate
minutes: 15
---
SOLID gets the attention, but in real code reviews and LLD interviews you hear other principles just as often: "this isn't DRY", "you aren't going to need that", "this method knows too much about other objects". They are simpler than SOLID and easier to apply every day. This lesson covers each one with a short example, explains when **not** to follow it blindly, and lists the code smells that tell you a principle is being broken. Together with SOLID they give you a shared vocabulary for explaining why one design is better than another, which is what interviewers are really listening for.

## DRY: don't repeat yourself

**Every piece of knowledge should have one authoritative place in the system.** If the GST rate is written in five files, a rate change needs five edits, and someone will miss one.

Bad:

```python
def invoice_total(items):
    return sum(i.price for i in items) * 1.18

def cart_preview(items):
    return round(sum(i.price for i in items) * 1.18, 2)
```

Better:

```python
GST_RATE = 0.18

def with_gst(amount):
    return amount * (1 + GST_RATE)

def invoice_total(items):
    return with_gst(sum(i.price for i in items))

def cart_preview(items):
    return round(invoice_total(items), 2)
```

**Do not overdo it.** Two pieces of code that look the same but represent different knowledge should stay separate. If "minimum password length" and "minimum username length" both happen to be 8 today, merging them into one constant couples two rules that will change for different reasons. A common rule of thumb is to wait for the third repetition before extracting (the "rule of three").

## KISS: keep it simple

**Prefer the simplest design that solves today's problem clearly.** A plain loop that everyone can read beats a clever one-liner of chained lambdas. A dictionary beats a custom plugin framework when there are three cases. In interviews, simple, readable code with good names scores better than showing off every pattern you know.

## YAGNI: you aren't gonna need it

**Do not build features or abstractions for requirements you only imagine.** Adding a generic `PaymentProcessorFactoryProvider` "in case we add ten more gateways" costs time now, adds code to maintain, and usually guesses the future wrong. Build for what is required, keep the code easy to change, and add the abstraction when the second real case arrives.

YAGNI does not mean ignoring quality. Tests, clean names and small functions are what make later changes cheap, so they are not "extra features".

## High cohesion, low coupling

- **Cohesion** is how closely the responsibilities inside one class or module belong together. A `PdfInvoiceRenderer` that only renders invoices is highly cohesive. A `Utils` class with date parsing, email sending and tax rules has low cohesion.
- **Coupling** is how much one module depends on the details of another. If changing `Order`'s internal list forces changes in `Shipping`, `Billing` and `Reports`, coupling is high.

Aim for **high cohesion and low coupling**: each class does one coherent job, and talks to others through small, stable interfaces. Most other principles (single responsibility, Law of Demeter, dependency inversion) are ways of achieving this.

## The Law of Demeter (principle of least knowledge)

**A method should talk only to its close friends:** its own object, its parameters, objects it creates, and its own fields. It should not reach through one object to get another and then call that.

Bad, a "train wreck" of calls:

```java
double fee = order.getCustomer().getWallet().getBalance() > total ? 0 : lateFee;
order.getCustomer().getWallet().deduct(total);
```

This code knows that orders have customers, customers have wallets, and how wallets work. Change any of those and this breaks.

Better:

```java
boolean paid = order.chargeCustomer(total);
```

and inside `Order`, `chargeCustomer` asks the customer, who asks the wallet. Each class knows only its neighbour. This is closely related to **tell, don't ask**: tell an object to do something instead of asking for its data and making the decision yourself.

```python
# Ask (logic lives outside the account)
if account.balance >= amount:
    account.balance -= amount

# Tell (the account protects its own rules)
account.withdraw(amount)   # raises InsufficientFunds if needed
```

## Composition over inheritance

**Prefer building behaviour by combining objects (has-a) over extending classes (is-a)**, unless the subclass truly is a kind of the parent and will keep every promise the parent makes (the Liskov substitution principle).

Inheritance trees grow awkward fast: `Bird`, then `FlyingBird` and `SwimmingBird`, then a duck needs both. With composition, a bird *has* a movement strategy:

```python
class Fly:
    def move(self): return "flies"

class Swim:
    def move(self): return "swims"

class Bird:
    def __init__(self, name, *movements):
        self.name, self.movements = name, movements
    def move(self):
        return f"{self.name} " + " and ".join(m.move() for m in self.movements)

print(Bird("Duck", Fly(), Swim()).move())   # Duck flies and swims
print(Bird("Penguin", Swim()).move())       # Penguin swims
```

Behaviour can be mixed freely and even changed at runtime. This is the idea behind the strategy and decorator patterns.

## Code smells that point to these principles

| Smell | Principle it breaks | Fix |
|---|---|---|
| Duplicated code | DRY | Extract a function or constant |
| Long method | KISS, single responsibility | Split into named steps |
| Large class / God object | Cohesion | Split by responsibility |
| Feature envy (a method uses another class's data more than its own) | Tell, don't ask | Move the method to that class |
| Message chains (`a.b().c().d()`) | Law of Demeter | Add a method on the nearest object |
| Shotgun surgery (one change edits many classes) | Low coupling, DRY | Gather the knowledge in one place |
| Speculative generality (unused hooks and parameters) | YAGNI | Delete it |
| Refused bequest (a subclass ignores what it inherits) | Composition over inheritance | Use composition instead |

## When principles conflict

They do conflict. DRY can increase coupling (two modules now share a helper). KISS can argue against an abstraction that SOLID recommends. In an interview, say the trade-off out loud: "I could extract an interface here for open/closed, but with one implementation that's YAGNI, so I'll keep it concrete and extract it when a second payment provider arrives." That sentence shows judgment, which is worth more than reciting definitions.

## Interview questions

**Q:** What is the Law of Demeter? Give an example of breaking it.

A method should call methods only on itself, its parameters, objects it creates and its fields. `order.getCustomer().getAddress().getCity()` breaks it, because the caller depends on the internal structure of three classes.

**Q:** When is applying DRY a mistake?

When the duplicated code represents different knowledge that only looks the same today. Merging it couples rules that will change for different reasons.

**Q:** Explain cohesion and coupling.

Cohesion measures how related the responsibilities within a module are; coupling measures how much modules depend on each other's internals. Good designs have high cohesion and low coupling.

**Q:** Why prefer composition over inheritance?

Composition combines small behaviours flexibly and avoids deep, fragile hierarchies, and it can change behaviour at runtime. Use inheritance only for a true is-a relationship that keeps the parent's contract.

## Further reading

- [Yagni (Martin Fowler)](https://martinfowler.com/bliki/Yagni.html) what YAGNI means and what it does not
- [Code smells (Refactoring.Guru)](https://refactoring.guru/refactoring/smells) a catalogue of smells with refactorings for each
