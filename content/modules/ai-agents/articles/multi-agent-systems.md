---
title: Multi-agent systems - orchestrators, subagents, handoffs and when not to use them
summary: When one agent is not enough - the orchestrator-worker pattern, parallel subagents, handoffs between specialist agents, shared state and memory, the extra cost and failure modes of multi-agent designs, and how to decide between one agent and many.
level: advanced
minutes: 15
---
Once a single agent works, the next idea is usually "let's have many agents": a researcher, a coder, a reviewer, all talking to each other. Sometimes that is exactly right. Anthropic has described a research system where a lead agent sends several subagents to search in parallel, and it beat a single agent clearly on broad research questions. But multi-agent systems also cost several times more tokens, are harder to debug, and fail in new ways. This lesson explains the main patterns, what they are good for, and the questions to ask before splitting one agent into many, which is exactly what interviewers probe when you mention "multi-agent" on your resume.

## Why use more than one agent

A single agent has one context window and works one step at a time. Multiple agents help when:

- **The work splits into independent parts** that can run in parallel, such as researching ten companies or checking twenty files.
- **The total information is larger than one context window.** Each subagent reads a lot and returns a short summary, so the lead agent's context stays clean.
- **Different parts need different tools or instructions**, and one giant prompt with every tool makes the agent worse at each.

If none of these apply, one agent (or a simple workflow) is usually better.

## Pattern 1: orchestrator and workers

A lead agent (orchestrator) plans the task, starts subagents with focused instructions, collects their results and writes the final answer.

```flow
title: Orchestrator with parallel subagents
User -> Lead agent: research question
Lead agent -> Subagent A: search topic 1
Lead agent -> Subagent B: search topic 2
Lead agent -> Subagent C: search topic 3
Subagent A -> Lead agent: short findings
Subagent B -> Lead agent: short findings
Subagent C -> Lead agent: short findings
Lead agent -> User: combined answer with sources
```

What makes it work in practice:

- **Clear task descriptions for each subagent:** the goal, the output format, the tools to use, and where its task ends. Vague instructions lead to subagents duplicating each other or wandering off.
- **Scaling effort to the question:** a simple fact needs one subagent; a broad comparison might need many.
- **Compressed results:** subagents return summaries and sources, not everything they read.

## Pattern 2: handoffs between specialists

Instead of a boss and workers, control passes from one agent to another. A triage agent reads a support request and hands it to a billing agent or a technical agent, each with its own prompt and tools. The OpenAI Agents SDK and LangGraph both have this idea built in.

Handoffs suit conversations where one specialist should own the user at a time. Pass a concise summary of the conversation with each handoff, so the next agent does not ask the user everything again.

## Pattern 3: generator and critic

One agent produces a draft (code, an answer, a plan) and another reviews it against criteria and sends it back with feedback, for a limited number of rounds. This is the evaluator-optimizer workflow from the agent patterns lesson, sometimes built with two agents. It helps when there are clear criteria the critic can check, such as tests passing or a rubric.

## Shared state and memory

Agents need a way to share what they know:

- **Message passing:** results go back to the orchestrator as text. Simple and easy to trace.
- **A shared store:** agents write findings, files or plans to a shared place (a database, a file system, a task board) and pass references instead of full content. This avoids copying large outputs through every context.
- **Long-running memory:** the lead agent saves its plan to external memory, so it can continue if its context fills up.

Whatever you choose, decide who is allowed to write what, or agents overwrite each other's work.

## The costs

Multi-agent systems are not free upgrades.

| Cost | Why |
|---|---|
| Tokens | Every subagent has its own context and tool calls; total usage can be several times a single agent's. |
| Latency | Parallel subagents help, but the orchestrator still waits for the slowest one. |
| Coordination errors | Duplicated work, contradicting results, gaps nobody covered. |
| Debugging | A wrong answer could come from any agent or any handoff. |
| Compounding errors | A small mistake early can spread through every later step. |

This is why the advice from teams who have built them is consistent: start with the simplest design, measure, and add agents only where the gain is clear.

## When not to use multiple agents

- Tasks that are mostly sequential, where each step depends on the previous one (most coding tasks).
- Tasks that need all the information in one place to make a decision.
- Small tasks where coordination costs more than the work.
- When you have no evals: you cannot tell whether the extra agents helped.

## Making multi-agent systems reliable

- **Trace everything:** each agent's inputs, tool calls, outputs, tokens and time, linked by one trace id, so you can replay a bad run.
- **Limit steps and budgets** for each agent and for the whole run.
- **Give subagents only the tools they need**, which also limits damage if one goes wrong.
- **Make the orchestrator verify** results (check sources, run tests) instead of trusting them blindly.
- **Evaluate end to end** on real tasks, and compare with a single-agent baseline on the same set.

## Interview questions

**Q:** When would you use a multi-agent design instead of a single agent?

When the task splits into independent parallel parts, when the information exceeds one context window, or when parts need very different tools and instructions, and only if evals show the gain is worth the extra cost.

**Q:** What is the orchestrator-worker pattern?

A lead agent plans the task, sends focused subtasks to worker agents (often in parallel), collects their compressed results and produces the final output.

**Q:** What are the main downsides of multi-agent systems?

Higher token cost, coordination errors such as duplicated or missing work, harder debugging, and errors that compound across agents.

**Q:** How do agents share large results without filling each other's context?

They write results to a shared store and pass references or short summaries, rather than passing the full content through every message.

## Further reading

- [How we built our multi-agent research system (Anthropic)](https://www.anthropic.com/engineering/multi-agent-research-system) lessons from a production orchestrator-worker system
- [Building effective agents (Anthropic)](https://www.anthropic.com/engineering/building-effective-agents) why simple patterns often beat complex ones
