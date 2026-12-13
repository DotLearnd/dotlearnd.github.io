---
title: Deduplication and lead-to-account matching
summary: Why duplicate and unlinked records break routing, scoring and reporting, and how GTM engineers normalise, match and merge records safely.
level: intermediate
minutes: 13
---
Every go-to-market system eventually fills up with duplicates. The same person signs up twice with different emails, sales imports a conference list that overlaps the CRM, an enrichment tool creates a new company record because the name was spelled "Acme Inc." instead of "ACME, Inc". Duplicates look like a tidiness problem, but they break the things GTM engineers are paid to make work: routing sends one company's leads to three different reps, scores are split across records, and pipeline reports double-count deals. This lesson covers how to normalise data, match leads to accounts and merge records without losing information.

## Why it matters

Consider a company that is already a customer. A new person from that company fills in a demo form. If your system can't tell the lead belongs to an existing account, it may:

- Route it to a new-business rep instead of the account's owner.
- Send a "welcome, here's our product" email to an existing customer.
- Count it as a new opportunity in the funnel, inflating pipeline.

Lead-to-account matching, often called L2A, is the process of linking each incoming lead or contact to the right company record. Deduplication is the process of finding records that describe the same real thing and merging them. Both depend on the same building blocks: clean keys and a matching strategy.

## Step 1: normalise before you compare

Two strings that look different to a computer may be the same to a person. Normalising means turning values into a standard form before comparing them.

- **Emails:** lowercase, trim spaces. For some providers, dots and plus-tags in the local part are ignored, but treat that carefully and only for consumer domains.
- **Domains:** strip `http://`, `https://`, `www.` and paths, lowercase. `https://www.Acme.com/about` becomes `acme.com`.
- **Company names:** lowercase, remove punctuation, drop common suffixes such as "inc", "ltd", "llc", "pvt", "gmbh".
- **Phone numbers:** convert to a standard international format such as E.164 (`+919876543210`).
- **Countries and states:** map variations ("USA", "United States", "US") to one code.

```python
import re

SUFFIXES = {"inc", "ltd", "llc", "pvt", "private", "limited", "gmbh", "corp", "co"}

def norm_domain(url: str) -> str:
    d = url.strip().lower()
    d = re.sub(r"^https?://", "", d)
    d = d.split("/")[0]
    return d.removeprefix("www.")

def norm_company(name: str) -> str:
    words = re.sub(r"[^a-z0-9 ]", " ", name.lower()).split()
    return " ".join(w for w in words if w not in SUFFIXES)
```

With these, `ACME, Inc.` and `Acme Inc` both become `acme`.

## Step 2: choose matching keys

The strongest key for business-to-business matching is usually the email domain matched against the account's website domain. A lead with `priya@acme.com` almost certainly belongs to the account whose domain is `acme.com`. But there are traps:

- **Free email providers.** Gmail, Outlook, Yahoo and similar domains tell you nothing about the company. Keep a list of free domains and never match on them.
- **Subsidiaries and regional domains.** `acme.co.uk` and `acme.de` may be the same parent company. Some teams keep a list of alternate domains per account.
- **Shared domains.** Universities and large groups may host many separate organisations under one domain.

When the domain doesn't settle it, fall back to weaker signals: normalised company name, the enrichment provider's company id, country, and LinkedIn company URL.

## Step 3: exact, rule-based and fuzzy matching

Matching usually runs in tiers, strongest first:

1. **Exact match** on a strong key, such as normalised domain or a provider's company id.
2. **Rule-based match**, such as same normalised name and same country.
3. **Fuzzy match**, where names are similar but not identical: "Acme Logistics" and "Acme Logistic Services".

Fuzzy matching uses a similarity score. A simple and common choice is the ratio from Python's `difflib`, or token-based measures that ignore word order.

```python
from difflib import SequenceMatcher

def name_similarity(a: str, b: str) -> float:
    return SequenceMatcher(None, norm_company(a), norm_company(b)).ratio()

name_similarity("Acme Logistics Pvt Ltd", "ACME Logistic")  # about 0.96
```

Set two thresholds. Above the high threshold, match automatically. Between the two, send the pair to a human review queue. Below the low threshold, treat them as different. Tune the thresholds by sampling matches and checking them by hand; a wrong automatic merge is far more expensive than a review.

## Step 4: merging safely

Merging two records means picking a survivor and folding the other into it. Decisions to make:

- **Which record survives?** Often the older record, the one with an owner, or the one linked to the most activity.
- **Field-level rules.** For each field, choose a rule: keep the most recent non-empty value, keep the value from the most trusted source, or keep the survivor's value. Never let an empty value overwrite a filled one.
- **Related records.** Activities, opportunities, notes and campaign memberships must move to the survivor.
- **Audit.** Record what was merged into what, when, and by which rule, so a bad merge can be traced and undone.

Most CRMs, including Salesforce and HubSpot, have merge APIs that move related records for you. Use them rather than deleting and recreating records, which loses history.

## Prevent duplicates at the door

Cleaning up is slower than preventing. Put checks where records enter:

- On form submit, look up existing contacts by normalised email before creating a new one.
- On list import, run the match before loading and flag likely duplicates.
- In enrichment jobs, match on the provider's company id before creating companies.
- Use upserts keyed on a stable id rather than blind inserts.

## Measuring data quality

Track a few numbers on a dashboard so you know whether things are getting better:

| Metric | What it tells you |
| --- | --- |
| Duplicate rate | Share of contacts or accounts with a likely duplicate |
| Match rate | Share of new leads linked to an account automatically |
| Review queue size | Pairs waiting for a person to decide |
| Bad merge reports | Merges sales or support had to undo |

A rising match rate and a falling duplicate rate mean routing and reporting are becoming more reliable.

## Interview angle

GTM engineering interviews often include a practical task: "here is a CSV of 2,000 leads and a CSV of 500 accounts, link them". A strong approach is to normalise first, exclude free email domains, match exactly on domain, then fall back to name plus country with a fuzzy threshold, and report how many matched at each tier and how many need review. Mention that you'd sample the fuzzy matches by hand before trusting them, and that you'd add a check at form submit so the problem doesn't come back.

## Key takeaways

- Duplicates and unlinked leads break routing, scoring and reporting, not just tidiness.
- Normalise emails, domains, names, phones and countries before comparing.
- Match on email domain first, but exclude free email providers.
- Use tiers: exact, rule-based, then fuzzy with a human review band.
- Merge with clear survivor and field rules, move related records and keep an audit trail.
- Prevent duplicates at entry with lookups and upserts, and track data-quality metrics.

## Interview questions

1. **Link 2,000 leads to 500 accounts. How?** Normalise, drop free email domains, match exactly on domain, fall back to name plus country with a fuzzy band for review, and report counts per tier.
2. **Why not match on email domain alone?** Free email providers, subsidiaries with regional domains and shared domains all break it.
3. **How do you choose fuzzy matching thresholds?** Sample pairs at different scores, check them by hand and pick an auto-merge threshold where errors are rare, with a review band below it.
4. **What rules do you set for merging records?** Choose a survivor, set per-field rules, never overwrite filled values with empty ones, move related records and keep an audit trail.
5. **How do you stop duplicates coming back?** Look up before create on forms and imports, upsert on stable ids and track duplicate and match rates.

## Further reading

- [Record linkage on Wikipedia](https://en.wikipedia.org/wiki/Record_linkage), an overview of matching methods.
- [Python difflib documentation](https://docs.python.org/3/library/difflib.html).
- [Salesforce merge() API call](https://developer.salesforce.com/docs/atlas.en-us.api.meta/api/sforce_api_calls_merge.htm).
