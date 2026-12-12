---
title: Exploratory and manual testing
summary: The testing skills automation cannot replace - exploratory testing with charters and time-boxed sessions, test heuristics and oracles, boundary values and equivalence classes, writing bug reports developers act on, severity versus priority, test cases versus checklists, and the scenario questions QA interviews ask.
level: beginner
minutes: 15
---
Automated tests check what someone already thought to check. Exploratory testing finds what nobody thought of: the confusing message, the double-tap that creates two orders, the field that breaks with an emoji. QA and SDET interviews almost always include a "how would you test this?" question to see how you think, and they expect structured exploration, not random clicking. This lesson covers the techniques that make manual testing rigorous.

## Scripted versus exploratory testing

- **Scripted testing:** you follow written test cases with steps and expected results. Good for regression checks, compliance and handing work to others.
- **Exploratory testing:** you design and run tests at the same time, using what you learn from each step to choose the next. Martin Fowler describes it as a deliberate, structured activity, not ad hoc play.

Both are useful. Teams typically automate stable, repeated checks and use people's time for exploration, especially on new features and risky changes.

## Charters and sessions

Session-based exploratory testing adds structure:

1. **A charter:** a one-line mission. "Explore the checkout with coupon codes to find pricing errors." It focuses the session without scripting it.
2. **A time-box:** often 60 to 90 minutes without interruption.
3. **Notes during the session:** what you tried, what you saw, questions, bugs.
4. **A debrief:** share findings, the areas covered, and what still needs exploring.

A simple charter template: "Explore <target> with <resources or techniques> to discover <information>."

## Heuristics: where to look

Heuristics are rules of thumb that suggest tests. Useful ones:

- **Boundaries:** minimum, maximum, just inside and just outside.
- **Empty and huge:** no items, one item, many items, a very long text, a big file.
- **Wrong types and formats:** letters in a number field, emoji, leading spaces, other scripts (Hindi, Arabic), pasted text with line breaks.
- **Interruptions:** lose the network mid-request, rotate the phone, press back, close the app, open two tabs.
- **Repetition and speed:** double-click submit, refresh during payment, retry quickly.
- **Time:** time zones, midnight, month-end, leap years, daylight saving changes, an expired session.
- **Permissions and roles:** what can a viewer see that only an admin should?
- **State:** do things in an unusual order; come back after a day.
- **Consistency:** does the feature behave like the rest of the product and like similar products?

## Oracles: how you know something is wrong

An oracle is how you decide whether a result is correct. Sometimes there is a specification. Often there is not, and testers use other oracles: comparison with an older version, with a competitor, with the documentation, with user expectations, or internal consistency (the cart total must equal the sum of the lines). Saying "my oracle here is that the total on the receipt must match the total charged" in an interview shows you are testing deliberately.

## Test design techniques

**Equivalence partitioning** groups inputs that should behave the same way, so you test one value from each group instead of every value.

**Boundary value analysis** tests the edges of each group, where bugs cluster.

```text
Field: age for a student discount, valid 18 to 25 inclusive

Partitions: below 18 (invalid), 18 to 25 (valid), above 25 (invalid), not a number (invalid)
Boundary values: 17, 18, 19 and 24, 25, 26
Others: empty, 0, negative, decimal (18.5), very large, text ("eighteen")
```

**Decision tables** help when several conditions combine (member or not, coupon or not, order above a threshold or not). List the combinations and the expected outcome for each, so none is missed.

**State transition testing** checks the allowed and disallowed moves between states, such as an order going from placed to paid to shipped, and whether a cancelled order can still ship.

## Writing bug reports developers act on

A good bug report lets someone else reproduce the problem without asking you.

```text
Title: Applying coupon SAVE10 twice doubles the discount on checkout

Environment: web, Chrome 131, staging build 2026.12.10, test user qa-buyer-1
Steps:
  1. Add one item priced 1,000 to the cart
  2. Apply coupon SAVE10 (10% off) - total shows 900
  3. Apply SAVE10 again
Expected: message "coupon already applied"; total stays 900
Actual: total shows 800; order can be placed at 800
Frequency: 5 of 5 tries
Attachments: screen recording, network log of the second apply request
```

Tips: one bug per report, a specific title that states the problem, exact steps from a known starting point, expected versus actual, and evidence. Avoid blame and opinion; stick to facts.

## Severity versus priority

- **Severity** is how bad the impact is: a crash, data loss or wrong charge is high; a typo is low.
- **Priority** is how soon it should be fixed, a business decision.

They usually move together, but not always. A misspelled company name on the home page is low severity but high priority. A crash in a rarely used admin export is high severity but might be lower priority. Interviewers like this example.

## Test cases versus checklists

Detailed test cases with every step are slow to write and maintain. Many teams use checklists for regression ("login with Google works", "password reset email arrives") and reserve detailed cases for complex or regulated flows. The ISTQB glossary is a good reference for standard terms such as test condition, test case and test procedure.

## Answering "how would you test this?"

Take "a login page" as the example. A structured answer:

1. **Clarify:** which login methods, who the users are, any rules (lockout, two-factor)?
2. **Functional:** valid login, wrong password, unknown email, empty fields, case sensitivity of email, remember me, logout, session expiry.
3. **Boundaries and input:** very long input, spaces, special characters, pasted values.
4. **Security:** lockout after repeated failures, no hint whether the email exists, password field masked, HTTPS only, no password in logs or URLs.
5. **Usability and accessibility:** keyboard only, screen reader labels, clear error messages, password managers work.
6. **Compatibility:** browsers, mobile sizes, slow networks.
7. **Performance:** response under load, many simultaneous logins.
8. **Prioritise:** what you would test first given limited time, and what you would automate.

## Interview questions

1. **What is exploratory testing, and is it the same as ad hoc testing?** Simultaneous learning, test design and execution guided by charters and heuristics; unlike ad hoc testing it is structured and documented.
2. **Give boundary values for a field accepting 1 to 100.** 0, 1, 2 and 99, 100, 101, plus empty, negative, decimal and non-numeric input.
3. **What makes a good bug report?** A specific title, environment, exact steps, expected and actual results, frequency and evidence, one bug per report.
4. **Explain severity versus priority with an example.** Severity is impact, priority is urgency; a logo typo on the home page is low severity and high priority.
5. **How would you test a pen?** Clarify its purpose and users, then functional, boundary, durability, usability, safety and compatibility tests, and prioritise.
6. **What is a test oracle?** The source used to judge whether a result is correct, such as a spec, a previous version, a competitor or internal consistency.

## Further reading

- [Martin Fowler: Exploratory testing](https://martinfowler.com/bliki/ExploratoryTesting.html) - why it is a skilled, structured activity.
- [ISTQB glossary](https://glossary.istqb.org/) - standard definitions of testing terms.
