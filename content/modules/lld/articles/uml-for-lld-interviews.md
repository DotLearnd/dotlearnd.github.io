---
title: UML for low-level design interviews - class and sequence diagrams
summary: The small part of UML you actually need in LLD rounds - classes, attributes and methods, visibility, the five relationships (association, aggregation, composition, inheritance, realisation), multiplicity, and sequence diagrams - with a worked library system.
level: beginner
minutes: 14
---
In a low-level design round you usually have a whiteboard or a shared doc and about 45 minutes. Before writing code, strong candidates draw a quick class diagram, because it lets the interviewer see the whole design at once and catch problems early. You do not need all of UML (the full standard is hundreds of pages). You need a small, precise subset: how to draw a class, the five kinds of relationship between classes, multiplicity, and occasionally a sequence diagram for one important flow. This lesson teaches exactly that, then uses it on a library management system.

## Drawing a class

A class is a box with three parts: name, attributes, methods.

```text
+---------------------------+
|          Book             |
+---------------------------+
| - isbn: String            |
| - title: String           |
| - copies: List<BookCopy>  |
+---------------------------+
| + isAvailable(): boolean  |
| + addCopy(c: BookCopy)    |
+---------------------------+
```

**Visibility** symbols in front of each member:

| Symbol | Meaning |
|---|---|
| `+` | public |
| `-` | private |
| `#` | protected |
| `~` | package (default in Java) |

Write abstract classes and methods in *italics* or mark them `<<abstract>>`; mark interfaces `<<interface>>`. In an interview, write types only where they add meaning; nobody marks you down for leaving out a `String`.

## The five relationships

This is the part interviewers actually check, because the choice shows how you think about ownership and lifetime.

| Relationship | Meaning | Line | Example |
|---|---|---|---|
| Association | A uses or knows about B | plain line or arrow | Member borrows a BookCopy |
| Aggregation | A has B, but B can exist without A ("has-a, shared") | hollow diamond at A | Library has Members (a member can exist without that library) |
| Composition | A owns B; B cannot exist without A ("part-of") | filled diamond at A | Book has BookCopies; delete the Book and its copies go too |
| Inheritance (generalisation) | B is a kind of A | hollow triangle pointing at A | Librarian is a User |
| Realisation | B implements interface A | dashed line, hollow triangle at A | EmailNotifier implements Notifier |

A quick test for aggregation versus composition: **if the whole is destroyed, does the part die with it?** If yes, composition. Rooms in a house: composition. Students in a class: aggregation (they still exist after the class ends).

There is also **dependency** (a dashed arrow): A uses B briefly, for example as a method parameter, without keeping a reference.

## Multiplicity

Write numbers at each end of a relationship to say how many objects take part:

| Notation | Meaning |
|---|---|
| `1` | exactly one |
| `0..1` | zero or one |
| `*` or `0..*` | any number |
| `1..*` | at least one |

"A Member has 0..5 active Loans; each Loan belongs to exactly 1 Member" tells the interviewer you thought about the borrowing limit before writing a line of code.

## Worked example: library management system

**Requirements** (agreed after asking questions): members borrow and return physical copies of books; a member can hold at most 5 copies; loans are for 14 days; late returns create a fine; members can reserve a book when no copy is free; librarians add books and copies; members are notified when a reserved book comes back.

**Classes and relationships:**

```flow
title: Library system class relationships
User -> Member: generalisation
User -> Librarian: generalisation
Book -> BookCopy: composition 1 to 1..*
Member -> Loan: 1 to 0..5
Loan -> BookCopy: 1 to 1
Member -> Reservation: 1 to *
Reservation -> Book: * to 1
Loan -> Fine: 1 to 0..1
Notifier -> EmailNotifier: realisation
```

As a class diagram in text:

```text
<<abstract>> User                <<interface>> Notifier
  - id, name                        + send(user, msg)
     ^          ^                         ^
     |          |                         : (realises)
  Member     Librarian              EmailNotifier, SmsNotifier
  + borrow(copy)   + addBook(book)
  + returnCopy(copy)

Book  <>---- 1..* BookCopy          (composition)
  - isbn, title, author                - barcode, status: AVAILABLE | LOANED | LOST

Member 1 ----- 0..5 Loan ----- 1 BookCopy
                    - issuedOn, dueOn, returnedOn
                    + isOverdue(): boolean
Loan 1 ----- 0..1 Fine   - amount, paid

Member 1 ----- * Reservation * ----- 1 Book
```

Design decisions to say aloud:

- **Book versus BookCopy.** A book is the title (one ISBN); a copy is a physical item with a barcode. Loans point to copies, reservations point to books, because you reserve "any copy of this title".
- **Loan is a class, not just a field on Member,** because it has its own data (dates) and behaviour (overdue check), and it keeps history after the return.
- **The limit of 5** lives in `Member.borrow`, which checks active loans before creating a new one.
- **Notifier is an interface,** so you can add SMS or WhatsApp later without touching the return logic (the open/closed principle). The library depends on the abstraction.
- **Fine calculation** can use a strategy object (`FinePolicy`) so different member types (student, staff) can have different rules.

## Sequence diagrams

A sequence diagram shows one flow over time: who calls whom, in what order. Draw one only for the flow the interviewer cares about, usually the main use case.

```seq
title: Returning a copy that someone has reserved
actors: Librarian, LibraryService, Loan, ReservationQueue, Notifier
Librarian -> LibraryService: returnCopy(barcode)
LibraryService -> Loan: close(today)
Loan -> LibraryService: fine if overdue
LibraryService -> ReservationQueue: next reservation for this book?
ReservationQueue -> LibraryService: Member Asha
LibraryService -> Notifier: send(Asha, "Your book is ready")
note: The copy is held for Asha for 2 days before going back on the shelf.
```

## How to use this in the interview

1. Clarify requirements and write them as a short list.
2. Pull out nouns as candidate classes, and verbs as methods.
3. Draw the class diagram with relationships and multiplicity, explaining each choice.
4. Draw one sequence diagram for the core flow if time allows.
5. Then write code for the most important classes, keeping it consistent with the diagram.

## Interview questions

**Q:** What is the difference between aggregation and composition?

Both are "has-a". In composition the part's lifetime depends on the whole (deleting a Book deletes its BookCopies); in aggregation the part can exist independently (a Member exists without a particular Library).

**Q:** When would you draw a sequence diagram instead of a class diagram?

When the interesting part is the order of calls in one flow, such as checkout or returning a book, rather than the static structure.

**Q:** How do you show that a class implements an interface?

With realisation: a dashed line with a hollow triangle pointing at the interface, which is marked `<<interface>>`.

**Q:** Why separate Book and BookCopy?

A book is the title shared by all copies; a copy is one physical item. Loans need a specific copy, while reservations only need the title.

## Further reading

- [UML class and object diagrams overview (uml-diagrams.org)](https://www.uml-diagrams.org/class-diagrams-overview.html) clear reference for every notation
- [Mermaid class diagrams](https://mermaid.js.org/syntax/classDiagram.html) draw UML class diagrams as text in Markdown
