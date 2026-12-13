---
title: Design a notification system
summary: A walkthrough of a system that sends push, SMS and email notifications at scale - requirements, user preferences, queues per channel, third-party providers, retries without duplicates, rate limits and tracking.
level: intermediate
minutes: 13
---
"Your order has shipped." "Your OTP is 482913." "Priya liked your post." Almost every product sends notifications, and behind them sits a system that decides who gets what, on which channel, when, and makes sure it arrives exactly once. After this lesson you will be able to design one end to end and explain how it stays reliable when providers fail.

## Step 1: Requirements

Functional:

- Channels: **mobile push** (iOS and Android), **SMS**, **email**, and in-app.
- Senders are other services: orders, payments, social, marketing.
- Two kinds of traffic: **transactional** (OTP, payment receipt; must be fast and reliable) and **bulk or marketing** (a campaign to 20 million users; can be slower).
- Users can choose which notifications they receive on which channel, and can unsubscribe.
- Templates with variables, in several languages.
- Scheduled sends ("tomorrow 9 am in the user's time zone").

Non-functional:

- Scale: say 50 million notifications a day, with spikes of 20,000 per second during campaigns.
- OTPs delivered within a few seconds.
- No lost notifications, and **no duplicates** for things like payment confirmations.
- Respect provider rate limits and per-user frequency caps.

Quick maths: 50 million a day is about 600 per second on average; plan for 30 to 50 times that at peak.

## Step 2: The big picture

```flow
title: Notification system overview
Order service -> Notification API: send(user 42, "order_shipped", data)
Notification API -> Preferences and templates: allowed? which channels? render
Notification API -> Push queue: push job
Notification API -> Email queue: email job
Push queue -> Push workers -> APNs and FCM
Email queue -> Email workers -> Email provider
note: Each channel has its own queue and workers, so a slow email provider never delays push.
```

Components:

1. **Notification API**: the one entry point for all internal senders. Validates the request, applies preferences, renders templates, and enqueues jobs.
2. **User and device store**: email address, phone number, and device tokens for push. One user may have three phones and a tablet.
3. **Preferences store**: per user, per category, per channel opt-ins.
4. **Template service**: templates with versions and languages.
5. **Queues per channel and priority**: transactional and bulk separated.
6. **Channel workers**: pull jobs, call the right provider, record results.
7. **Third-party providers**: APNs for iOS, FCM for Android and web, an SMS gateway, an email service.
8. **Notification log**: every send with its status, for retries, analytics and support.

## Step 3: The send path in detail

When the order service calls `send(user=42, type="order_shipped", data={...}, idempotency_key="order-8812-shipped")`:

1. **Deduplicate**: if this idempotency key was seen, return the earlier result. Senders retry too, and this stops double sends at the front door.
2. **Check preferences**: has user 42 opted out of shipping updates on SMS? Is it quiet hours in their time zone (for non-urgent messages)? Have they hit a frequency cap, such as 3 marketing pushes a day?
3. **Look up contact details**: device tokens, email, phone.
4. **Render** the template in the user's language.
5. **Write a log row** with status `queued`, one per channel.
6. **Enqueue** a job per channel and per device.

The API returns quickly. Delivery happens asynchronously.

## Step 4: Why queues, and how many

Queues (Kafka, SQS, RabbitMQ) give you:

- **Buffering**: a 20-million-user campaign is enqueued in minutes and drained at whatever rate the providers allow.
- **Isolation**: separate queues per channel mean an SMS provider outage does not block email or push.
- **Priority**: separate **transactional** and **bulk** queues, with more workers on transactional. An OTP should never wait behind a marketing blast.
- **Retries**: failed jobs go back with a delay.

```flow
title: Separate queues by channel and priority
Notification API -> SMS transactional queue: OTP 482913
Notification API -> SMS bulk queue: festival offer x 2M
SMS transactional queue -> SMS workers (many): send now
SMS bulk queue -> SMS workers (few): drip at provider limit
note: OTPs keep flowing even while the campaign drains for an hour.
```

## Step 5: Talking to providers

Workers call external services, which fail, slow down and impose limits.

- **Rate limits**: APNs, FCM and SMS gateways cap throughput. Workers use a shared token bucket per provider so they never exceed it.
- **Retries with backoff and jitter** on temporary errors (timeouts, 5xx, 429).
- **Do not retry permanent errors**: an invalid device token or a bounced email address. Mark the token or address invalid so you stop sending to it. FCM and APNs tell you when a token is no longer registered.
- **Fallback providers**: for SMS, keep two gateways. If the primary's error rate spikes, a circuit breaker switches traffic to the secondary.
- **Dead letter queue**: after the maximum retries, move the job aside for inspection instead of retrying forever.

## Step 6: Exactly once, or close to it

Queues normally deliver **at least once**: a worker might send an SMS, then crash before acknowledging the job, and another worker sends it again.

You cannot make an SMS provider transactional, but you can get close:

- Give each send a stable ID (from the idempotency key plus channel and device).
- Before calling the provider, the worker marks the log row `sending` with a conditional update ("only if status is queued"). If the update fails, another worker already has it.
- Many providers accept your own message ID and drop duplicates within a window.

For a "liked your post" push, an occasional duplicate is harmless. For a payment receipt, these steps matter. Saying where you would spend the effort is a good signal.

## Step 7: Bulk campaigns

Sending 20 million marketing messages is a different shape of work:

1. A campaign service picks the audience with a query over user data, producing user IDs in batches.
2. A **fan-out** job enqueues batches of, say, 1,000 users, each processed by workers that check preferences and render templates.
3. Sends are **throttled** to provider limits and spread over time.
4. Time-zone-aware sends are scheduled per zone so everyone gets "good morning" at 9 am local time.

Keep campaigns on the bulk path, with their own workers, so they cannot slow transactional traffic.

## Step 8: Scheduling

For "send at 9 am tomorrow", store scheduled jobs in a table indexed by send time. A scheduler polls every few seconds for due jobs and moves them into the normal queue. For millions of scheduled items, partition the table by time bucket and run several scheduler workers, each owning a set of partitions, so no job is picked twice.

## Step 9: Tracking and analytics

Every notification moves through states: `queued → sent → delivered → opened/clicked`, or `failed`. Providers report delivery and bounces through webhooks; push opens and email clicks come back through tracking links or the app.

Write these events to a queue and into an analytics store. Product teams then see delivery rates and open rates per campaign, and support can answer "did the user get the OTP?".

## Step 10: In-app notifications and the bell icon

The in-app inbox (the bell with a red badge) is a feed stored per user in a database, partitioned by user ID, newest first. The unread count is kept as a counter, cached in Redis. If the user is online, a WebSocket connection pushes the new item instantly; if not, they see it on the next app open.

## Scaling summary

- The API and workers are stateless; scale them out.
- Queues partitioned by channel and priority absorb spikes.
- The log table is write-heavy and append-only; partition it by time and expire old rows.
- Preferences and device tokens are read on every send; cache them.

## Interview questions

**Q:** How do you make sure OTPs are not delayed by a big marketing campaign?

Use separate queues and worker pools for transactional and bulk traffic, with priority and more capacity on the transactional path. Bulk sends are throttled so they never use the provider capacity OTPs need.

**Q:** How do you avoid sending the same notification twice?

Require an idempotency key from senders and deduplicate at the API. In workers, claim each send with a conditional status update before calling the provider, and pass a stable message ID to providers that support deduplication. Queues are at-least-once, so the system must tolerate redelivery.

**Q:** What happens when the SMS provider is down?

Workers see errors, retry with backoff, and a circuit breaker routes traffic to a secondary provider. Jobs that still fail go to a dead letter queue for inspection, and the notification log shows their status.

**Q:** How do you handle invalid device tokens?

APNs and FCM report unregistered tokens. Workers mark those tokens invalid in the device store and stop sending to them, which also keeps provider reputation and costs healthy.

**Q:** How would you send a campaign to 20 million users at 9 am in each user's time zone?

Group the audience by time zone, schedule a job per zone, and when each fires, fan out batches to the bulk queue. Workers check preferences and frequency caps, then send at the provider's allowed rate.

**Q:** Why have a single notification service instead of each team calling providers directly?

One place enforces user preferences, unsubscribes, frequency caps, templates, rate limits and tracking. Without it every team re-implements these and users get spammed or miss opt-outs.

## Further reading

- [Firebase Cloud Messaging documentation](https://firebase.google.com/docs/cloud-messaging)
- [Sending notification requests to APNs (Apple developer docs)](https://developer.apple.com/documentation/usernotifications/sending-notification-requests-to-apns)
- [Amazon SQS dead-letter queues](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-dead-letter-queues.html)
