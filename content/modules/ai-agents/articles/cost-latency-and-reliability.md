---
title: Cost, latency and reliability for LLM apps and agents
summary: Where the money and the seconds go in an LLM feature, and the standard fixes - prompt caching, model routing, streaming, batching, retries with back-off, timeouts, fallbacks and budgets.
level: intermediate
minutes: 16
---
A demo agent that answers in 40 seconds and costs ₹8 per question is fine for a hackathon. In production the same agent runs a million times a month, users leave after a few seconds of waiting, and the provider returns rate-limit errors at the worst moment. This lesson is about the engineering that turns a working prototype into something a company can afford to run. After it you can estimate what a feature costs, explain where latency comes from, and name the standard fix for each problem. Interviewers for AI engineer and FDE roles ask about exactly this, because it is what separates people who have shipped from people who have only prompted.

## Where the cost comes from

Almost every hosted model charges per token, with separate prices for input (what you send) and output (what it writes). Output tokens usually cost three to five times more than input tokens. So the cost of one call is roughly:

`cost = input_tokens × input_price + output_tokens × output_price`

For an agent, multiply by the number of model calls in one task. An agent that loops eight times and re-sends the whole conversation each time pays for the early messages eight times. That is the single biggest surprise teams hit: **the context grows every turn, and you pay for all of it again on every call**.

A quick worked estimate. A support agent gets a 3,000-token system prompt with tool definitions, a 500-token user question, and makes 4 calls, each adding about 800 tokens of tool results. Each call writes about 300 tokens.

| Call | Input tokens | Output tokens |
|---|---|---|
| 1 | 3,500 | 300 |
| 2 | 4,600 | 300 |
| 3 | 5,700 | 300 |
| 4 | 6,800 | 300 |
| Total | 20,600 | 1,200 |

Even though each answer is short, input dominates. That tells you where to look first: the repeated system prompt and the growing tool results.

## Where the time goes

Latency for one call has two parts:

- **Time to first token (TTFT):** the model reads the whole input before it writes anything. Longer prompts mean a longer wait before the first word.
- **Generation time:** output is produced token by token, so a 1,000-token answer takes several times longer than a 200-token one.

For an agent, add the time of every tool call (a database query, an HTTP request, a search) and the fact that steps usually run one after another. A five-step agent with 2-second model calls and 1-second tools already takes 15 seconds.

```flow
title: Where an agent's 15 seconds go
User -> Model call 1: question (2s)
Model call 1 -> Order search: tool call (1s)
Order search -> Model call 2: results (2s)
Model call 2 -> Refund policy: tool call (1s)
Refund policy -> Model call 3: writes the answer (3s)
```

## Fix 1: prompt caching

Most providers can cache the start of a prompt (the "prefix") that stays the same across calls: the system prompt, tool definitions, a long document. The first call writes the cache at a small extra cost; later calls that start with exactly the same prefix read it at a fraction of the normal input price and with a shorter time to first token. Anthropic's docs, for example, list cache reads at about a tenth of the base input price.

Rules that make caching work:

- Put stable content first (tools, system prompt, reference documents) and changing content last (the user's message, timestamps).
- Do not put anything that changes per request, such as the current time or a request id, inside the cached prefix. One changed character breaks the cache for everything after it.
- Caches expire after a few minutes of no use, so caching helps most for busy features or multi-turn sessions.

## Fix 2: use the smallest model that passes your evals

Teams often build with the biggest model, then never revisit it. Run your eval set against smaller, cheaper models. Typical patterns:

- **Routing:** a small, fast model classifies the request; only hard ones go to the large model.
- **Cascades:** try the small model first; if its answer fails a check (a schema, a confidence score, a validator), retry with the large one.
- **Split the job:** use a small model for extraction and formatting, and the large one only for the step that needs reasoning.

The rule is simple: never change models without re-running evals, because a cheaper model that is wrong 5% more often can cost more in support tickets than it saves.

## Fix 3: send less, write less

- Trim tool results before putting them back in context. Return the five fields the model needs, not the whole JSON record.
- Summarise or drop old turns once a conversation gets long, keeping decisions and facts.
- Retrieve the top few chunks in RAG rather than the top twenty.
- Ask for short output: "Answer in at most three sentences", structured output with only the fields you need, and a sensible `max_tokens`.

## Fix 4: make it feel faster

- **Stream** the answer so the user sees words after the first token instead of waiting for the full reply.
- **Run independent steps in parallel.** If the agent needs the order history and the refund policy, fetch both at once.
- **Show progress** for long tasks ("Checking your orders…") so silence never reads as a crash.
- **Batch APIs** for work nobody is waiting on (nightly classification, evals). They are much cheaper but return results later.

## Reliability: things will fail

Provider APIs return rate-limit errors (HTTP 429), overloaded errors (529 or 503), timeouts and, occasionally, malformed output. A production app plans for each.

| Failure | Standard handling |
|---|---|
| 429 rate limit | Retry with exponential back-off and jitter; respect any `retry-after` header; queue work if it keeps happening |
| 5xx or overloaded | Retry a few times with back-off, then fall back to another model or provider |
| Timeout | Set a timeout on every call; for streaming, also time out if no token arrives for a while |
| Invalid JSON or schema | Use structured output or tool calling; validate; retry once with the validation error in the prompt |
| Agent loops forever | Cap the number of steps and the total tokens per task; stop and hand to a human |

A minimal retry wrapper with exponential back-off and jitter:

```python
import random, time

RETRYABLE = {429, 500, 502, 503, 529}

def call_with_retries(call, max_tries=5, base=0.5, cap=20):
    for attempt in range(max_tries):
        try:
            return call()
        except ApiError as e:
            if e.status not in RETRYABLE or attempt == max_tries - 1:
                raise
            wait = e.retry_after or min(cap, base * 2 ** attempt)
            time.sleep(wait * random.uniform(0.5, 1.0))  # jitter spreads retries out
```

Jitter matters: if a thousand clients all retry exactly 1, 2 and 4 seconds later, they hit the provider in synchronized waves and fail again.

## Budgets and guardrails on spend

- A **per-task budget**: a maximum number of steps, tool calls and tokens. When it is reached, the agent stops and says what it has done so far.
- A **per-user or per-tenant budget** per day, so one heavy user or a bug cannot run up a huge bill.
- **Alerts** on cost per request and cost per day, tracked in the same dashboards as latency and errors.
- **Idempotency** for tool calls that change things (refunds, emails). If a retry repeats a "send email" call, the user gets two emails. Pass an idempotency key so the second call is ignored.

## Measuring it

Log, for every request: model, input tokens, cached tokens, output tokens, latency (TTFT and total), number of steps, tool errors, and final outcome. With that you can answer the questions managers ask: what does one resolved ticket cost, what is the p95 latency, and did last week's prompt change make things cheaper or worse.

## Interview questions

**Q:** Our agent costs too much. Where do you look first?

At input tokens per task, because agents resend the growing context on every step. Check the system prompt and tool definitions (cache them), tool result sizes (trim them), the number of steps (cap them), and whether a smaller model passes the evals for some of the steps.

**Q:** What is prompt caching and how do you make sure it hits?

The provider stores the processed prefix of a prompt and reuses it when a later request starts with the same prefix, which cuts cost and time to first token. Keep stable content first and changing content last, and never put timestamps or ids in the cached part.

**Q:** How do you handle a 429 from the model provider?

Retry with exponential back-off and jitter, honour the retry-after header, limit the number of retries, and if it keeps happening, queue requests or spread load across models or keys you are allowed to use.

**Q:** Why add jitter to back-off?

So that many clients that failed at the same moment do not retry at the same moment and cause another spike.

**Q:** How would you make a 20-second agent feel faster?

Stream the final answer, show progress for each step, run independent tool calls in parallel, cache the prompt prefix to cut time to first token, and use a faster model for simple steps.

## Further reading

- [Prompt caching (Claude Platform Docs)](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) how caching works, prices and rules
- [Latency optimization (OpenAI API docs)](https://developers.openai.com/api/docs/guides/latency-optimization) seven principles for faster LLM apps
- [Building effective agents (Anthropic)](https://www.anthropic.com/engineering/building-effective-agents) when a simple workflow beats an agent
