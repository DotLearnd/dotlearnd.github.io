---
title: How FDE interviews work and how to prepare
summary: The rounds in a forward deployed engineer interview - coding, decomposition cases, debugging, customer role-play and behavioural - with what interviewers look for and practice answers.
level: intermediate
minutes: 13
---
Forward deployed engineer interviews test two things at once: can you engineer at a high level, and can you be trusted alone in front of an important customer? Most loops have four or five rounds. This article explains each one, what a strong performance looks like, and how to practise.

## Round 1: coding

Usually at the same bar as a regular software engineer interview, sometimes with a practical flavour: parsing a messy file, transforming JSON from one API's shape to another, or writing a small service. What they watch:

- **Clarifying questions** before coding: input size, bad input, expected output.
- **Clean, working code** in a language you know well. Python is common.
- **Handling the messy cases**: missing fields, duplicates, odd formats.
- **Talking while you work**, because FDEs must explain their thinking to customers.

Practise with ordinary data structures and algorithms problems, plus a few practical ones, such as: "Given a CSV of transactions with inconsistent date formats and duplicate rows, produce a daily total per merchant."

```python
from collections import defaultdict
from datetime import datetime

FORMATS = ["%Y-%m-%d", "%d/%m/%Y", "%d %b %Y"]

def parse_date(text):
    for fmt in FORMATS:
        try:
            return datetime.strptime(text.strip(), fmt).date()
        except ValueError:
            pass
    return None                      # report it rather than guess

def daily_totals(rows):
    seen, totals, bad = set(), defaultdict(float), []
    for row in rows:
        if row["id"] in seen:
            continue                 # duplicate
        seen.add(row["id"])
        day = parse_date(row["date"])
        if day is None:
            bad.append(row)
            continue
        totals[(row["merchant"], day)] += float(row["amount"])
    return totals, bad
```

Talking through why you return the bad rows instead of dropping them shows exactly the judgement the role needs.

## Round 2: decomposition or case

A broad problem with no single answer. Examples:

- "An airline wants to reduce delays caused by maintenance. How would you use our data platform?"
- "A retailer wants an AI assistant for store staff. Plan the first six weeks."
- "A city wants to predict which roads need repair first."

A strong structure:

1. **Clarify the goal and how it's measured.** Who is the user? What decision changes?
2. **Map the data and systems.** What exists, where, how good, how to access it.
3. **Break the problem down** into parts: data integration, the logic or model, the user workflow, rollout.
4. **Propose a small first version** and how you'd prove it works.
5. **Name risks and trade-offs**: data quality, privacy, adoption, accuracy, timelines.
6. **Say how you'd scale** after the pilot.

Interviewers push on your assumptions on purpose ("the data doesn't exist", "the sponsor wants it in two weeks"). Adapt calmly; it's testing how you handle change.

## Round 3: debugging

You get unfamiliar code, logs or data with a bug, and have to find it. Show method:

- Reproduce first; read the error properly.
- Form a hypothesis, test it, narrow down.
- Check the classic suspects: time zones, encodings, off-by-one, null handling, pagination, caching, configuration.
- Say what you'd do to stop it happening again.

## Round 4: customer communication

Often a role-play with an interviewer acting as the customer. Typical scenarios:

- **Delivering bad news**: the integration will be two weeks late because their API access hasn't been approved.
- **Pushing back**: they want a feature that's unsafe or out of scope.
- **Discovery**: they describe a vague problem and you have to find the real need.
- **An angry stakeholder**: their team says the tool is wrong and they want to stop the pilot.

What works:

1. **Listen and acknowledge** before explaining. Repeat back what you heard.
2. **Be honest and specific**: what happened, what it affects, what you're doing about it.
3. **Offer options with trade-offs**, and recommend one.
4. **Agree next steps** with dates and owners.

Example for bad news: "I want to flag a delay early. The read access to the claims API is still waiting on your security review, so the integration will slip from the 10th to around the 24th. Two options: I can build and test against a sample export now so we're ready the day access lands, or we can start with the file export your team already produces weekly. I'd suggest the first, and I'll follow up with security today. Does that work for you?"

## Round 5: behavioural

Questions focus on ownership, ambiguity, customer empathy and resilience. Prepare four to six stories using **STAR** (situation, task, action, result), each with a measurable result where possible:

- A time you delivered with unclear requirements.
- A time you learned a new system or domain fast.
- A time you disagreed with a customer or stakeholder.
- A time something failed and you recovered.
- A time you went beyond your role to get an outcome.
- A time you simplified something complex for a non-technical person.

Students can draw on internships, college projects, hackathons, open source or freelance work. What matters is clear ownership and honest reflection, including what you'd do differently.

## For AI-focused FDE roles

AI companies also ask about LLM application design: "How would you build a document question-answering tool for a law firm?" Expect to cover retrieval, permissions so lawyers only see their own matters, citations, evaluation, data handling and human review. The AI agents subject in Korkai covers those foundations.

## A two-week preparation plan

| Days | Focus |
| --- | --- |
| 1 to 4 | Coding: arrays, hashing, strings, plus 3 practical data-cleaning problems |
| 5 to 7 | Two decomposition cases per day out loud, timed at 30 minutes |
| 8 to 9 | Debugging: practise on open-source issues or your own old bugs |
| 10 to 11 | Role-play customer scenarios with a friend |
| 12 to 13 | Write and rehearse six STAR stories |
| 14 | Research the company's product, customers and recent launches |

## Interview questions

1. **How would you start a project with a new enterprise customer?** Goal and success metric, people and systems, data access, a small pilot, a written plan, regular check-ins.
2. **A customer insists on a feature you think is a bad idea. What do you do?** Understand the need behind it, explain the risk honestly, offer alternatives that meet the need, and let the right person decide with the trade-off clear.
3. **Tell me about a time you had to learn something quickly.** STAR, with the specific steps you took and the result.
4. **How would you explain a model's error rate to a non-technical sponsor?** In their terms: "out of 100 flagged cases, about 80 will truly need attention; we'll show the reason for each so staff can check quickly."
5. **What would you do if you discovered your integration exposed data it shouldn't?** Stop it immediately, tell the customer and your team, find the cause, fix it, check the impact and follow the incident process.

## Further reading

- [Tech Interview Handbook behavioural section](https://www.techinterviewhandbook.org/behavioral-interview/).
- [Palantir careers](https://www.palantir.com/careers/), which describes the forward deployed engineering interview.
- [LeetCode](https://leetcode.com/) for coding practice.
