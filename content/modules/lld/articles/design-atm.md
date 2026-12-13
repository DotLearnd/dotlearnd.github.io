---
title: Design an ATM
summary: Design an ATM with the State pattern for card, PIN and transaction steps, a cash dispenser that picks notes greedily, and a bank interface that keeps withdrawals safe when the network or the cash drawer fails.
level: intermediate
minutes: 15
---
An ATM is the classic **State pattern** question. The same button does different things depending on whether a card is inserted or a PIN has been checked, and the hard parts are the edge cases: wrong PINs, not enough notes, and the bank saying yes but the cash drawer jamming. After this article you can model the states, write the session and the note dispenser in four languages, and explain how money stays consistent when something fails halfway.

## Step 1: Clarify requirements

- *Which operations?* Check balance and withdraw cash. Deposits and transfers are good extensions to mention.
- *Who owns the money?* The bank. The ATM never stores balances; it asks the bank to authorise and record every transaction.
- *Which notes?* For example 2000, 500, 200 and 100. The ATM must dispense an exact amount or refuse.
- *Security?* Three wrong PINs keep the card. A session times out if the customer walks away.
- *Failures?* Network down, not enough cash, dispenser jam.

**Non-functional:** a customer must never be charged for cash they did not get, and must never get cash they were not charged for.

## Step 2: Entities

| Entity | Responsibility |
|---|---|
| `Atm` | Holds the current state and the hardware; forwards each user action to the state |
| `AtmState` (interface) | `insertCard`, `enterPin`, `withdraw`, `cancel`; each state answers differently |
| `IdleState`, `CardInsertedState`, `AuthenticatedState` | The concrete states |
| `CashDispenser` | Counts notes by denomination and works out which notes to give |
| `CardReader`, `Keypad`, `Screen` | Hardware wrappers, so the logic can be tested without a real machine |
| `BankService` (interface) | `verifyPin`, `balance`, `debit`, `reverse`; the network call to the bank |
| `Transaction` | Id, type, amount, status; written to a local journal |

## Step 3: States and transitions

```flow
title: ATM session states
Idle -> Card inserted: insert card
Card inserted -> Authenticated: correct PIN
Card inserted -> Card inserted: wrong PIN, tries left
Card inserted -> Idle: third wrong PIN, card kept
Authenticated -> Authenticated: withdraw or balance
Authenticated -> Idle: cancel or timeout, card returned
Card inserted -> Idle: cancel, card returned
note: The Atm object never checks which state it is in; it calls the same method on whatever state is current.
```

Without the pattern you get methods like `withdraw()` that start with `if (!cardInserted) … else if (!pinOk) …`, repeated in every operation. With it, `IdleState.withdraw` simply says "insert a card first", and the logic for each step lives in one class.

## Step 4: Dispensing notes

Given an amount and the notes in the drawer, pick notes from the largest down, using as many of each as you need and have. With an unlimited supply of each note, this **greedy** choice is always right for standard currency denominations.

A real drawer runs out of some notes, and then greedy can miss an answer. Ask for 600 when the drawer holds one 500 and three 200s: greedy takes the 500 and is stuck at 100, yet three 200s would work. Because an ATM has only four or five note types, a real one falls back to a tiny search (try one fewer of the larger note and repeat) when greedy fails. The code below keeps the greedy version so the state logic stays readable.

If the greedy pass cannot make the exact amount, refuse before touching the bank. Only reduce the drawer counts *after* the bank has debited the account and the notes are physically out.

## Step 5: Key code

```python
class BankService:
    """Stands in for the bank's network API."""
    def __init__(self):
        self.pins, self.balances = {"4111": "1234"}, {"4111": 12_000}
    def verify_pin(self, card, pin):
        return self.pins.get(card) == pin
    def balance(self, card):
        return self.balances[card]
    def debit(self, card, amount):
        if self.balances[card] < amount:
            return False
        self.balances[card] -= amount
        return True

class CashDispenser:
    def __init__(self, notes):
        self.notes = dict(sorted(notes.items(), reverse=True))  # note -> count
    def plan(self, amount):
        out = {}
        for note, count in self.notes.items():
            take = min(amount // note, count)
            if take:
                out[note] = take
                amount -= take * note
        return out if amount == 0 else None
    def dispense(self, plan):
        for note, n in plan.items():
            self.notes[note] -= n

class State:
    def __init__(self, atm):
        self.atm = atm
    def insert_card(self, card): return "card already inside"
    def enter_pin(self, pin): return "insert a card first"
    def withdraw(self, amount): return "insert a card first"
    def cancel(self):
        self.atm.card = None
        self.atm.state = Idle(self.atm)
        return "card returned"

class Idle(State):
    def insert_card(self, card):
        self.atm.card, self.atm.tries = card, 0
        self.atm.state = CardInserted(self.atm)
        return "enter PIN"
    def cancel(self): return "nothing to cancel"

class CardInserted(State):
    def enter_pin(self, pin):
        if self.atm.bank.verify_pin(self.atm.card, pin):
            self.atm.state = Authenticated(self.atm)
            return "choose an option"
        self.atm.tries += 1
        if self.atm.tries >= 3:
            self.atm.card, self.atm.state = None, Idle(self.atm)
            return "card kept, contact your bank"
        return f"wrong PIN, {3 - self.atm.tries} tries left"

class Authenticated(State):
    def withdraw(self, amount):
        plan = self.atm.dispenser.plan(amount)
        if plan is None:
            return "cannot make that amount with notes available"
        if not self.atm.bank.debit(self.atm.card, amount):
            return "insufficient funds"
        self.atm.dispenser.dispense(plan)
        return "take cash: " + ", ".join(f"{n}x{note}" for note, n in plan.items())
    def enter_pin(self, pin): return "already signed in"

class Atm:
    def __init__(self, bank, dispenser):
        self.bank, self.dispenser = bank, dispenser
        self.card, self.tries = None, 0
        self.state = Idle(self)
    def insert_card(self, card): return self.state.insert_card(card)
    def enter_pin(self, pin): return self.state.enter_pin(pin)
    def withdraw(self, amount): return self.state.withdraw(amount)
    def cancel(self): return self.state.cancel()

atm = Atm(BankService(), CashDispenser({2000: 2, 500: 5, 100: 10}))
print(atm.withdraw(500))        # insert a card first
print(atm.insert_card("4111"))  # enter PIN
print(atm.enter_pin("0000"))    # wrong PIN, 2 tries left
print(atm.enter_pin("1234"))    # choose an option
print(atm.withdraw(2700))       # take cash: 1x2000, 1x500, 2x100
print(atm.withdraw(50))         # cannot make that amount with notes available
print(atm.cancel())             # card returned
```

```cpp
#include <iostream>
#include <map>
#include <memory>
#include <optional>
#include <string>
using namespace std;

struct BankService {
    map<string, string> pins{{"4111", "1234"}};
    map<string, long> balances{{"4111", 12000}};
    bool verifyPin(const string& card, const string& pin) { return pins[card] == pin; }
    bool debit(const string& card, long amount) {
        if (balances[card] < amount) return false;
        balances[card] -= amount;
        return true;
    }
};

class CashDispenser {
    map<int, int, greater<int>> notes;  // largest note first
public:
    explicit CashDispenser(map<int, int, greater<int>> n) : notes(std::move(n)) {}
    optional<map<int, int, greater<int>>> plan(long amount) const {
        map<int, int, greater<int>> out;
        for (auto [note, count] : notes) {
            long take = min<long>(amount / note, count);
            if (take) { out[note] = (int)take; amount -= take * note; }
        }
        if (amount != 0) return nullopt;
        return out;
    }
    void dispense(const map<int, int, greater<int>>& p) { for (auto [note, n] : p) notes[note] -= n; }
};

class Atm;
struct State {
    Atm& atm;
    explicit State(Atm& a) : atm(a) {}
    virtual ~State() = default;
    virtual string insertCard(const string&) { return "card already inside"; }
    virtual string enterPin(const string&) { return "insert a card first"; }
    virtual string withdraw(long) { return "insert a card first"; }
    virtual string cancel();
};

class Atm {
public:
    BankService& bank;
    CashDispenser& dispenser;
    string card;
    int tries = 0;
    unique_ptr<State> state;
    Atm(BankService& b, CashDispenser& d);
    template <typename S> void become() { state = make_unique<S>(*this); }
    string insertCard(const string& c) { return state->insertCard(c); }
    string enterPin(const string& p) { return state->enterPin(p); }
    string withdraw(long a) { return state->withdraw(a); }
    string cancel() { return state->cancel(); }
};

struct Idle : State {
    using State::State;
    string insertCard(const string& c) override;
    string cancel() override { return "nothing to cancel"; }
};
struct CardInserted : State {
    using State::State;
    string enterPin(const string& pin) override;
};
struct Authenticated : State {
    using State::State;
    string enterPin(const string&) override { return "already signed in"; }
    string withdraw(long amount) override {
        auto p = atm.dispenser.plan(amount);
        if (!p) return "cannot make that amount with notes available";
        if (!atm.bank.debit(atm.card, amount)) return "insufficient funds";
        atm.dispenser.dispense(*p);
        string s = "take cash:";
        for (auto [note, n] : *p) s += " " + to_string(n) + "x" + to_string(note);
        return s;
    }
};

Atm::Atm(BankService& b, CashDispenser& d) : bank(b), dispenser(d) { become<Idle>(); }

// Each transition replaces the current state object, so the returned
// string is built before become() is called.
string State::cancel() { atm.card.clear(); atm.become<Idle>(); return "card returned"; }
string Idle::insertCard(const string& c) {
    atm.card = c; atm.tries = 0; atm.become<CardInserted>(); return "enter PIN";
}
string CardInserted::enterPin(const string& pin) {
    Atm& a = atm;
    if (a.bank.verifyPin(a.card, pin)) { a.become<Authenticated>(); return "choose an option"; }
    if (++a.tries >= 3) { a.card.clear(); a.become<Idle>(); return "card kept, contact your bank"; }
    return "wrong PIN, " + to_string(3 - a.tries) + " tries left";
}

int main() {
    BankService bank;
    CashDispenser cash({{2000, 2}, {500, 5}, {100, 10}});
    Atm atm(bank, cash);
    cout << atm.withdraw(500) << "\n" << atm.insertCard("4111") << "\n"
         << atm.enterPin("0000") << "\n" << atm.enterPin("1234") << "\n"
         << atm.withdraw(2700) << "\n" << atm.withdraw(50) << "\n" << atm.cancel() << "\n";
}
```

```java
import java.util.*;

class BankService {
    private final Map<String, String> pins = Map.of("4111", "1234");
    private final Map<String, Long> balances = new HashMap<>(Map.of("4111", 12_000L));
    boolean verifyPin(String card, String pin) { return pin.equals(pins.get(card)); }
    synchronized boolean debit(String card, long amount) {
        if (balances.get(card) < amount) return false;
        balances.merge(card, -amount, Long::sum);
        return true;
    }
}

class CashDispenser {
    private final TreeMap<Integer, Integer> notes = new TreeMap<>(Comparator.reverseOrder());
    CashDispenser(Map<Integer, Integer> n) { notes.putAll(n); }
    Optional<Map<Integer, Integer>> plan(long amount) {
        Map<Integer, Integer> out = new LinkedHashMap<>();
        for (var e : notes.entrySet()) {
            int take = (int) Math.min(amount / e.getKey(), e.getValue());
            if (take > 0) { out.put(e.getKey(), take); amount -= (long) take * e.getKey(); }
        }
        return amount == 0 ? Optional.of(out) : Optional.empty();
    }
    void dispense(Map<Integer, Integer> plan) { plan.forEach((note, n) -> notes.merge(note, -n, Integer::sum)); }
}

abstract class State {
    protected final Atm atm;
    State(Atm atm) { this.atm = atm; }
    String insertCard(String card) { return "card already inside"; }
    String enterPin(String pin) { return "insert a card first"; }
    String withdraw(long amount) { return "insert a card first"; }
    String cancel() { atm.card = null; atm.state = new Idle(atm); return "card returned"; }
}

class Idle extends State {
    Idle(Atm atm) { super(atm); }
    String insertCard(String card) { atm.card = card; atm.tries = 0; atm.state = new CardInserted(atm); return "enter PIN"; }
    String cancel() { return "nothing to cancel"; }
}

class CardInserted extends State {
    CardInserted(Atm atm) { super(atm); }
    String enterPin(String pin) {
        if (atm.bank.verifyPin(atm.card, pin)) { atm.state = new Authenticated(atm); return "choose an option"; }
        if (++atm.tries >= 3) { atm.card = null; atm.state = new Idle(atm); return "card kept, contact your bank"; }
        return "wrong PIN, " + (3 - atm.tries) + " tries left";
    }
}

class Authenticated extends State {
    Authenticated(Atm atm) { super(atm); }
    String enterPin(String pin) { return "already signed in"; }
    String withdraw(long amount) {
        var plan = atm.dispenser.plan(amount);
        if (plan.isEmpty()) return "cannot make that amount with notes available";
        if (!atm.bank.debit(atm.card, amount)) return "insufficient funds";
        atm.dispenser.dispense(plan.get());
        StringBuilder sb = new StringBuilder("take cash:");
        plan.get().forEach((note, n) -> sb.append(" ").append(n).append("x").append(note));
        return sb.toString();
    }
}

public class Atm {
    final BankService bank; final CashDispenser dispenser;
    String card; int tries; State state;
    Atm(BankService bank, CashDispenser dispenser) { this.bank = bank; this.dispenser = dispenser; state = new Idle(this); }
    String insertCard(String c) { return state.insertCard(c); }
    String enterPin(String p) { return state.enterPin(p); }
    String withdraw(long a) { return state.withdraw(a); }
    String cancel() { return state.cancel(); }

    public static void main(String[] args) {
        Atm atm = new Atm(new BankService(), new CashDispenser(Map.of(2000, 2, 500, 5, 100, 10)));
        System.out.println(atm.withdraw(500));
        System.out.println(atm.insertCard("4111"));
        System.out.println(atm.enterPin("0000"));
        System.out.println(atm.enterPin("1234"));
        System.out.println(atm.withdraw(2700));
        System.out.println(atm.withdraw(50));
        System.out.println(atm.cancel());
    }
}
```

```javascript
class BankService {
  constructor() { this.pins = { 4111: '1234' }; this.balances = { 4111: 12000 }; }
  verifyPin(card, pin) { return this.pins[card] === pin; }
  debit(card, amount) {
    if (this.balances[card] < amount) return false;
    this.balances[card] -= amount;
    return true;
  }
}

class CashDispenser {
  constructor(notes) { this.notes = new Map([...Object.entries(notes)].map(([k, v]) => [+k, v]).sort((a, b) => b[0] - a[0])); }
  plan(amount) {
    const out = new Map();
    for (const [note, count] of this.notes) {
      const take = Math.min(Math.floor(amount / note), count);
      if (take) { out.set(note, take); amount -= take * note; }
    }
    return amount === 0 ? out : null;
  }
  dispense(plan) { for (const [note, n] of plan) this.notes.set(note, this.notes.get(note) - n); }
}

class State {
  constructor(atm) { this.atm = atm; }
  insertCard() { return 'card already inside'; }
  enterPin() { return 'insert a card first'; }
  withdraw() { return 'insert a card first'; }
  cancel() { this.atm.card = null; this.atm.state = new Idle(this.atm); return 'card returned'; }
}

class Idle extends State {
  insertCard(card) { Object.assign(this.atm, { card, tries: 0 }); this.atm.state = new CardInserted(this.atm); return 'enter PIN'; }
  cancel() { return 'nothing to cancel'; }
}

class CardInserted extends State {
  enterPin(pin) {
    const a = this.atm;
    if (a.bank.verifyPin(a.card, pin)) { a.state = new Authenticated(a); return 'choose an option'; }
    if (++a.tries >= 3) { a.card = null; a.state = new Idle(a); return 'card kept, contact your bank'; }
    return `wrong PIN, ${3 - a.tries} tries left`;
  }
}

class Authenticated extends State {
  enterPin() { return 'already signed in'; }
  withdraw(amount) {
    const a = this.atm, plan = a.dispenser.plan(amount);
    if (!plan) return 'cannot make that amount with notes available';
    if (!a.bank.debit(a.card, amount)) return 'insufficient funds';
    a.dispenser.dispense(plan);
    return 'take cash: ' + [...plan].map(([note, n]) => `${n}x${note}`).join(', ');
  }
}

class Atm {
  constructor(bank, dispenser) { Object.assign(this, { bank, dispenser, card: null, tries: 0 }); this.state = new Idle(this); }
  insertCard(c) { return this.state.insertCard(c); }
  enterPin(p) { return this.state.enterPin(p); }
  withdraw(a) { return this.state.withdraw(a); }
  cancel() { return this.state.cancel(); }
}

const atm = new Atm(new BankService(), new CashDispenser({ 2000: 2, 500: 5, 100: 10 }));
console.log(atm.withdraw(500));        // insert a card first
console.log(atm.insertCard('4111'));   // enter PIN
console.log(atm.enterPin('0000'));     // wrong PIN, 2 tries left
console.log(atm.enterPin('1234'));     // choose an option
console.log(atm.withdraw(2700));       // take cash: 1x2000, 1x500, 2x100
console.log(atm.withdraw(50));         // cannot make that amount with notes available
console.log(atm.cancel());             // card returned
```

Notice the order inside `withdraw`: plan the notes first (cheap, local, no side effects), then debit at the bank, then dispense. Refusing early means we never debit for an amount the drawer cannot pay.

## Step 6: When something fails halfway

The worst case: the bank debits the account, then the dispenser jams. The customer was charged and got nothing. The fix has three parts:

1. **Journal first.** Before calling the bank, write a `Transaction` with status `PENDING` to the ATM's local storage. Update it to `DEBITED`, then `DISPENSED`.
2. **Reverse on failure.** If dispensing fails, send a `reverse(transactionId)` to the bank. If the network is down, the journal still holds the `DEBITED` entry, and a background job retries the reversal until the bank confirms.
3. **Idempotent requests.** Every bank call carries the transaction id, so a retried debit or reversal is applied at most once. This is the same idea as an idempotency key in a payment API.

If the network fails *during* the debit call, the ATM does not know whether the bank applied it. It never dispenses in that case; it marks the transaction uncertain and asks the bank later, reversing if the debit went through.

## Step 7: Security and timeouts

- The PIN never leaves the ATM in plain text; the keypad encrypts it (a PIN block) and only the bank can check it.
- Three wrong PINs and the card is kept. The count lives in the session here, but the bank also counts failures per card so that trying three ATMs does not help.
- An idle timer returns the card and goes back to `Idle` if nothing is pressed for, say, 30 seconds. With the State pattern this is just one more event that every state handles the same way, like `cancel`.

## Interview questions

**Q:** Why use the State pattern for an ATM?

Every action depends on where the session is. Each state class answers each action for itself, so there are no repeated `if (cardInserted && pinOk)` checks, and adding a state such as "choosing receipt" means adding one class.

**Q:** How does the dispenser choose notes?

Greedily from the largest note down, limited by how many of each the drawer holds. When a note runs short greedy can miss a valid mix, so a small search over the four or five note types backs it up; if no mix makes the exact amount, the ATM refuses before contacting the bank.

**Q:** What if the account is debited but the cash does not come out?

The ATM records each step in a local journal and sends a reversal for that transaction id. If the network is down, a background job keeps retrying the reversal, and the bank applies it only once because requests are idempotent.

**Q:** Where is the account balance stored?

At the bank, never in the ATM. The ATM is a client that asks the bank to verify PINs and to debit accounts, so balances stay correct across every ATM and channel.

**Q:** How would you add deposits?

Add a deposit operation to the authenticated state, a `CashAcceptor` that counts and validates notes, and a bank call that credits the account, usually as pending until the notes are checked.

**Q:** How do you test this without a real machine?

Hardware sits behind interfaces (`CardReader`, `CashDispenser`, `BankService`), so tests plug in fakes and drive the states directly, including failures such as a jam or a network timeout.

## Further reading

- [Refactoring.Guru: State pattern](https://refactoring.guru/design-patterns/state)
- [Wikipedia: Change-making problem](https://en.wikipedia.org/wiki/Change-making_problem)
- [Stripe docs: Idempotent requests](https://docs.stripe.com/api/idempotent_requests)
