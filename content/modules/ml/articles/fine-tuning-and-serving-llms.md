---
title: Fine-tuning and serving LLMs
summary: When to prompt, retrieve or fine-tune; how full fine-tuning, LoRA and QLoRA differ; GPU memory maths; preparing data; evaluating a tuned model; and how serving works - the KV cache, batching, quantisation, vLLM, latency metrics and cost - with the questions ML and AI engineering interviews ask.
level: advanced
minutes: 18
---
Many AI and ML engineering interviews now include a round on adapting and running large language models. The questions are practical: should we fine-tune or just improve the prompt? How much GPU memory does this need? Why is our endpoint slow when ten users arrive at once? This lesson gives you a clear mental model for both halves, training and serving, with numbers you can work out on a whiteboard.

## Prompt, retrieve or fine-tune?

Start with the cheapest option that could work, and move up only with evidence.

1. **Prompting:** clearer instructions, examples (few-shot), and structured output. Fast to try and easy to change.
2. **Retrieval-augmented generation (RAG):** fetch relevant documents and put them in the prompt. Best when the model needs facts that change often or are private, such as your product docs.
3. **Fine-tuning:** update model weights on your examples. Best for teaching a consistent style, format or behaviour, a narrow task where a smaller model should match a bigger one, or cutting prompt length and cost at high volume.

A useful rule of thumb: RAG adds knowledge, fine-tuning shapes behaviour. Fine-tuning is a poor way to keep facts current, because you would retrain every time they change. Many production systems combine both: a fine-tuned small model that follows the format well, with retrieval for facts.

## Full fine-tuning versus parameter-efficient methods

**Full fine-tuning** updates every weight. It can give the best quality but is expensive. A rough memory estimate for training with the Adam optimiser in mixed precision is around 16 bytes per parameter (weights, gradients and two optimiser states), before activations. For a 7-billion-parameter model that is over 100 GB, which means several large GPUs.

**Parameter-efficient fine-tuning (PEFT)** freezes the original weights and trains a small number of new ones.

- **LoRA (low-rank adaptation):** for chosen weight matrices W, learn two small matrices A and B so the update is B × A, with a small rank r (often 8 to 64). Only A and B are trained, often well under 1% of the parameters. The adapter files are small, and you can keep several adapters for one base model.
- **QLoRA:** load the frozen base model in 4-bit precision and train LoRA adapters on top. This lets a 7B model be fine-tuned on a single consumer or workstation GPU, with quality close to 16-bit LoRA in many reported cases.

```python
from transformers import AutoModelForCausalLM
from peft import LoraConfig, get_peft_model

model = AutoModelForCausalLM.from_pretrained("Qwen/Qwen2.5-0.5B-Instruct")

config = LoraConfig(
    r=16,
    lora_alpha=32,
    lora_dropout=0.05,
    target_modules=["q_proj", "v_proj"],
    task_type="CAUSAL_LM",
)
model = get_peft_model(model, config)
model.print_trainable_parameters()  # a tiny fraction of the total
```

Key hyperparameters to discuss: rank r (capacity of the update), alpha (scaling of the update), which layers get adapters (attention projections only, or the MLP layers too), learning rate and number of epochs. Too many epochs on a small dataset leads to overfitting: the model parrots training examples and gets worse at general tasks.

## Preparing the data

Data quality matters more than any hyperparameter.

- **Format:** for chat models, use the model's own chat template, with system, user and assistant turns. Train on the assistant turns only, so the model learns to answer rather than to imitate users.
- **Quantity:** a few hundred to a few thousand high-quality examples is often enough to change style or format; harder tasks need more.
- **Quality:** remove duplicates, wrong answers and inconsistent formats. One clean example beats ten noisy ones.
- **Coverage:** include edge cases and examples of refusing or saying "I don't know" where that is the right behaviour.
- **Split:** keep a held-out test set the model never sees, drawn from the same distribution as real traffic.
- **Privacy and licences:** check you are allowed to use the data, and remove personal data you do not need.

## Evaluating a fine-tuned model

Loss going down only shows the model fits the training data. You need task evaluation:

- **Task metrics** on the held-out set: exact match, F1, JSON validity rate, or pass rate on test cases.
- **LLM-as-judge or human review** for open-ended outputs, with a clear rubric. Check the judge against human ratings on a sample.
- **Regression checks** on general abilities, to catch "catastrophic forgetting".
- **Comparison with baselines:** the base model with a good prompt, and a larger model. Fine-tuning that does not beat a well-prompted base model is not worth maintaining.

## How inference works

Generation happens in two phases.

- **Prefill:** the model processes the whole prompt in parallel and builds the key-value (KV) cache, the attention keys and values for every token so far. This phase is compute-heavy.
- **Decode:** the model generates one token at a time, each step reading the weights and the KV cache. This phase is limited mostly by memory bandwidth.

That is why the two main latency metrics are **time to first token (TTFT)**, driven by prefill and queueing, and **time per output token (TPOT)** or tokens per second, driven by decode.

## GPU memory for serving

Memory goes to two things: the weights and the KV cache.

```text
weights: parameters x bytes per parameter
  7B x 2 bytes (16-bit)  ≈ 14 GB
  7B x 0.5 bytes (4-bit) ≈ 3.5 GB

KV cache per token = 2 (K and V) x layers x KV heads x head size x bytes
  a 7B model with 32 layers and 32 KV heads of size 128, in 16-bit:
  2 x 32 x 32 x 128 x 2 bytes ≈ 0.5 MB per token
  one 4,000-token conversation ≈ 2 GB of KV cache
```

So the KV cache, not the weights, often limits how many users one GPU can serve at once. Newer models use grouped-query attention (fewer KV heads than query heads), which shrinks the cache several times.

## Techniques that make serving efficient

- **Continuous batching:** instead of waiting for a whole batch to finish, the server adds new requests and removes finished ones at every decode step. This raises throughput a lot under real, uneven traffic.
- **Paged KV cache:** vLLM's PagedAttention stores the cache in fixed-size blocks, like virtual memory pages, so memory is not wasted on fragmentation and more requests fit.
- **Prefix caching:** reuse the KV cache for a shared prompt prefix, such as a long system prompt.
- **Quantisation:** store weights in 8-bit or 4-bit (methods such as GPTQ or AWQ) to fit bigger models and speed up decode, usually with a small quality cost you should measure.
- **Speculative decoding:** a small draft model proposes several tokens and the large model checks them in one pass, speeding up decode when the draft is often right.
- **Streaming:** send tokens to the user as they are generated; it does not reduce total time but makes the app feel much faster.

## Running a model with vLLM

vLLM is a widely used open-source serving engine. It can run as a Python library or as a server with an OpenAI-compatible API.

```bash
pip install vllm
vllm serve Qwen/Qwen2.5-0.5B-Instruct --max-model-len 4096
# then call http://localhost:8000/v1/chat/completions with any OpenAI-compatible client
```

You can also load a LoRA adapter on top of a base model, so several fine-tuned variants share one copy of the base weights on the GPU.

## Cost and capacity planning

Work out the cost per request rather than per hour:

```text
GPU cost: 2 dollars an hour (example)
throughput under load: 1,500 output tokens per second
tokens per hour: 1,500 x 3,600 = 5.4 million
cost per million output tokens ≈ 2 / 5.4 ≈ 0.37 dollars
```

Compare that with a hosted API's price per million tokens, and include engineering time, idle hours and peak capacity. Self-hosting pays off at steady high volume, or when data must stay on your own infrastructure.

## Interview questions

1. **When would you fine-tune instead of using RAG?** To change style, format or behaviour, or to make a small model good at one narrow task; use RAG for changing or private facts.
2. **Explain LoRA in one minute.** Freeze the base weights; for chosen matrices learn a low-rank update B × A with small rank r; train only those small matrices.
3. **What does QLoRA add?** The frozen base model is held in 4-bit precision, cutting memory so large models can be tuned on one GPU.
4. **How much memory does a 13B model need in 16-bit just for weights?** About 13 × 2 = 26 GB, plus KV cache and overhead.
5. **Why is time to first token different from tokens per second?** TTFT depends on queueing and prefill of the prompt; decode speed depends mostly on memory bandwidth per generated token.
6. **What is continuous batching and why does it help?** Requests join and leave the batch at each decode step, keeping the GPU busy under uneven traffic.
7. **How would you check a fine-tuned model is actually better?** A held-out test set with task metrics, rubric-based judging checked against humans, regression checks, and comparison with a well-prompted base model.

## Further reading

- [Hugging Face PEFT documentation](https://huggingface.co/docs/peft/index) - LoRA, QLoRA and other adapter methods with code.
- [vLLM documentation](https://docs.vllm.ai/en/latest/) - serving, batching, quantisation and LoRA adapters.
