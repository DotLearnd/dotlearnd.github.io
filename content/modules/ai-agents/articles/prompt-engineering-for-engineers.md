---
title: Prompt engineering for engineers - system prompts, examples, structure and iteration
summary: Prompting as an engineering discipline - writing clear system prompts, giving context and examples, structuring input with tags, asking for reasoning, controlling output format, handling long documents, and improving prompts with an eval set instead of guesswork.
level: beginner
minutes: 15
---
Prompt engineering has a bad reputation because of "secret magic phrases" posts. In real AI engineering work it is much more ordinary and much more useful: the prompt is the specification you hand to a very capable but very literal colleague who knows nothing about your company, your users or your edge cases. Most bad outputs come from prompts that leave out information a human expert would need. This lesson treats prompts like code: clear, structured, versioned and tested. After it you can write a production system prompt, explain each technique you used, and improve a prompt with evidence.

## The mental model: a brilliant new hire

Imagine giving the task to a smart engineer on their first day. They do not know:

- who the users are and what they need,
- what "good" output looks like,
- which rules matter (tone, legal limits, formats),
- what to do when the input is unclear or missing.

Everything they need must be in the prompt. A useful test: **if you showed the prompt to a colleague with no context, could they do the task well?** If not, the model will struggle too.

## Anatomy of a good system prompt

A system prompt sets the role, context and rules that stay the same across conversations.

```text
You are the support assistant for LearnD, a free interview-prep website for
students and early-career engineers in India.

## What you do
- Answer questions about using LearnD: courses, paths, progress, badges, account.
- For study questions, explain clearly and point to the matching LearnD lesson.

## Rules
- If you are not sure about a LearnD feature, say so; never invent features.
- Never ask for passwords. For account problems, point to Settings > Account.
- Keep answers under 150 words unless the user asks for more.

## Format
Plain sentences. Use a short numbered list only for steps.
```

What makes it work:

- **Role and audience** up front.
- **Scope**: what it does and does not do.
- **Rules with reasons** where they are not obvious. "Never ask for passwords, because LearnD staff never need them" helps the model generalise to related cases.
- **Format** stated explicitly.
- **What to do when unsure**, which prevents confident made-up answers.

## Technique 1: be specific and say what you want, not only what to avoid

"Write a short summary" leaves length, audience and focus open. Better: "Summarise this bug report in 3 bullet points for the on-call engineer: what broke, since when, and the first thing to check." Instructions phrased positively ("write in plain sentences") usually work better than a list of don'ts.

## Technique 2: give examples (few-shot prompting)

Examples are the fastest way to show format and judgment. Give two to five varied examples, including a tricky one:

```text
Classify each support message as BUG, QUESTION, or FEATURE_REQUEST.

<example>
Message: The quiz shows question 3 twice.
Label: BUG
</example>
<example>
Message: Can I reset my streak?
Label: QUESTION
</example>
<example>
Message: Please add Kotlin to the code tabs.
Label: FEATURE_REQUEST
</example>

Message: {message}
Label:
```

Make the examples diverse, so the model does not copy surface details such as length or wording.

## Technique 3: structure input with tags

When a prompt mixes instructions, documents and user input, wrap each part in clear tags such as `<document>`, `<instructions>` and `<user_question>`. It stops the model confusing data with instructions, makes prompts easier to read and template, and lets you refer to parts by name ("using only the text in `<document>`"). It also helps against **prompt injection**, where text inside a document tries to act as an instruction: tell the model that content inside the document tags is data to analyse, never instructions to follow. (Tags reduce the risk; they do not remove it, so tools that act must still have their own checks.)

## Technique 4: let the model think before answering

For multi-step reasoning (debugging, maths, comparing options), asking the model to reason first improves accuracy. Many current models have a built-in "extended thinking" or reasoning mode you can switch on; otherwise ask for reasoning in a separate tagged section, then the answer in another tag, so your code can show only the answer. Do not use this for simple lookups; it adds cost and latency for no gain.

## Technique 5: control the output format

- Ask for **JSON with a stated schema**, or better, use the provider's **structured output** or tool-calling feature, which guarantees valid JSON.
- Say what to return when there is nothing to return ("If no date is mentioned, use null").
- Prefill or start the answer where the API allows it, for example starting the response with `{` for JSON.
- Keep the format of your prompt close to the format you want back; a prompt full of markdown tends to produce markdown.

## Technique 6: long documents

- Put long documents **at the top** of the prompt and the question **at the end**; providers report better quality this way.
- Ask the model to **quote the relevant passages first**, then answer from them. This keeps answers grounded and makes them easy to check.
- Give each document its own tags with metadata (source, date).

## Technique 7: chain prompts instead of one giant prompt

A single prompt that researches, writes, checks and formats will do each step worse than four focused prompts. Split complex tasks into steps, pass the output of one as input to the next, and check between steps. This is the same idea as the workflows in the agent patterns lesson.

## Iterating like an engineer

Prompts are code, so treat them that way:

1. **Write success criteria** first: what does a good answer look like, and how will you check it?
2. **Build a small eval set**: 20 to 100 real or realistic inputs with expected outputs or grading rules, including edge cases (empty input, rude user, injection attempt, other languages).
3. **Change one thing at a time** and re-run the eval set.
4. **Version prompts** in git with the code, and record which version produced which results.
5. **Watch production** for new failure types and add them to the eval set.

Without step 2, you are tuning by vibes: fixing the example in front of you and silently breaking three others.

## Interview questions

**Q:** How do you write a good system prompt?

State the role and audience, the task and its scope, rules with reasons, the output format, and what to do when unsure. Test it against a set of realistic inputs, including edge cases.

**Q:** What is few-shot prompting and when do you use it?

Including a few input-output examples in the prompt to show the format and judgment you want. Use it when instructions alone give inconsistent formats or labels, and make the examples diverse.

**Q:** Why wrap documents in tags?

It separates data from instructions, makes templating and referencing easy, and reduces the chance that text inside the document is followed as an instruction.

**Q:** How do you know a prompt change is an improvement?

Run it against a fixed eval set with clear success criteria and compare with the previous version, rather than judging from one or two examples.

## Further reading

- [Prompt engineering overview (Claude Platform Docs)](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/overview) techniques and best practices from Anthropic
- [Prompt Engineering Guide](https://www.promptingguide.ai/) free guide covering techniques, from few-shot to ReAct
