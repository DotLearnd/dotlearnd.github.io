---
title: Supporting customers in production
summary: What happens after go-live - monitoring a deployment, handling incidents with a customer, runbooks, on-call habits, and handing work over so it keeps running without you.
level: intermediate
minutes: 13
---
The pilot went well, the customer signed, and your integration is now running in production. For many engineers this is where the story ends. For a forward deployed engineer it is where a new kind of work starts: keeping a system healthy inside a customer's environment you don't fully control, responding when it breaks, and gradually handing it over so it doesn't depend on you. This lesson covers monitoring, incidents, runbooks and handover.

## What "production" means at a customer

Production at a customer is messier than production in your own company. You may not have access to their servers. Their network team may change a firewall rule without telling you. An upstream system you read from may be upgraded over the weekend. Their users may start using your feature in a way nobody planned. So the first job is visibility: you need to know about problems before the customer's executives do.

## Monitoring that catches real problems

Good monitoring answers one question: is the thing the customer cares about working? That is usually a business outcome, not a server metric. For a ticket-routing integration, the customer cares that tickets get routed within a few minutes. CPU usage on the worker is only a clue.

Useful signals, roughly from most to least important:

- **Freshness.** When did the last successful run finish? If the nightly sync last succeeded 30 hours ago, something is wrong even if no error was logged.
- **Volume.** How many records were processed compared with normal? A sync that "succeeds" with zero records is often broken.
- **Error rate.** What share of records failed validation or were rejected by an API?
- **Latency.** How long from an event happening to your system acting on it?
- **Saturation.** Queues growing, rate limits being hit, disk filling.

A simple freshness and volume check catches a surprising number of failures:

```python
from datetime import datetime, timedelta, timezone

def check_run(last_success: datetime, processed: int, typical: int) -> list[str]:
    alerts = []
    if datetime.now(timezone.utc) - last_success > timedelta(hours=26):
        alerts.append("sync is stale: no success in over 26 hours")
    if typical and processed < typical * 0.2:
        alerts.append(f"volume dropped: {processed} records vs about {typical} usually")
    return alerts
```

Send alerts where someone will see them and act, and keep them rare. An alert that fires every day for no reason trains everyone to ignore it, including the day it matters.

## Service levels

Before go-live, agree in writing what "working" means. A service level objective (SLO) is a target such as "99% of tickets routed within five minutes, measured monthly". A service level agreement (SLA) is the contractual promise, often looser, with consequences if missed. As an FDE you mostly care about the SLO, because it tells you when to worry. If you're well inside it, you have room to make changes. If you're close to missing it, slow down and fix reliability first.

## When something breaks

Incidents at a customer follow the same pattern as any incident, with extra care for communication.

1. **Detect and acknowledge.** Tell the customer contact you're looking at it, even before you know the cause. Silence makes people assume the worst.
2. **Mitigate.** Restore service first: roll back the last change, pause the job, switch to a manual fallback. Finding the root cause can wait an hour; the customer's operations can't.
3. **Communicate on a rhythm.** Send short updates at a promised interval, such as every 30 minutes, even if the update is "still investigating". Include what is affected, what you're doing and when the next update comes.
4. **Resolve and confirm.** Fix the problem, then check with the customer that their users see it working.
5. **Review.** Write a short post-incident review.

Common causes are worth checking first: an expired credential, a changed schema upstream, a rate limit, a full disk, or a recent deployment. Many incidents trace back to the last thing that changed.

## Blameless reviews

A post-incident review explains what happened and how to stop it happening again. "Blameless" means the review looks for system causes, not someone to punish. If an engineer ran the wrong command, ask why the system let one command cause so much damage and what guardrail would stop it. People share the truth when they won't be punished for it, and the truth is what you need to fix the system.

A short review template:

- Summary: what users experienced and for how long.
- Timeline: detection, key actions, resolution, with times.
- Root cause and contributing factors.
- What went well, what didn't.
- Action items, each with an owner and a date.

Share the customer-facing version with your contact. Customers usually trust you more after a well-handled incident with a clear review than before it.

## Runbooks

A runbook is a written guide for handling a known situation: "the nightly sync failed", "the API is returning 429 rate-limit errors", "a customer reports missing records". Each entry has the symptom, how to confirm it, the steps to fix it and when to escalate. Runbooks mean that whoever is on call at 3 AM, including the customer's own team, can fix common problems without waking you.

Write a runbook entry the second time you fix the same problem. Test it by having someone else follow it.

## On-call without burning out

FDEs sometimes end up as the unofficial 24/7 support for "their" customers. That doesn't scale and wears people out. Healthier patterns:

- Route alerts to a shared rotation, not one person's phone.
- Agree support hours with the customer and what counts as urgent outside them.
- Make sure the customer's own team can handle first-level issues using the runbooks.
- After every out-of-hours page, ask whether better automation or a runbook would have prevented it.

## Handing over

The final test of an FDE deployment is whether it keeps running when you move on to the next customer. A good handover includes:

- An architecture note: what runs where, what it connects to and which accounts it uses.
- The runbooks and the monitoring dashboards.
- An access list, with anything you no longer need removed.
- Named owners on the customer side and on your company's support team.
- A shadowing period where the new owners handle issues while you watch, then the reverse.

If the customer still messages you personally about every small issue a month later, the handover isn't finished.

## Interview angle

Interviewers often ask, "a customer calls at 9 PM saying your integration is down and their CEO is angry - walk me through what you do." Show the order: acknowledge quickly, check the obvious recent changes, mitigate before root-causing, give updates on a fixed rhythm, then do a blameless review with action items. Mention that you'd also fix whatever let the problem reach the CEO before your monitoring caught it.

## Key takeaways

- Monitor the outcome the customer cares about, starting with freshness and volume.
- Keep alerts rare and actionable so people trust them.
- In an incident: acknowledge, mitigate, update on a rhythm, resolve, then review.
- Run blameless reviews that look for system causes and end in owned action items.
- Write runbooks so others, including the customer's team, can fix common problems.
- Plan the handover from the start; the deployment should outlive your involvement.

## Interview questions

1. **A customer calls at 9 PM saying your integration is down. Walk me through it.** Acknowledge quickly, check recent changes, mitigate before root-causing, update on a fixed rhythm, confirm the fix with them, then run a blameless review.
2. **What would you monitor for a nightly data sync?** Freshness of the last success, volume against normal, error rate, latency and queue growth.
3. **What's the difference between an SLO and an SLA?** An SLO is the internal target you work to; an SLA is the contractual promise, usually looser, with consequences.
4. **How do you avoid becoming the customer's 24/7 support?** Shared on-call rotations, agreed support hours, runbooks the customer's team can use and automation for repeat pages.
5. **What goes into a handover?** Architecture note, runbooks, dashboards, a cleaned access list, named owners and a shadowing period.

## Further reading

- [Google SRE book: Postmortem culture](https://sre.google/sre-book/postmortem-culture/).
- [Google SRE workbook: Alerting on SLOs](https://sre.google/workbook/alerting-on-slos/).
- [Atlassian: blameless postmortems](https://www.atlassian.com/incident-management/postmortem/blameless).
