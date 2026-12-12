---
title: Writing PRDs and specs engineers can build from
summary: How to write a product requirements document that gets the right thing built - the problem and evidence, goals and non-goals, users and stories, requirements with acceptance criteria, success metrics, open questions, working with engineering and design, and the PM interview tasks built around specs.
level: intermediate
minutes: 15
---
A product requirements document (PRD) is how a product manager turns a fuzzy idea into something a team can design, build and test. A good PRD saves weeks of rework; a vague one leads to a feature nobody asked for, built on guesses. Many PM interviews include a written or verbal "write a spec for X" task, and engineers moving into product roles are expected to write clear specs from day one. This lesson walks through each section, with an example.

## What a PRD is for

A PRD is not a contract or a list of every pixel. It answers a few questions so the team can make good decisions without asking the PM every hour:

- What problem are we solving, for whom, and why now?
- What does success look like, and how will we measure it?
- What is in scope and, just as important, what is not?
- What must the solution do, and how will we know each part works?
- What do we not know yet?

Keep it as short as possible. Two to five pages is typical for a feature. Link to research, designs and technical docs rather than copying them in.

## Section 1: problem and evidence

Start with the problem, not the solution. Describe who has the problem, what they do today, and what it costs them. Then show evidence: support tickets, interview quotes, funnel data, sales feedback.

> Example: Students preparing for interviews tell us they lose track of what they studied. In 14 user interviews, 9 said they keep notes in a separate spreadsheet. 38% of users who sign up never return after day 3, and in an exit survey "didn't know what to do next" was the top reason.

A clear problem lets engineers and designers suggest better solutions than the one you had in mind.

## Section 2: goals and non-goals

Goals say what the feature should achieve. Non-goals say what it deliberately will not do in this version. Non-goals stop scope creep and settle arguments before they start.

- Goal: help new users know what to study next each day.
- Goal: increase day-7 return rate.
- Non-goal: a full calendar integration (later).
- Non-goal: AI-generated study plans in this release.

## Section 3: users and user stories

Name the main user types and their situations. User stories describe needs in a consistent shape:

```text
As a final-year student with an exam in 3 weeks,
I want a short list of what to study today,
so that I make steady progress without planning every evening.
```

Stories keep the focus on the user's goal. Avoid stories that are really technical tasks ("as a developer I want a new table").

## Section 4: requirements with acceptance criteria

List what the solution must do, grouped and prioritised. A common prioritisation is MoSCoW: must have, should have, could have, won't have this time. Each requirement needs acceptance criteria: testable statements that tell engineers and QA when it is done. The "Given, When, Then" format works well:

```text
Requirement: Daily plan on the home screen (must have)

Given a user has set a target date and daily hours
When they open the home screen
Then they see up to 3 lessons for today, ordered by the plan

Given a user finished all of today's lessons
When they return to the home screen
Then they see a "done for today" message and an optional extra lesson
```

Good acceptance criteria cover edge cases: no target date set, a missed day, a user with no internet. Ask "what happens when..." for empty, error, loading and permission states.

Also capture non-functional requirements where they matter: performance ("the plan loads in under 1 second on a mid-range phone"), accessibility, privacy, security and localisation.

## Section 5: success metrics

Define how you will judge the feature after launch:

- **Primary metric:** the one number that says whether it worked, such as day-7 return rate.
- **Secondary metrics:** supporting signals, such as lessons completed per active user.
- **Guardrail metrics:** things that must not get worse, such as app crash rate or support tickets.

Set a target and a time window, and say how you will measure it (an A/B test, a before-and-after comparison with caveats). Make sure the events you need are tracked before launch.

## Section 6: design, scope and release plan

Link to designs or include a simple flow. Describe the first version clearly and note what might come later. Include rollout details: a feature flag, a percentage rollout, which users first, and how to switch it off.

## Section 7: open questions, risks and dependencies

List what you do not know yet and who will answer it:

- Do we have enough lesson metadata to order plans sensibly? (Owner: engineering lead, by Friday.)
- Will push reminders need new permission prompts? (Owner: mobile engineer.)
- Dependency: analytics events from the data team.

Writing open questions down is a sign of strength, not weakness. Teams trust PMs who are clear about uncertainty.

## Working with engineering and design

- **Share early.** Review a rough draft with your engineering and design leads before polishing. They will spot technical constraints, cheaper options and missing cases.
- **Separate the what from the how.** The PRD says what must happen; engineers decide how. If you specify implementation details, explain why.
- **Keep it current.** When decisions change in a meeting, update the doc and note the change. A stale PRD is worse than none.
- **Engineers often write a technical design doc** alongside the PRD, covering architecture, data models, APIs and rollout. A good PM reads it and asks about trade-offs that affect users.

## Common PRD mistakes

- Starting with a solution and no evidence of the problem.
- No non-goals, so the scope grows every week.
- Requirements without acceptance criteria ("make it fast", "make it intuitive").
- Missing edge cases and error states.
- Success metrics chosen after launch to fit the result.
- A document so long that nobody reads it.

## The interview task

Typical prompts: "Write a one-page spec for a feature that helps riders share their trip with family", or "Here is a feature idea; what questions would you ask before writing the PRD?" A strong answer:

1. Clarifies the user, the problem and the business goal.
2. States goals and two or three non-goals.
3. Lists must-have requirements with a few concrete acceptance criteria, including an edge case.
4. Picks a primary metric and a guardrail.
5. Names the top risks and open questions.

Time-box yourself. A clear, short spec beats a long one with gaps.

## Interview questions

1. **What belongs in a PRD?** Problem and evidence, goals and non-goals, users and stories, prioritised requirements with acceptance criteria, success metrics, release plan, open questions and dependencies.
2. **Why include non-goals?** They set scope, prevent creep and settle disagreements before work starts.
3. **Write acceptance criteria for "users can reset their password".** For example: given a registered email, when the user requests a reset, then a link valid for a limited time is sent; given an expired link, then the user sees an error and can request a new one.
4. **How do you choose a success metric for a new feature?** Pick the outcome the feature should change, add secondary and guardrail metrics, set a target and window, and confirm tracking exists before launch.
5. **Engineering says the spec is too big for the deadline. What do you do?** Revisit must-haves against the goal, cut or defer should-haves, consider a smaller first version behind a flag, and update the PRD.
6. **How detailed should a PRD be about implementation?** Describe what and why; leave how to engineering unless a constraint matters, and explain it when it does.

## Further reading

- [Atlassian: product requirements documents](https://www.atlassian.com/agile/product-management/requirements) - structure and a template for PRDs.
- [Intercom: RICE prioritisation](https://www.intercom.com/blog/rice-simple-prioritization-for-product-managers/) - a scoring method for deciding what to build first.
