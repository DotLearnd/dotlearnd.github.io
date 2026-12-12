---
title: Stakeholder communication for forward deployed engineers
summary: How FDEs talk to customers, executives and their own product team - finding the real problem, mapping stakeholders, writing status updates people read, saying no without losing trust, handling escalations, and the communication questions interviewers ask.
level: intermediate
minutes: 14
---
A forward deployed engineer (FDE) writes code, but the job is judged by whether a customer gets value. That means a large part of the week is spent talking: discovery calls, demos, status updates, escalations and feedback to the product team back home. Interviewers for FDE and solutions roles test this directly, because a brilliant engineer who confuses or annoys a customer can lose a contract. This lesson gives you a working method you can describe in an interview and use on day one.

## Who you are talking to

On a typical deployment you meet four groups, and each wants something different from you.

- **The executive sponsor:** the person who signed or will sign the contract. They care about outcomes in business terms: money saved, risk reduced, a process that now takes a day instead of a week. They have little time and want short, honest updates.
- **The operators or end users:** the analysts, planners or engineers who will use what you build every day. They know where the real pain is, and they will quietly stop using a tool that makes their day harder.
- **The customer's IT and security team:** they control access, networks, data and approvals. Many deployments stall here, not in the code. Treat them as partners early, not as a gate to push through.
- **Your own company:** product managers, core engineers, sales and leadership. They need clear, repeatable feedback about what customers need, not one-off complaints.

A simple habit is a stakeholder map: a short list of names, what each person wants, what they fear, and how often you will update them. It takes ten minutes and stops you from surprising the one person who can cancel the project.

## Discovery: find the problem behind the request

Customers usually arrive with a solution in mind: "we need a dashboard", "we need a chatbot". Your first job is to find the problem behind it. Good discovery questions are open and concrete.

- Walk me through the last time this went wrong. What happened, step by step?
- Who does this work today, and how long does it take them?
- What decision does this help you make, and what happens if the decision is wrong?
- How will you know in three months that this worked?
- What have you already tried, and why did it not stick?

Listen for numbers and for names. "It takes Priya's team two days every month-end to reconcile the files" is something you can measure and improve. "We want better visibility" is not, until you ask more questions.

Write the problem back to them in one or two sentences and ask whether it is right. This "playback" is the single most useful habit in customer work. It catches misunderstandings while they are still cheap.

## Status updates people actually read

A good update answers three questions in the first few lines: where are we, what is at risk, and what do I need from you. A simple shape works for most weekly updates:

```text
Subject: Inventory forecasting pilot - week 3 update (on track)

Status: On track for the 15 January review.
Done this week: connected the warehouse feed; first forecast for 40 stores.
At risk: we still need read access to the returns table (asked IT on Monday).
Need from you: a 20-minute review of the first forecast with two planners.
Next week: forecasts for all 120 stores; accuracy report against last quarter.
```

Notice what is missing: the story of how you debugged the connector, the libraries you used, and long paragraphs. Technical detail goes in a linked document for the people who want it. Use colour words (on track, at risk, off track) honestly. A project that says "on track" for six weeks and then "off track" the week before the review destroys trust. Raise risk early, with a plan.

## Explaining technical ideas to non-technical people

You will often explain a model, a data pipeline or a security design to someone who does not code. Three techniques help.

1. **Start with the outcome, then the mechanism.** "This flags shipments likely to be late, two days earlier than today. It does this by learning from three years of past shipments."
2. **Use their nouns.** Say "stores", "claims" or "aircraft parts", not "entities" and "records".
3. **Be honest about uncertainty.** "It is right about 8 times in 10 on last quarter's data. The 2 in 10 it misses are mostly new suppliers, so planners should still check those."

Avoid hiding behind jargon. If an executive asks "is the AI safe?", a list of model names is not an answer. Talk about what data it sees, who can use it, what it cannot do, and how a person checks its output.

## Saying no, or not yet

Customers will ask for more than the pilot can deliver. Saying yes to everything spreads you thin and ends in a late, weak result. Saying a flat no damages the relationship. A better pattern is "yes, and here is the trade-off":

- Acknowledge the need: "That makes sense; the returns team would benefit too."
- Name the cost: "Adding it now would push the store forecasts back about two weeks."
- Offer options: "We can add it after the January review, or swap it in for the supplier report. Which matters more to you?"

This puts the decision with the person who owns the outcome, and it shows you understand their business. Write the decision down afterwards so nobody remembers it differently.

## Handling escalations and bad news

Things will break: a data feed changes format, a forecast is badly wrong in front of a vice president, a security review blocks a launch. Handle it in this order.

1. **Acknowledge quickly.** A short message within the hour ("we see the problem, we are on it, next update at 3 PM") calms people more than silence followed by a perfect fix.
2. **Fix or contain.** Roll back, switch off the broken part, or give a manual workaround.
3. **Explain plainly.** What happened, who was affected, why, and what you changed so it does not happen again. Do not blame the customer's team in public, even when the cause was on their side.
4. **Follow up.** A short written summary after the incident shows maturity. Many companies use a blameless postmortem format for this.

## Bringing feedback home

FDEs are the product team's eyes in the field. Raw complaints ("customer X hates the export") are easy to ignore. Structured feedback is not:

- What the user was trying to do.
- What happened instead, with a screenshot or example.
- How often it happens and how many users it affects.
- What it costs (time, money, a blocked deal) and whether other customers have the same need.
- Your suggested fix, if you have one, clearly labelled as a suggestion.

When three deployments ask for the same thing, say so with evidence. That is how field work turns into product improvements, and it is one of the clearest ways an FDE adds value beyond a single customer.

## Meetings that move things forward

Send an agenda before a meeting, even two lines. Start with the decision you need. End by reading out actions, owners and dates, then send them in writing within a few hours. For workshops with operators, bring something concrete to react to, such as a rough prototype or a sample output. People give much better feedback on a real screen than on an abstract idea.

## Interview questions

1. **Tell me about a time you had to explain a technical concept to a non-technical stakeholder.** Use STAR: the situation, the person, how you adapted the explanation (outcome first, their vocabulary, a concrete example), and what decision they could make afterwards.
2. **A customer asks for a feature that is out of scope for the pilot. What do you do?** Acknowledge the need, name the trade-off in time or quality, offer options, let the owner decide, and write it down.
3. **Your project slipped two weeks and the review is next Friday. How do you communicate it?** Tell the sponsor now, not on Friday. Give the cause, the new date, what you are doing to reduce the delay, and what you need from them.
4. **How do you find out what a customer really needs?** Discovery questions about recent concrete failures, who does the work, how success will be measured, then a written playback to confirm.
5. **A senior customer is angry in a meeting because an output was wrong. How do you respond?** Stay calm, acknowledge the impact, avoid arguing in the room, commit to a time for a clear answer, then follow up with cause, fix and prevention.
6. **How would you pass field feedback to the product team so it gets acted on?** Structured feedback with the user goal, evidence, frequency, cost and links to other customers with the same need.

## Further reading

- [Palantir: Dev versus Delta, demystifying engineering roles](https://blog.palantir.com/dev-versus-delta-demystifying-engineering-roles-at-palantir-ad44c2a6e87) - how a company that popularised the FDE role describes the job.
- [Tech Interview Handbook: behavioral interview questions](https://www.techinterviewhandbook.org/behavioral-interview-questions/) - practise stories about communication and conflict.
- [Google SRE book: postmortem culture](https://sre.google/sre-book/postmortem-culture/) - a widely used blameless format for explaining what went wrong.
