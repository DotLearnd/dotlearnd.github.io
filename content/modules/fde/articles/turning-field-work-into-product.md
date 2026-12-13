---
title: Turning field work into product
summary: How forward deployed engineers spot repeated customer needs, decide what to generalise, write feedback product teams can act on, and avoid becoming a custom-software shop.
level: intermediate
minutes: 13
---
A forward deployed engineer sees things the product team never sees: the odd file format a bank exports, the approval step a hospital can't skip, the one report every logistics customer rebuilds in a spreadsheet. That view is valuable twice. First it helps the customer in front of you. Then, if you pass it back well, it shapes the product so the next customer needs less custom work. Companies that hire FDEs, such as Palantir, OpenAI, Anthropic and Scale AI, expect both. This lesson is about the second half: turning one-off field work into something reusable.

## The trap: becoming a custom software shop

Every FDE team feels the same pull. A big customer asks for a feature, the deal is large, and it is easier to build exactly what they want in a separate script than to change the product. Do that ten times and you own ten pieces of fragile code that only you understand, each tied to one customer. Upgrades break them, nobody else can support them, and your team's time goes into keeping them alive instead of winning new customers.

The goal is not to say no to custom work. Early on, custom work is how you learn. The goal is to notice when the same kind of work appears again, and move it into the product or into a shared toolkit before it multiplies.

## Spotting patterns

A useful habit is to keep a running log of every piece of custom work, with a few fields:

| Field | Example |
| --- | --- |
| Customer | Regional bank A |
| Need | Import transactions from a fixed-width file |
| What you built | Parser script plus a nightly job |
| Time spent | 3 days |
| Seen before? | Yes, at insurer B (CSV variant) |

Review the log every few weeks with other FDEs. When the same need shows up at three customers, it is a strong candidate to generalise. "Three" is a rule of thumb, not a law: one customer's need might be generalised sooner if it clearly applies to a whole industry, and some repeated needs should stay custom if they are tiny.

You can also look for these signals:

- The same question keeps coming up in onboarding calls.
- Several FDEs have written near-identical scripts.
- Customers keep exporting data from the product to finish a task in a spreadsheet.
- Support tickets cluster around a workaround you invented.

## Three levels of reuse

Not everything needs to become a product feature. There are three levels, from cheapest to most durable:

1. **Playbook.** A written guide: "how to connect to a customer's SAP system", with steps, gotchas and sample config. Cheap to write, saves days for the next FDE.
2. **Shared toolkit.** A library or set of connectors owned by the FDE team, with tests and versioning. Customers don't see it as a feature, but every deployment uses it.
3. **Product feature.** Built and supported by the product team, documented, available to every customer, often self-serve.

Moving a solution up a level costs more each time, so match the level to the evidence. A pattern seen twice gets a playbook. Seen at five customers with real money behind it, it may justify a product feature.

## Designing for the general case

When you generalise, the hard part is deciding what varies. Take the file-import example. At the first customer, the format is fixed-width with eight fields. At the second it is CSV with different column names. At the third it is Excel with a header row on line three. A general importer needs configuration for the things that vary (format, column mapping, header row, date format) and code for the things that don't (validation, error reporting, idempotent loading).

```python
from dataclasses import dataclass, field

@dataclass
class ImportConfig:
    fmt: str                      # "csv", "fixed", "xlsx"
    column_map: dict[str, str]    # source column -> our field
    date_format: str = "%Y-%m-%d"
    header_row: int = 0
    required: list[str] = field(default_factory=lambda: ["id", "amount", "date"])

def validate(row: dict, cfg: ImportConfig) -> list[str]:
    return [f"missing {f}" for f in cfg.required if not row.get(f)]
```

A good test of the design: could a new FDE onboard the next customer by writing only a config file, with no new code? If yes, you have generalised the right thing.

Avoid generalising too early. If you build a flexible framework after seeing one customer, you will guess wrong about what varies, and you'll end up with options nobody uses and missing options everyone needs.

## Writing feedback product teams can use

Product managers get feedback from sales, support, customers and executives. Much of it is vague: "customers want better reporting". FDE feedback stands out when it is specific and backed by evidence. A good feedback note has:

- **The problem, in the user's words.** "Our ops team can't see which shipments are late until the next morning."
- **Who has it.** Named customers, their size and industry, and how many users are affected.
- **What they do today.** The workaround, with its cost: "they export to Excel every evening, about 40 minutes a day."
- **What you built, if anything.** "I wrote a script that emails a late-shipment list at 6 PM."
- **The ask.** Not the solution, but the outcome: "a way to see late shipments as they happen".
- **Business impact.** Renewals at risk, deals waiting on it, revenue involved.

Notice that the ask describes an outcome, not a design. Product teams are better placed to choose the design across all customers, and they take feedback more seriously when it leaves them room to do so.

## Saying "not yet" to customers

Sometimes a customer asks for something the product shouldn't do, or can't do yet. Saying no badly damages the relationship; saying yes to everything damages the product. A few ways to handle it:

- Explain the trade-off honestly: "If we build this just for you, it will break when we upgrade, and you'll depend on me personally."
- Offer the nearest supported option, even if it's less perfect.
- If it's a real gap, tell them you've raised it, and give them the honest status, not a promise.
- For truly unique needs, agree the work as a clearly scoped, documented extension with an owner on their side.

## Measuring whether it worked

Generalising is only worth it if it saves time or wins business. Track a few numbers over time:

- Days from contract signed to first value for a new customer.
- Hours of custom code per deployment.
- Share of deployments that need no new code, only configuration.
- Number of customer-specific scripts your team maintains.

If time to value falls and the number of one-off scripts stops growing, your feedback loop is working.

## Interview angle

A common FDE interview question is "tell me about a time you built something for one customer that later helped others". Structure the answer around the pattern: what you noticed, how many customers had it, which level of reuse you chose (playbook, toolkit, feature), how you convinced the product team, and the measurable result, such as onboarding time falling from three weeks to one. Interviewers want to hear that you think beyond the single deal.

## Key takeaways

- Custom work is how you learn, but unmanaged it turns the team into a custom software shop.
- Log custom work and review it; repeated needs are candidates to generalise.
- Choose the cheapest level of reuse that fits the evidence: playbook, toolkit, then product feature.
- Design general solutions by separating what varies (config) from what doesn't (code).
- Write feedback with the problem, who has it, the workaround's cost, the outcome wanted and the business impact.
- Measure time to value and the number of one-off scripts to see if it worked.

## Interview questions

1. **Tell me about something you built for one customer that later helped others.** Describe the pattern you noticed, how many customers had it, the level of reuse you chose, how you convinced the product team and the measured result.
2. **A big customer wants a feature nobody else needs. What do you do?** Explain the trade-off, offer the nearest supported option, and if it's truly unique, scope it as a documented extension with an owner on their side.
3. **How do you decide whether to generalise something?** Look for the same need at several customers, the time it costs each time and the business at stake, then pick the cheapest level of reuse that fits.
4. **What makes product feedback useful?** The problem in the user's words, who has it, today's workaround and its cost, the outcome wanted and the business impact.
5. **How would you measure an FDE team's leverage?** Time from contract to first value, hours of custom code per deployment and the number of one-off scripts maintained.

## Further reading

- [Shape Up](https://basecamp.com/shapeup) by Ryan Singer, on shaping problems before building.
- [SVPG articles](https://www.svpg.com/articles/) by Marty Cagan, on product discovery and working with product teams.
