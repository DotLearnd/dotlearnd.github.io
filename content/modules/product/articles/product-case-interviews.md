---
title: Product case interviews, worked end to end
summary: How to run a product case from start to finish - clarify, users, problems, solutions, prioritise, measure - with two full worked cases (improve Swiggy reorders, design a product for first-time job seekers) and a guesstimate, plus the mistakes that cost candidates the offer.
level: intermediate
minutes: 17
---
Earlier lessons covered the pieces of product thinking: understanding users, metrics, prioritisation and strategy. In the interview they come together in one 30 to 45 minute conversation called a **product case**: "How would you improve X?", "Design a product for Y", or "Our metric dropped; what happened?" Interviewers at product companies, and increasingly for TPM, APM and even forward-deployed engineer roles, use it to see how you structure an open problem and make decisions with incomplete data. This lesson gives you one framework you can run every time, then walks through two complete cases the way a strong candidate would say them aloud.

## The framework

1. **Clarify** the goal, scope and constraints. Ask 2-3 questions, not 10.
2. **Pick a user segment** and say why.
3. **List their problems** (pain points) and pick the most important one.
4. **Generate solutions**, from simple to ambitious.
5. **Prioritise** one, with a clear reason (impact versus effort, fit with the goal).
6. **Define success metrics**, including a guardrail metric.
7. **Summarise** in 30 seconds, and mention risks and next steps.

Say the framework at the start ("I'll clarify the goal, choose users, find their main problem, then propose and prioritise solutions and how we'd measure them"). It lets the interviewer follow you, and it keeps you from wandering.

## Worked case 1: "Improve reorders on Swiggy"

**Clarify.** "When you say improve reorders, do you mean the share of customers who order again within some period, say 30 days? Is the focus food delivery or Instamart? Any constraint, like not adding discounts?" Suppose the interviewer says: food delivery, repeat orders within 30 days, and no new discounts.

**Users.** Segments could be students, office workers ordering lunch, families ordering dinner, and new users who ordered once. "I'll focus on **new users who placed one order and didn't return**, because that's usually where the biggest drop happens, and winning a second order is often the start of a habit."

**Problems.** Brainstorm why a first-time user does not come back:

- The first order was late or cold, so trust is low.
- They used a first-order discount and the normal price feels high.
- They do not remember the app when hungry; they go back to their usual option.
- Too many choices; they don't know what to order next.
- Delivery fees felt surprising at checkout.

"I'd want data to confirm, like the repeat rate split by whether the first order was late. But I'd bet on **a bad first experience** and **not being top of mind** as the two biggest causes. I'll pick bad first experience, since no reminder works if the first order disappointed them."

**Solutions.**

- Proactive recovery: if the first order is late beyond the promise, automatically apologise with a small credit on the next order and a note from support.
- First-order quality: for new users, rank restaurants with reliable delivery times and good ratings higher, and avoid long-distance restaurants.
- "Your usual" one-tap reorder card on the home screen after the first order.
- A well-timed reminder at the same meal time a week later, with the restaurant they liked.

**Prioritise.** "Ranking reliable restaurants higher for new users has high impact and is mostly a ranking change, so the effort is moderate. Recovery credits are cheap and targeted but break our no-discount constraint, so I'd treat them as a small experiment. I'd start with reliability-weighted ranking for first orders, plus the reorder card, which is low effort."

**Metrics.**

- Primary: 30-day repeat rate of new users.
- Supporting: share of first orders delivered on time, rating of first orders.
- Guardrails: order conversion for new users (ranking changes might show fewer options) and restaurant-side fairness (new restaurants still get some first-time users).

**Summary.** "To improve reorders, I'd focus on new users who didn't return, whose biggest problem is often a bad first order. I'd rank reliable restaurants higher for their first orders and add a one-tap reorder card, measuring the 30-day repeat rate with conversion as a guardrail. Next I'd look at timed reminders."

## Worked case 2: "Design a product for first-time job seekers in India"

**Clarify.** "Is this for a company like LinkedIn or a new startup? Free or paid? Students from any college, or tier-2 and tier-3 colleges specifically?" Suppose: a new startup, free for users at first, focus on final-year students outside top colleges.

**Users.** Final-year students at tier-2 and tier-3 engineering colleges, often without strong campus placement support, many preparing in English as a second language, mostly on phones.

**Problems.**

- Not knowing which skills companies actually test.
- Scattered, low-quality preparation material.
- Missing off-campus openings and deadlines.
- Freezing in interviews due to no practice.
- Fear of fake job offers asking for fees.

"I'll pick **no practice for real interviews**, because it's the last step before an offer and the most anxious one."

**Solutions.**

- Mobile-first mock interviews with an AI interviewer and instant feedback, in English with an option for Hindi explanations.
- Peer mock interviews matched by role and time.
- Company-specific practice sets based on recent interview reports.
- A verified job board that flags offers asking for money.

**Prioritise.** "AI mock interviews scale to many users at low cost and fit a free product, so I'd start there, scoped to the first technical and HR rounds for software roles. Peer mocks need a large active user base, so they come later."

**Metrics.** Weekly active users completing at least one mock; improvement in mock scores over 4 weeks; self-reported offers within 6 months; guardrail: share of users who rate feedback as unhelpful or unfair.

## A guesstimate inside a case

Interviewers sometimes ask a quick estimate mid-case, such as "How many food delivery orders happen in Bengaluru per day?" Structure it top-down and say each assumption:

- Bengaluru population: about 13 million, so roughly 3.5 million households.
- Share of households ordering food delivery at all: say 40%, so about 1.4 million.
- Average orders per such household per week: about 2, so 2.8 million per week.
- Per day: 2.8 million / 7 = **about 400,000 orders a day**.

The number matters less than clear, sensible assumptions and a quick sanity check ("that's roughly one order per 30 people a day, which feels plausible for a large tech city").

## Mistakes that cost offers

- Jumping to solutions before choosing users and a problem.
- Asking ten clarifying questions and never committing.
- Listing ideas without prioritising one and explaining why.
- Metrics with no guardrail, or vanity metrics like downloads.
- Ignoring constraints the interviewer gave.
- No summary at the end.

## Interview questions

**Q:** "How would you improve Google Maps?" How do you start?

Clarify the goal (engagement, accuracy, revenue?) and scope (which platform, which users), then pick one user segment with a reason, such as two-wheeler riders in Indian cities, before discussing problems.

**Q:** Why pick a single user segment?

Different users have different problems; picking one lets you go deep and make a clear recommendation instead of a shallow list.

**Q:** What is a guardrail metric?

A metric that must not get worse while you improve the primary one, such as conversion or cancellations, so a win on one number does not hide damage elsewhere.

**Q:** How do you prioritise between solutions?

Compare expected impact on the goal against effort and risk, check fit with constraints, and choose the one with the best ratio, saying what you would try next.

## Further reading

- [RICE scoring model (ProductPlan)](https://www.productplan.com/glossary/rice-scoring-model/) a simple, widely used prioritisation method
- [Lenny's Newsletter](https://www.lennysnewsletter.com/) product management advice, many free posts on interviews and frameworks
