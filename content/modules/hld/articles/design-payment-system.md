---
title: Design a payment system
summary: A walkthrough of how an online checkout takes money safely - payment service providers, idempotency keys, a payment state machine, webhooks, a double-entry ledger, reconciliation and handling the unknown result.
level: advanced
minutes: 15
---
Payments are where "eventually consistent" and "retry on failure" stop being casual phrases. Charge someone twice and they lose trust; lose a payment and you lose money. Interviewers ask this question to see whether you think about correctness first: idempotency, state, auditing and what happens when you do not know whether a charge went through. After this lesson you will be able to design the payment flow for an e-commerce checkout and defend every safety measure in it.

## Step 1: Requirements

Functional:

- A customer pays for an order with a card, UPI or wallet.
- Refunds, full and partial.
- Sellers or merchants are paid out later (we will touch on this).
- A full record of every money movement for accounting and support.

Non-functional:

- **Correctness above all**: never charge twice, never lose a successful payment.
- Reliability: the system must handle provider timeouts and its own crashes.
- Security and compliance: avoid handling raw card numbers.
- Scale is modest compared with other designs: even 1 million orders a day is about 12 payments per second on average, perhaps 100 at peak. This is a correctness problem, not a throughput problem. Say so.

## Step 2: Do not touch card numbers

Storing or even passing raw card numbers through your servers puts you under heavy PCI DSS compliance rules. Instead, use a **payment service provider (PSP)** such as Stripe, Razorpay, Adyen or PayPal.

The customer types card details into the PSP's hosted form or SDK in their browser or app. The PSP returns a **token** that represents the card. Your servers only ever see the token. The PSP talks to card networks and banks.

```flow
title: Who talks to whom
Customer browser -> PSP form: card number (never hits our servers)
PSP form -> Customer browser: payment method token
Customer browser -> Checkout service: pay order 991 with token
Checkout service -> Payment service: charge 1,499 rupees
Payment service -> PSP: create payment (idempotency key)
PSP -> Card network and bank: authorise
note: Our systems hold only tokens, amounts and statuses.
```

## Step 3: The core services

- **Checkout / order service**: owns the order and asks for payment.
- **Payment service**: owns payment records and their state machine, talks to PSPs.
- **Ledger service**: an append-only, double-entry record of all money movements.
- **Wallet or balance service** (if you have stored balances or merchant balances).
- **Reconciliation jobs**: compare our records with PSP and bank reports daily.

## Step 4: Idempotency keys

The single most important idea. A customer double-clicks "Pay". A mobile app retries after a network timeout. The checkout service crashes after sending the charge but before saving the result, then retries on restart. Each of these could send two charges.

The fix: every payment attempt carries an **idempotency key**, a unique ID generated once per attempt, for example tied to the order ID and attempt number.

- The payment service stores the key with a unique constraint. A second request with the same key returns the stored result instead of charging again.
- The payment service passes its own idempotency key to the PSP. Stripe, Razorpay and others honour it, so even if we send the same request twice, the provider charges once.

```seq
title: A retry that does not double charge
actors: Checkout, Payment service, PSP
Checkout -> Payment service: charge order 991, key k-991-1
Payment service -> PSP: create payment, key k-991-1
note: The response is lost on the network. Checkout times out.
Checkout -> Payment service: retry, key k-991-1
Payment service -> Payment service: key exists, status pending
Payment service -> PSP: get status for k-991-1
PSP --> Payment service: succeeded (charged once)
Payment service --> Checkout: succeeded
```

## Step 5: A payment state machine

Each payment is a row with a clear status:

`created → pending → succeeded` or `failed`, and later `refunded` or `partially_refunded`.

Rules:

- Write the row as `created` **before** calling the PSP. If we crash mid-call, a background job finds payments stuck in `pending` and asks the PSP for their real status.
- Every transition is a conditional update: "set to succeeded only if currently pending". Duplicate events from webhooks or retries cannot move a payment backwards or apply twice.
- Never delete payment rows. Corrections are new records.

## Step 6: The unknown outcome

A request to the PSP times out. Did the charge happen? You do not know. This is the heart of the problem.

Wrong answers: assume failure and let the customer pay again (possible double charge), or assume success and ship the order (possible free goods).

Right answer: mark the payment `pending` (unknown), tell the customer "we are confirming your payment", then find out:

1. **Query the PSP** by idempotency key or payment ID, with backoff.
2. **Webhooks**: the PSP will call our endpoint when the payment settles.
3. **Reconciliation** at the end of the day catches anything still unresolved.

Only when the status is known does the order move forward or get cancelled.

## Step 7: Webhooks

PSPs send events like `payment.succeeded` or `refund.processed` to an HTTPS endpoint you host. Handle them carefully:

- **Verify the signature** on every webhook so attackers cannot fake a "succeeded" event.
- **Expect duplicates and disorder**: the PSP retries until you return 200, and events can arrive out of order. Store the event ID; ignore ones you have processed. Apply transitions conditionally.
- **Acknowledge fast**: save the event to a queue and return 200; process it asynchronously.

## Step 8: The ledger

Money must always be traceable. Use **double-entry bookkeeping**: every movement is recorded as at least two entries that sum to zero, a debit in one account and a credit in another.

A customer pays 1,499 rupees for an order with a 10% platform fee:

| Entry | Account | Debit | Credit |
|---|---|---|---|
| 1 | Customer payments receivable | 1,499 | |
| 2 | Seller payable | | 1,349.10 |
| 3 | Platform fee revenue | | 149.90 |

Debits equal credits, so the books balance. Properties:

- **Append-only**: never update or delete entries. A refund is new entries that reverse the originals.
- **Balances are sums** of entries, which can be cached but always recomputed from the log.
- **Auditable**: every rupee can be traced to a reason and a time.

Store amounts as **integers in the smallest unit** (paise, cents), never floating point. `0.1 + 0.2` is not `0.3` in floating point, and money cannot tolerate that.

## Step 9: Reconciliation

Systems disagree sometimes: a webhook was lost, a bank reversed a charge, a bug recorded the wrong amount. Every day, a reconciliation job downloads the PSP's settlement report and compares it line by line with our payment records and ledger:

- Matched: fine.
- In PSP but not ours, or status differs: flag, auto-fix where safe, otherwise send to an operations queue.
- Amounts differ: always investigate.

Reconciliation is the safety net that makes the whole system trustworthy. Interviewers like hearing it.

## Step 10: Payouts and the order flow

Placing an order touches several services: reserve stock, charge payment, confirm order. Distributed transactions across services are impractical, so use a **saga**: a sequence of local steps, each with a compensating action.

1. Reserve inventory (compensate: release it).
2. Charge payment (compensate: refund).
3. Confirm order and notify.

If payment fails, release the inventory. If confirmation fails after payment, refund. Each step is idempotent so it can be retried safely.

Seller payouts run later in batches: sum each seller's ledger balance after the refund window, send payouts through the PSP or bank, and record the payout as ledger entries.

## Step 11: Security and fraud

- Tokens only, TLS everywhere, secrets in a vault.
- Fraud scoring before charging: velocity checks (many attempts from one card or device), mismatched countries, risky amounts. Ask for extra verification such as 3-D Secure when risky.
- Strict access control and audit logs on who can issue refunds.

## Interview questions

**Q:** How do you prevent charging a customer twice?

Every payment attempt gets an idempotency key stored with a unique constraint, so repeat requests return the original result. We pass an idempotency key to the PSP too, so even duplicate calls to the provider charge only once.

**Q:** The PSP call times out. What do you do?

Treat the outcome as unknown: keep the payment pending, then query the PSP by key with backoff and wait for the webhook. The order proceeds only once the status is confirmed. Reconciliation catches anything still unresolved.

**Q:** Why use a double-entry ledger?

Every movement is recorded as balanced debits and credits in an append-only log, so money is never created or lost silently, balances can always be recomputed, and every amount is auditable. Refunds are new reversing entries rather than edits.

**Q:** How do you handle webhooks safely?

Verify the signature, store the event ID to ignore duplicates, apply state transitions conditionally to tolerate disorder, and acknowledge quickly by queuing the event for asynchronous processing.

**Q:** Why not store money as a float?

Floating point cannot represent many decimal values exactly, so sums drift by tiny amounts. Store integers in the smallest currency unit, such as paise, and convert only for display.

**Q:** How does placing an order stay consistent across inventory, payment and orders?

With a saga: each step is a local transaction with a compensating action, such as releasing stock or refunding. Steps are idempotent so retries are safe, and the saga's state is stored so it can resume after crashes.

## Further reading

- [Designing robust and predictable APIs with idempotency (Stripe blog)](https://stripe.com/blog/idempotency)
- [Stripe webhooks documentation](https://docs.stripe.com/webhooks)
- [PCI Security Standards Council](https://www.pcisecuritystandards.org/)
