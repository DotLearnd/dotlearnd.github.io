# Writing Korkai content

Every subject (module) lives in `content/modules/<module-id>/`. Company guides live in
`content/companies/<company-id>.md`. Run `npx tsx scripts/check-modules.ts <module-id>`
after every change; it lists every problem it finds. `npm test` and `npm run build`
run the same check.

## Module layout

```
content/modules/dbms/
  module.json            sections, in learning order
  articles/<slug>.md      one article per file
  quizzes/<slug>.json     6 to 8 questions per article
```

`module.json`:

```json
{
  "sections": [
    { "title": "Foundations", "blurb": "One line on what this section covers.", "articles": ["relational-model", "sql-basics"] },
    { "title": "Going deeper", "blurb": "…", "articles": ["indexes"] }
  ]
}
```

Slugs are lower-case words joined by dashes and must be unique inside the module. The
order in `module.json` is the reading order. Put beginner articles first.

## Article format

```markdown
---
title: Indexes and how a database finds rows fast
summary: One or two sentences, shown on cards and in search results.
level: intermediate
minutes: 14
---
Opening paragraph (no heading). Say what the reader will be able to do afterwards.

## First section
…
```

- `level` is `beginner`, `intermediate` or `advanced`. Korkai uses it with the reader's
  placement level to decide where they start.
- `minutes` is an honest reading time (about 200 words a minute, plus time for code).
- Use `##` and `###` headings only. Never `#`: the title is shown for you.
- Aim for 1,200 to 2,200 words. Teach, do not list: build each idea from a small
  example, then name it. Plain English, short sentences, no filler.
- End every article with these two sections, in this order:
  - `## Interview questions` – 5 to 8 questions an interviewer actually asks on this topic,
    each followed by a short model answer (2 to 5 sentences). Use `**Q:**` then the answer
    in the next paragraph.
  - `## Further reading` – 2 to 5 links to free resources (official docs, MDN,
    PostgreSQL docs, freeCodeCamp, well-known free courses or YouTube channels).
    Only use links you are sure exist; prefer stable official pages. Always `https://`.
- Tips and warnings go in blockquotes: `> **Tip:** …` or `> **Common mistake:** …`.
- Tables are welcome for comparisons.

### Code

- When code is language-neutral (an algorithm, a class design), write it in four
  consecutive fenced blocks in this exact order: `python`, `cpp`, `java`, `javascript`,
  with nothing but blank lines between them. Korkai shows them as tabs.
- For anything else use a single fenced block with its own language: `sql`, `bash`,
  `yaml`, `json`, `http`, `typescript`, `kotlin`, `swift`, `go`, `dockerfile`, `text`.
- Keep examples short and runnable.

### Animated diagrams

Theory articles should have at least one animated diagram. Two kinds exist, both played
one step at a time by the reader.

A sequence diagram, for messages between parties (protocols, request flows):

````markdown
```seq
title: TCP three-way handshake
actors: Client, Server
Client -> Server: SYN seq=100
note: The client picks a random starting sequence number.
Server -> Client: SYN-ACK seq=300 ack=101
Client --> Server: ACK ack=301
note: Both sides now agree on sequence numbers; data can flow.
```
````

- `actors:` is optional (order of first use otherwise); at most 6 actors, short names.
- `A -> B: label` is a message, `A --> B: label` a reply (dashed), `A -> A: label` a step
  inside one actor. `note:` after a message explains that step; a `note:` before the
  first message is shown at the start.

A flow diagram, for architectures and pipelines (boxes and arrows, laid out left to right):

````markdown
```flow
title: Read path with a cache
Client -> Load balancer -> App server
App server -> Cache: look up user:42
Cache -> App server: miss
note: On a miss the app falls back to the database.
App server -> Database: SELECT … WHERE id = 42
App server -> Cache: store for next time
```
````

- Each line is a chain `A -> B -> C: label`; the label belongs to the last hop.
- Edges light up in the order written, one per step. At most 12 boxes; keep names short.

## Quiz format

`quizzes/<slug>.json` is an array of 6 to 8 questions:

```json
[
  {
    "q": "A query filters on last_name and sorts by first_name. Which index serves both?",
    "options": ["(first_name)", "(last_name, first_name)", "(first_name, last_name)", "A hash index on last_name"],
    "answer": 1,
    "why": "A B-tree on (last_name, first_name) finds the rows by last_name and returns them already ordered by first_name."
  }
]
```

- Exactly 4 options; `answer` is the 0-based index of the right one.
- Spread the right answers across positions 0 to 3.
- Test understanding (what happens, which to choose, why), not trivia.
- `why` explains the right answer in one or two sentences.

## Company guides

`content/companies/<id>.md`, where `<id>` is the company name in lower case with dashes
(`goldman-sachs`, `tech-mahindra`, `hcltech`):

```markdown
---
name: Amazon
group: big-tech
summary: One or two sentences on what interviewing there is like.
updated: 2026-12
roles: SDE-1, SDE-2, Data engineer
---
## Overview
## Hiring process
## Timeline
## What they ask
## Commonly reported problems
## Tips
## Further reading
```

`group` is `big-tech`, `product-india` or `services`. The `Hiring process`, `What they ask`
and `Tips` sections are required. Describe processes as commonly reported by candidates
and point to the company's own careers page; processes change, so never state a detail
as guaranteed. Under `Commonly reported problems` list well-known LeetCode problems as
links (`https://leetcode.com/problems/<slug>/`).
