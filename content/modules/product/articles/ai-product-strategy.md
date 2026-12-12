---
title: AI product strategy
summary: How product managers decide where AI belongs and how to ship it well - picking problems AI suits, designing for wrong answers, evaluation as a product requirement, build versus buy, cost and latency per task, trust and safety, metrics, pricing, defensibility, and the AI product questions PM interviews now ask.
level: advanced
minutes: 16
---
Almost every product team is now asked "how can we use AI here?" Product managers who answer well do not start with a model. They start with a user problem, then ask whether a system that is sometimes wrong can still be useful for it, how to measure quality, and what it will cost per use. PM interviews increasingly include questions like "design an AI feature for X" or "our AI assistant has low retention; what do you do?" This lesson gives you a framework for both.

## Start with the problem, not the model

Good AI opportunities usually share a few traits:

- **High volume of repetitive judgment:** classifying tickets, drafting replies, summarising long documents, extracting fields from forms.
- **Tolerance for imperfect output, or a cheap way to check it:** a draft the user edits, a suggestion the user accepts or rejects, a summary with links to sources.
- **Clear value when it works:** time saved, faster response, more consistent quality.
- **Available context:** the data the model needs exists and you are allowed to use it.

Poor fits are tasks where a single wrong answer is very costly and hard to spot, where rules already work perfectly, or where users do not actually want automation. Ask: "If this were right 85% of the time, would users still be better off?" If the answer is no, the design must change (add review, narrow the task) or AI is the wrong tool.

## Choose the right level of automation

Think of a scale:

1. **Suggest:** AI proposes, the user decides (autocomplete, suggested replies).
2. **Draft:** AI produces a first version, the user edits and sends.
3. **Act with approval:** AI prepares an action, the user confirms.
4. **Act and report:** AI acts on its own within limits and shows what it did.
5. **Fully automatic:** no human sees most cases.

Start lower on the scale, measure how often users accept the output unchanged, and move up only when quality and trust justify it. Higher automation needs stronger limits, logging and an easy way to undo.

## Design for wrong answers

Google's People + AI Guidebook frames much of AI product design around setting expectations, explaining outputs and handling errors. Practical patterns:

- **Set expectations:** tell users what the feature can and cannot do, in plain words, at the point of use.
- **Show sources or reasoning** where possible, such as citations in a summary.
- **Make correction easy:** edit, regenerate, undo, thumbs up or down.
- **Fail gracefully:** when confidence is low or the request is out of scope, say so and offer a fallback rather than inventing an answer.
- **Keep the human in control** of anything that spends money, sends messages or changes records.

## Evaluation is a product requirement

Traditional features are tested once and stay correct. AI features change behaviour when prompts, models or data change. So the PM owns, with engineering, a definition of quality:

- **A golden dataset:** a few hundred real, representative inputs with expected outputs or rubrics, including hard and adversarial cases.
- **Quality metrics:** accuracy, helpfulness ratings against a rubric, rate of unsupported claims, format validity.
- **A release gate:** a new prompt or model ships only if it beats or matches the current version on the evaluation set.
- **Online signals:** acceptance rate, edit distance between draft and sent version, regenerate rate, thumbs down rate, escalations to a human.

When someone asks "is it good enough to launch?", the answer should come from these numbers, plus a review of the worst failures.

## Build versus buy

Options range from calling a hosted model API, to fine-tuning, to running an open model yourself.

- **Hosted APIs:** fastest to start, strong quality, pay per token, data leaves your systems under the provider's terms.
- **Open models you host:** more control over data and cost at high volume, but you take on serving, scaling and upgrades.
- **Fine-tuning:** shapes behaviour or makes a smaller model good at a narrow task; adds training and maintenance work.

Most teams start with a hosted API and good prompting, add retrieval for their own data, and consider fine-tuning or self-hosting once volume and requirements are clear. Design the system so the model can be swapped; the market changes quickly.

## Cost and latency per task

AI features have a real cost every time they run. Estimate it early:

```text
average input: 3,000 tokens; average output: 500 tokens
price (example): 1 dollar per million input tokens, 5 dollars per million output tokens
cost per task = 3,000/1,000,000 x 1 + 500/1,000,000 x 5 = 0.003 + 0.0025 = 0.0055 dollars
at 200,000 tasks a month ≈ 1,100 dollars a month
```

Compare that with the value per task and your pricing. Levers to reduce cost: shorter prompts, caching repeated context, smaller models for easy cases with a larger model for hard ones (routing), and batching non-urgent work.

Latency matters just as much. Users tolerate a few seconds for a long document summary, not for autocomplete. Streaming output, smaller models and precomputing results help.

## Trust, safety and policy

Plan for misuse and mistakes before launch:

- Content policies and filters for harmful requests.
- Protection against prompt injection when the model reads user-supplied or web content, especially if it can take actions.
- Privacy: what user data is sent to the model, how long it is kept, and whether it is used for training.
- Clear labelling of AI-generated content where users or regulations expect it.
- A process for reports and fast fixes.

## Metrics and pricing

Measure outcomes, not usage alone. "Number of AI summaries generated" can rise while value falls. Better metrics: time to resolve a ticket, share of drafts sent with light edits, retention of users who adopted the feature compared with similar users who did not (with care about selection bias), and task success rate.

Pricing options include bundling AI into existing plans, an add-on, usage-based credits, or outcome-based pricing (per resolved ticket). The choice depends on cost per task, how predictable usage is, and how directly the feature creates value.

## Defensibility

If any competitor can call the same model API, what makes your product hard to copy? Typical answers:

- Proprietary data and context the model uses (your customers' history, domain data).
- Deep workflow integration: being where the work already happens.
- Feedback loops: user corrections that improve your evaluations, prompts and fine-tunes over time.
- Distribution and trust with an existing user base.

## Prioritising AI ideas

Use the same tools as any roadmap. RICE (reach, impact, confidence, effort) works well, but adjust confidence for AI uncertainty: a prototype on real data and a quick evaluation can raise confidence before a big investment.

## Interview questions

1. **How do you decide whether a feature should use AI?** Check that the problem is frequent, that imperfect output is still useful or easy to check, that the data exists, and that the value beats cost and risk; otherwise use rules or skip it.
2. **Design an AI feature for customer support.** Start with drafted replies for agents (human approval), retrieval from help articles with citations, an evaluation set from past tickets, acceptance and edit-rate metrics, then automate simple intents later.
3. **Our AI assistant has high trial but low retention. What do you investigate?** Quality failures on real tasks, latency, unclear value, poor discoverability in the workflow, and trust issues; segment users and read failed sessions.
4. **How would you know a new model version is safe to ship?** It must match or beat the current version on the evaluation set, pass safety checks, and roll out gradually with online metrics watched.
5. **Estimate the monthly model cost of a summarisation feature.** Tokens in and out per task × price × tasks per month, then discuss caching, routing and smaller models.
6. **What makes an AI product defensible?** Proprietary data, workflow integration, feedback loops and distribution, rather than the model itself.

## Further reading

- [Google PAIR: People + AI Guidebook](https://pair.withgoogle.com/guidebook/) - patterns for designing AI products people trust.
- [Intercom: RICE prioritisation](https://www.intercom.com/blog/rice-simple-prioritization-for-product-managers/) - a method for ranking ideas, including AI ones.
- [OWASP Top 10 for LLM applications](https://genai.owasp.org/llm-top-10/) - the main security risks of LLM features.
