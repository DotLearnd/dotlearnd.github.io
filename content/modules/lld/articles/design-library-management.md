---
title: Design a library management system
summary: Design a library system that separates a book title from its physical copies, handles borrowing, returns, holds queues and late fines, and stays correct when two members reach for the last copy at once.
level: beginner
minutes: 14
---
A library system looks like simple CRUD, which is exactly why interviewers like it. The marks go to the candidate who spots that a *book* and a *copy of a book* are different things, who models the lending rules in one place, and who thinks about two people borrowing the last copy at the same moment. After this article you can lay out the classes, write the borrow and return flow in four languages, and handle the usual follow-ups on holds, fines and search.

## Step 1: Clarify requirements

- *Who uses it?* Members borrow and return; librarians add books, add copies and manage members. Both search the catalogue.
- *What can be borrowed?* Physical books first. Ask whether DVDs or e-books are in scope; design so another item type is easy to add.
- *What are the lending rules?* A member can hold at most 5 items, a loan lasts 14 days, and late returns cost a fine per day.
- *What about books that are all out?* Members can place a hold; when a copy comes back, it is set aside for the first person in the queue.
- *Search?* By title, author, subject or ISBN.

**Non-functional:** a copy must never be lent to two people; rules such as loan length and limits should be configurable per member type.

## Step 2: Entities

| Entity | Responsibility |
|---|---|
| `Book` | One title: ISBN, title, authors, subject. Shared by all copies |
| `BookCopy` | One physical copy with its own barcode and status (available, on loan, on hold shelf, lost) |
| `Member` | Who borrows: id, name, membership type, current loans, fines owed |
| `Loan` | Which copy, which member, borrowed date, due date, returned date |
| `Hold` | A member waiting for a title, in a first-come queue per book |
| `Catalogue` | Search indexes from title, author and subject to books |
| `LendingPolicy` | Max loans, loan days, fine per day; one per membership type |
| `Library` | The service: borrow, return, place hold, pay fine |

## Step 3: Book versus copy

The key modelling choice: `Book` is the *title* ("Clean Code, ISBN 978…"), and `BookCopy` is the *thing on the shelf* with barcode 0042. Search returns books; borrowing takes a copy.

If you merge them into one `Book` with a `quantity` field you cannot track which physical copy a member has, which one is damaged, or which one was lost. Interviewers often push on exactly this.

```flow
title: Life of one book copy
Available -> On loan: member borrows
On loan -> Available: returned, nobody waiting
On loan -> On hold shelf: returned, a hold is waiting
On hold shelf -> On loan: held member collects it
On hold shelf -> Available: hold expires, queue empty
On loan -> Lost: never returned
note: Each status change happens in one place, the Library service, so the rules stay consistent.
```

## Step 4: Lending rules

`Library.borrow(memberId, barcode)` checks, in order:

1. The copy exists and is **available**, or is on the hold shelf **for this member**.
2. The member has no unpaid fines above a limit.
3. The member is under their policy's maximum loans.
4. Create a `Loan` with due date = today + policy loan days, mark the copy on loan.

`Library.giveBack(barcode)` closes the loan, computes the fine (days late × fine per day), then either puts the copy on the hold shelf for the first member in that book's hold queue, or marks it available.

Putting these rules in a `LendingPolicy` object, chosen by membership type, is the **Strategy pattern**: a student policy and a staff policy can differ without `if` statements scattered through the service.

## Step 5: Key code

```python
from collections import deque
from dataclasses import dataclass, field
from datetime import date, timedelta

@dataclass
class LendingPolicy:
    max_loans: int = 5
    loan_days: int = 14
    fine_per_day: int = 10          # in the smallest currency unit

@dataclass
class Book:
    isbn: str
    title: str
    author: str
    holds: deque = field(default_factory=deque)

@dataclass
class BookCopy:
    barcode: str
    book: Book
    status: str = "available"       # available | on_loan | on_hold_shelf
    held_for: str | None = None

@dataclass
class Member:
    id: str
    name: str
    policy: LendingPolicy
    loans: dict = field(default_factory=dict)   # barcode -> Loan
    fines: int = 0

@dataclass
class Loan:
    copy: BookCopy
    member: Member
    due: date

class Library:
    def __init__(self):
        self.copies, self.members = {}, {}

    def add_copy(self, copy):
        self.copies[copy.barcode] = copy

    def add_member(self, m):
        self.members[m.id] = m

    def borrow(self, member_id, barcode, today):
        m, c = self.members[member_id], self.copies[barcode]
        free = c.status == "available" or (c.status == "on_hold_shelf" and c.held_for == m.id)
        if not free:
            return "copy not available"
        if m.fines > 0:
            return "pay fines first"
        if len(m.loans) >= m.policy.max_loans:
            return "loan limit reached"
        c.status, c.held_for = "on_loan", None
        m.loans[barcode] = Loan(c, m, today + timedelta(days=m.policy.loan_days))
        return f"due {m.loans[barcode].due}"

    def give_back(self, member_id, barcode, today):
        m, c = self.members[member_id], self.copies[barcode]
        loan = m.loans.pop(barcode)
        late = max(0, (today - loan.due).days)
        m.fines += late * m.policy.fine_per_day
        if c.book.holds:
            c.status, c.held_for = "on_hold_shelf", c.book.holds.popleft()
        else:
            c.status = "available"
        return f"fine {late * m.policy.fine_per_day}, copy {c.status}"

    def place_hold(self, member_id, book):
        if member_id not in book.holds:
            book.holds.append(member_id)

lib = Library()
book = Book("9780132350884", "Clean Code", "Robert C. Martin")
lib.add_copy(BookCopy("0042", book))
std = LendingPolicy()
lib.add_member(Member("asha", "Asha", std))
lib.add_member(Member("ravi", "Ravi", std))
d = date(2026, 1, 1)
print(lib.borrow("asha", "0042", d))                 # due 2026-01-15
print(lib.borrow("ravi", "0042", d))                 # copy not available
lib.place_hold("ravi", book)
print(lib.give_back("asha", "0042", date(2026, 1, 18)))  # fine 30, copy on_hold_shelf
print(lib.borrow("ravi", "0042", date(2026, 1, 18)))     # due 2026-02-01
```

```cpp
#include <deque>
#include <iostream>
#include <map>
#include <memory>
#include <string>
using namespace std;

struct LendingPolicy { int maxLoans = 5, loanDays = 14, finePerDay = 10; };

struct Book {
    string isbn, title, author;
    deque<string> holds;
};

enum class Status { Available, OnLoan, OnHoldShelf };

struct BookCopy {
    string barcode;
    Book* book;
    Status status = Status::Available;
    string heldFor;
};

struct Loan { BookCopy* copy; int dueDay; };

struct Member {
    string id, name;
    LendingPolicy policy;
    map<string, Loan> loans;
    int fines = 0;
};

class Library {
    map<string, BookCopy> copies;
    map<string, Member> members;
public:
    void addCopy(const BookCopy& c) { copies[c.barcode] = c; }
    void addMember(const Member& m) { members[m.id] = m; }

    // Days are plain integers here to keep the example short.
    string borrow(const string& memberId, const string& barcode, int today) {
        Member& m = members.at(memberId);
        BookCopy& c = copies.at(barcode);
        bool free = c.status == Status::Available ||
                    (c.status == Status::OnHoldShelf && c.heldFor == m.id);
        if (!free) return "copy not available";
        if (m.fines > 0) return "pay fines first";
        if ((int)m.loans.size() >= m.policy.maxLoans) return "loan limit reached";
        c.status = Status::OnLoan;
        c.heldFor.clear();
        int due = today + m.policy.loanDays;
        m.loans[barcode] = Loan{&c, due};
        return "due day " + to_string(due);
    }

    string giveBack(const string& memberId, const string& barcode, int today) {
        Member& m = members.at(memberId);
        BookCopy& c = copies.at(barcode);
        int late = max(0, today - m.loans.at(barcode).dueDay);
        m.loans.erase(barcode);
        m.fines += late * m.policy.finePerDay;
        if (!c.book->holds.empty()) {
            c.status = Status::OnHoldShelf;
            c.heldFor = c.book->holds.front();
            c.book->holds.pop_front();
            return "fine " + to_string(late * m.policy.finePerDay) + ", held for " + c.heldFor;
        }
        c.status = Status::Available;
        return "fine " + to_string(late * m.policy.finePerDay) + ", available";
    }

    void placeHold(const string& memberId, Book& b) { b.holds.push_back(memberId); }
};

int main() {
    Book book{"9780132350884", "Clean Code", "Robert C. Martin", {}};
    Library lib;
    lib.addCopy(BookCopy{"0042", &book});
    lib.addMember(Member{"asha", "Asha", {}});
    lib.addMember(Member{"ravi", "Ravi", {}});
    cout << lib.borrow("asha", "0042", 1) << "\n";      // due day 15
    cout << lib.borrow("ravi", "0042", 1) << "\n";      // copy not available
    lib.placeHold("ravi", book);
    cout << lib.giveBack("asha", "0042", 18) << "\n";   // fine 30, held for ravi
    cout << lib.borrow("ravi", "0042", 18) << "\n";     // due day 32
}
```

```java
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.*;

record LendingPolicy(int maxLoans, int loanDays, int finePerDay) {
    static final LendingPolicy STANDARD = new LendingPolicy(5, 14, 10);
}

class Book {
    final String isbn, title, author;
    final Deque<String> holds = new ArrayDeque<>();
    Book(String isbn, String title, String author) { this.isbn = isbn; this.title = title; this.author = author; }
}

enum Status { AVAILABLE, ON_LOAN, ON_HOLD_SHELF }

class BookCopy {
    final String barcode; final Book book;
    Status status = Status.AVAILABLE;
    String heldFor;
    BookCopy(String barcode, Book book) { this.barcode = barcode; this.book = book; }
}

record Loan(BookCopy copy, LocalDate due) {}

class Member {
    final String id, name; final LendingPolicy policy;
    final Map<String, Loan> loans = new HashMap<>();
    int fines;
    Member(String id, String name, LendingPolicy policy) { this.id = id; this.name = name; this.policy = policy; }
}

public class Library {
    private final Map<String, BookCopy> copies = new HashMap<>();
    private final Map<String, Member> members = new HashMap<>();

    void addCopy(BookCopy c) { copies.put(c.barcode, c); }
    void addMember(Member m) { members.put(m.id, m); }

    synchronized String borrow(String memberId, String barcode, LocalDate today) {
        Member m = members.get(memberId);
        BookCopy c = copies.get(barcode);
        boolean free = c.status == Status.AVAILABLE ||
                       (c.status == Status.ON_HOLD_SHELF && m.id.equals(c.heldFor));
        if (!free) return "copy not available";
        if (m.fines > 0) return "pay fines first";
        if (m.loans.size() >= m.policy.maxLoans()) return "loan limit reached";
        c.status = Status.ON_LOAN;
        c.heldFor = null;
        Loan loan = new Loan(c, today.plusDays(m.policy.loanDays()));
        m.loans.put(barcode, loan);
        return "due " + loan.due();
    }

    synchronized String giveBack(String memberId, String barcode, LocalDate today) {
        Member m = members.get(memberId);
        BookCopy c = copies.get(barcode);
        Loan loan = m.loans.remove(barcode);
        long late = Math.max(0, ChronoUnit.DAYS.between(loan.due(), today));
        int fine = (int) late * m.policy.finePerDay();
        m.fines += fine;
        if (!c.book.holds.isEmpty()) {
            c.status = Status.ON_HOLD_SHELF;
            c.heldFor = c.book.holds.poll();
        } else {
            c.status = Status.AVAILABLE;
        }
        return "fine " + fine + ", copy " + c.status;
    }

    void placeHold(String memberId, Book b) { if (!b.holds.contains(memberId)) b.holds.add(memberId); }

    public static void main(String[] args) {
        Library lib = new Library();
        Book book = new Book("9780132350884", "Clean Code", "Robert C. Martin");
        lib.addCopy(new BookCopy("0042", book));
        lib.addMember(new Member("asha", "Asha", LendingPolicy.STANDARD));
        lib.addMember(new Member("ravi", "Ravi", LendingPolicy.STANDARD));
        LocalDate d = LocalDate.of(2026, 1, 1);
        System.out.println(lib.borrow("asha", "0042", d));
        System.out.println(lib.borrow("ravi", "0042", d));
        lib.placeHold("ravi", book);
        System.out.println(lib.giveBack("asha", "0042", LocalDate.of(2026, 1, 18)));
        System.out.println(lib.borrow("ravi", "0042", LocalDate.of(2026, 1, 18)));
    }
}
```

```javascript
const DAY = 24 * 60 * 60 * 1000;
const STANDARD = { maxLoans: 5, loanDays: 14, finePerDay: 10 };

class Book {
  constructor(isbn, title, author) { Object.assign(this, { isbn, title, author }); this.holds = []; }
}

class BookCopy {
  constructor(barcode, book) { this.barcode = barcode; this.book = book; this.status = 'available'; this.heldFor = null; }
}

class Member {
  constructor(id, name, policy) { Object.assign(this, { id, name, policy }); this.loans = new Map(); this.fines = 0; }
}

class Library {
  constructor() { this.copies = new Map(); this.members = new Map(); }
  addCopy(c) { this.copies.set(c.barcode, c); }
  addMember(m) { this.members.set(m.id, m); }

  borrow(memberId, barcode, today) {
    const m = this.members.get(memberId), c = this.copies.get(barcode);
    const free = c.status === 'available' || (c.status === 'on_hold_shelf' && c.heldFor === m.id);
    if (!free) return 'copy not available';
    if (m.fines > 0) return 'pay fines first';
    if (m.loans.size >= m.policy.maxLoans) return 'loan limit reached';
    c.status = 'on_loan';
    c.heldFor = null;
    const due = new Date(today.getTime() + m.policy.loanDays * DAY);
    m.loans.set(barcode, { copy: c, due });
    return 'due ' + due.toISOString().slice(0, 10);
  }

  giveBack(memberId, barcode, today) {
    const m = this.members.get(memberId), c = this.copies.get(barcode);
    const loan = m.loans.get(barcode);
    m.loans.delete(barcode);
    const late = Math.max(0, Math.round((today - loan.due) / DAY));
    const fine = late * m.policy.finePerDay;
    m.fines += fine;
    if (c.book.holds.length) {
      c.status = 'on_hold_shelf';
      c.heldFor = c.book.holds.shift();
    } else {
      c.status = 'available';
    }
    return `fine ${fine}, copy ${c.status}`;
  }

  placeHold(memberId, book) { if (!book.holds.includes(memberId)) book.holds.push(memberId); }
}

const lib = new Library();
const book = new Book('9780132350884', 'Clean Code', 'Robert C. Martin');
lib.addCopy(new BookCopy('0042', book));
lib.addMember(new Member('asha', 'Asha', STANDARD));
lib.addMember(new Member('ravi', 'Ravi', STANDARD));
const d = new Date(Date.UTC(2026, 0, 1));
console.log(lib.borrow('asha', '0042', d));                          // due 2026-01-15
console.log(lib.borrow('ravi', '0042', d));                          // copy not available
lib.placeHold('ravi', book);
console.log(lib.giveBack('asha', '0042', new Date(Date.UTC(2026, 0, 18)))); // fine 30, copy on_hold_shelf
console.log(lib.borrow('ravi', '0042', new Date(Date.UTC(2026, 0, 18))));   // due 2026-02-01
```

The Java version marks `borrow` and `giveBack` as `synchronized`. That is the simplest answer to "two members scan the last copy at the same instant": only one call changes copy status at a time, so the second sees the copy already on loan.

## Step 6: Concurrency on the last copy

With one server, a lock around status changes (or `synchronized`) is enough. With a database behind several servers, do the check and the update in one statement:

```sql
UPDATE book_copy SET status = 'on_loan'
WHERE barcode = '0042' AND status = 'available';
```

If it updates zero rows, someone else got the copy first. This is **optimistic concurrency**: no long-held lock, and the database guarantees only one winner. Wrap the loan insert and the status update in one transaction so you never have a loan without a lent copy.

## Step 7: Holds, notifications and expiry

- Each `Book` has a first-in, first-out queue of member ids. Holds are per *title*, not per copy, because any copy will do.
- When a copy lands on the hold shelf, notify the member (email, SMS, app). Use an event such as `CopyHeld` and let a notification service subscribe, the **Observer pattern**, so the lending code does not know about email.
- A hold shelf entry expires after a few days. A scheduled job checks expired holds and passes the copy to the next member in the queue, or makes it available.

## Step 8: Search

Keep a `Catalogue` with indexes: a map from ISBN to book, and inverted indexes from each word in titles and author names to the books containing it. A query intersects the sets for its words. At larger scale this moves to a search engine such as Elasticsearch, but the class boundary stays the same: the `Library` calls `Catalogue.search`, and nothing else knows how search works.

## Interview questions

**Q:** Why separate Book and BookCopy?

A title is shared information (ISBN, author), while each copy has its own barcode, status and history. Merging them with a quantity field makes it impossible to know which copy a member has or which copy was lost.

**Q:** How do you stop two members borrowing the last copy at once?

Make the availability check and the status change atomic: a lock on one server, or an `UPDATE … WHERE status = 'available'` that only one request can win in a database, inside a transaction with the loan insert.

**Q:** How do different member types get different rules?

Give each membership type a `LendingPolicy` (max loans, loan days, fine rate) and have the service ask the policy. This is the Strategy pattern, and adding a new member type needs no change to the lending code.

**Q:** How do you add DVDs or e-books?

Introduce a general `Item` with `ItemCopy`, and let `Book` and `Dvd` extend it with their own fields. E-books have no physical copy, so their availability becomes a licence count instead of copy status.

**Q:** How are fines calculated and when?

On return, days late times the policy's daily fine is added to the member's balance. A nightly job can also show running fines on overdue loans, and members with fines above a limit cannot borrow.

**Q:** How do holds work when several copies exist?

Holds queue per title. Whichever copy comes back first goes to the front of the queue, is placed on the hold shelf for that member and triggers a notification.

## Further reading

- [Refactoring.Guru: Strategy pattern](https://refactoring.guru/design-patterns/strategy)
- [Refactoring.Guru: Observer pattern](https://refactoring.guru/design-patterns/observer)
- [Wikipedia: Optimistic concurrency control](https://en.wikipedia.org/wiki/Optimistic_concurrency_control)
