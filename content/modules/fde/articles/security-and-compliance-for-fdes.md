---
title: Security, access and compliance on customer projects
summary: How a forward deployed engineer works safely inside a customer's systems - least-privilege access, handling personal data, secrets, audit trails, and the security review questions you should be ready to answer.
level: intermediate
minutes: 14
---
A forward deployed engineer often gets closer to a customer's data than anyone else at the vendor. You may sit on their network, read their production tables and wire your product into systems that hold customer records, payments or health data. That access is a privilege the customer can take away in one meeting. This lesson covers the habits that keep that trust: asking for the right access, keeping secrets out of the wrong places, handling personal data carefully and being ready for the security team's questions before they ask them.

## Why security is part of the job

In most enterprise deals, the security review is the slowest step. A champion inside the customer may love the pilot, but a security architect can still block the rollout if your integration asks for broad admin rights or copies data somewhere it shouldn't. An FDE who understands the security team's worries shortens that review from months to weeks. An FDE who treats security as paperwork makes the whole deal fragile, because one incident can end the relationship.

Think of it this way: the customer's security team is not an obstacle, it is a second customer. Their goals are simple to state. They want to know what data leaves their boundary, who can touch it, how it is protected, and what happens when something goes wrong.

## Least privilege, in practice

Least privilege means every account, token and service gets the smallest set of permissions it needs, for the shortest time it needs them. It sounds obvious, but the pressure of a pilot pushes the other way: it is always faster to ask for an admin account.

A few concrete habits help:

- **Ask for scoped service accounts, not personal logins.** A service account named for your integration can be audited, rotated and switched off without affecting a person.
- **Request read-only first.** Most discovery and many pilots only need to read. Add write scopes later, one at a time, with a written reason.
- **Separate environments.** Use a sandbox or staging tenant for building and testing, and keep production credentials for the deployed job only.
- **Time-box elevated access.** If you need admin rights to install something, ask for them for a window and give them back.
- **Write down what you have.** Keep a simple access register: system, account, scope, why, who approved it, and when it should be removed.

The access register looks like bureaucracy until the day the customer's auditor asks "which vendor accounts can read our CRM?" and you answer in five minutes.

## Secrets: keys, tokens and passwords

Secrets leak in boring ways. Someone pastes an API key into a chat message, commits a `.env` file, prints a token in a log line, or shares a notebook with credentials in a cell. Each of these can be found later by someone who should not see it.

Good defaults:

1. Keep secrets in the customer's secret manager or yours (for example a cloud vault), never in code or in documents.
2. Load them from environment variables or a secret store at runtime.
3. Redact secrets in logs. Many logging libraries let you mask fields by name.
4. Rotate any secret that has been shared in a place you do not control, even if you think nobody saw it.
5. Prefer short-lived tokens (OAuth access tokens, signed URLs) over long-lived static keys.

A small example of loading a secret safely and refusing to start without it:

```python
import os
import logging

log = logging.getLogger("sync")

def get_secret(name: str) -> str:
    value = os.environ.get(name)
    if not value:
        raise RuntimeError(f"missing secret {name}; set it in the secret store, not in code")
    return value

api_key = get_secret("CRM_API_KEY")
log.info("connecting to CRM with key ending %s", api_key[-4:])  # never log the whole key
```

The last line is a common compromise: logging the last four characters tells you which key was used without exposing it.

## Personal data and data minimisation

Much of what customers hand an FDE is personal data: names, emails, phone numbers, addresses, account history. Laws such as the EU's GDPR, India's Digital Personal Data Protection Act and California's CCPA give people rights over that data and put duties on the companies that process it. You do not need to be a lawyer, but you do need three ideas.

**Purpose limitation.** Use the data only for the purpose the customer agreed to. If the pilot is about routing support tickets, don't also run an experiment on customer churn with the same data without asking.

**Data minimisation.** Move and keep only the fields you need. If routing only needs ticket text and product, leave out the customer's phone number. Fewer fields mean less to protect and less to explain.

**Retention.** Agree how long data is kept and delete it on schedule. A pilot dataset sitting in a vendor bucket a year later is a classic audit finding.

When you must use realistic data for testing, consider masking or pseudonymising it: replace names and emails with consistent fake values so joins still work.

```python
import hashlib

def pseudonymise(email: str, salt: str) -> str:
    digest = hashlib.sha256((salt + email.lower()).encode()).hexdigest()[:12]
    return f"user_{digest}@example.invalid"
```

The same input always maps to the same fake address, so you can still count unique users, but the real address never leaves the customer's systems.

## Data residency and where things run

Some customers require that data stays in a region, for example inside India or the EU. Others will not allow data to leave their own cloud account at all. Ask early, during discovery, because the answer can change the architecture: you may need to deploy your product inside their virtual private cloud, use a regional instance, or run only the processing step on their side and send back aggregated results.

When AI models are involved, the questions get sharper. Customers will ask whether prompts and outputs are stored, whether they are used to train models, and which region the model runs in. Know your product's answers, and never guess. If you don't know, say you'll confirm in writing.

## Audit trails and change control

Security teams like systems that can explain themselves. Two practices make that easy:

- **Log who did what.** Every write your integration makes should record the actor (service account), the time, the record touched and the reason or job id. When a customer asks why a field changed, you can answer.
- **Use the customer's change process.** Many enterprises require a change request before anything touches production. It feels slow, but it protects you: if something breaks, there is a record that the change was approved and when.

## The security questionnaire

Most enterprise customers send a security questionnaire, sometimes hundreds of questions long. Common themes:

| Theme | What they want to know |
| --- | --- |
| Access | Who at the vendor can see our data, and how is that controlled? |
| Encryption | Is data encrypted in transit (TLS) and at rest? |
| Certifications | Do you have SOC 2 Type II or ISO 27001 reports? |
| Incidents | How fast will you tell us about a breach, and how? |
| Sub-processors | Which third parties touch our data? |
| AI use | Is our data used to train models? Where is it processed? |

As an FDE you rarely fill these in alone. Your company usually has a security or trust team with standard answers. Your job is to explain how *this* deployment works: which systems you connect to, what data flows where, and which accounts exist. A one-page data flow diagram is often worth more than ten pages of answers.

## When something goes wrong

Mistakes happen: a job writes to the wrong field, a log captures a token, a test email goes to real customers. The right response is the same each time.

1. Stop the harm first. Pause the job, revoke the token, disable the integration.
2. Tell the customer's contact quickly and plainly. Hiding an incident is far worse than the incident.
3. Write down the timeline: what happened, when it was noticed, what was done.
4. Fix the cause, not just the symptom, and agree the fix with the customer.

Customers forgive honest mistakes handled well. They rarely forgive surprises.

## Interview angle

FDE interviews often include a scenario like "the customer wants you to start tomorrow, but IT hasn't approved access yet - what do you do?" A strong answer shows you can keep momentum without cutting corners: work with synthetic or sample data, prepare the integration against a sandbox, write the access request with exact scopes so approval is quick, and agree with the champion how to escalate. That shows judgment as well as speed, which is what the role is really testing.

## Key takeaways

- Treat the customer's security team as a second customer with clear, reasonable goals.
- Ask for scoped, read-only, time-boxed access and keep an access register.
- Keep secrets in a secret store, out of code, chats and logs, and rotate anything exposed.
- Move only the personal data you need, keep it only as long as agreed, and mask test data.
- Ask about data residency and AI data use during discovery, not at the end.
- When something goes wrong, stop the harm, tell the customer quickly and write it up.

## Interview questions

1. **The customer wants you to start tomorrow but access isn't approved. What do you do?** Build against a sandbox or sample data, write the access request with exact read-only scopes so approval is quick, and agree an escalation path with your champion.
2. **How do you keep API keys safe on a customer project?** Store them in a secret manager, load them at runtime, redact them in logs, prefer short-lived tokens and rotate anything that was exposed.
3. **What does data minimisation mean in practice?** Move and keep only the fields the agreed purpose needs, delete on the agreed schedule, and mask data used for testing.
4. **A customer asks whether their data trains your AI models. How do you answer?** Give your product's documented answer, and if you aren't sure, say you'll confirm in writing rather than guess.
5. **Your job leaked a token into logs. What happens next?** Revoke and rotate the token, purge the logs where possible, tell the customer contact, write the timeline and fix the logging so it can't recur.

## Further reading

- [OWASP Secrets Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html).
- [OWASP API Security Top 10](https://owasp.org/API-Security/).
- [What is GDPR](https://gdpr.eu/what-is-gdpr/), a plain overview of the EU's data protection rules.
