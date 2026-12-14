// The AI providers a learner can pick in the "Your AI key" panel.
// Plain data with only erasable type annotations, so Node 22 can import this file directly
// (scripts/probe-cors.mjs does) as well as the app.
//
// `browser` says whether the provider's API answers calls made straight from a web page (CORS).
// Korkai has no server of its own for AI calls: the learner's key goes from their browser to the
// provider and nowhere else, so a provider that refuses browser calls cannot work in Korkai.
// Run `node scripts/probe-cors.mjs` to check these verdicts against the live APIs.

export type ProviderId = 'anthropic' | 'gemini' | 'nvidia' | 'opencode' | 'openrouter' | 'groq' | 'openai' | 'custom';
export type ApiKind = 'anthropic' | 'openai';
export type BrowserSupport = 'ok' | 'blocked' | 'unknown';

export interface ModelChoice {
  id: string;
  label: string;
}

export interface ProviderInfo {
  id: ProviderId;
  label: string;
  /** Which wire format: Anthropic Messages, or OpenAI chat completions. */
  kind: ApiKind;
  /** Without a trailing slash. Empty for "custom", where the learner types it. */
  baseUrl: string;
  /** Placeholder for the key field. */
  keyHint: string;
  /** Where to create a key. */
  keyUrl: string;
  keyWhere: string;
  /** Start of this provider's keys, when it is distinctive enough to spot a key pasted under the wrong provider. */
  keyPrefix?: string;
  /** Examples only: providers rename models often, so the panel always allows a custom model id. */
  models: ModelChoice[];
  defaultModel: string;
  browser: BrowserSupport;
  note: string;
  /** Extra request header names this provider asks for (values are set in lib/ai.ts). */
  extraHeaders?: string[];
}

export const PROVIDERS: ProviderInfo[] = [
  {
    id: 'anthropic',
    label: 'Anthropic (Claude)',
    kind: 'anthropic',
    baseUrl: 'https://api.anthropic.com/v1',
    keyHint: 'sk-ant-…',
    keyUrl: 'https://console.anthropic.com/settings/keys',
    keyWhere: 'console.anthropic.com (API keys)',
    keyPrefix: 'sk-ant-',
    models: [
      { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5 (recommended)' },
      { id: 'claude-opus-5-5', label: 'Claude Opus 5.5 (most capable, costs more)' },
      { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5 (fastest, cheapest)' },
    ],
    defaultModel: 'claude-sonnet-5-5',
    browser: 'ok',
    note: 'Answers browser calls when the request opts in with the anthropic-dangerous-direct-browser-access header, which Korkai sends.',
  },
  {
    id: 'gemini',
    label: 'Google Gemini',
    kind: 'openai',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    keyHint: 'AIza…',
    keyUrl: 'https://aistudio.google.com/apikey',
    keyWhere: 'Google AI Studio (aistudio.google.com)',
    keyPrefix: 'AIza',
    models: [
      { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash (recommended)' },
      { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro (most capable)' },
      { id: 'gemini-2.5-flash-lite', label: 'Gemini 2.5 Flash-Lite (fastest)' },
    ],
    defaultModel: 'gemini-2.5-flash',
    browser: 'ok',
    note: "Uses Gemini's OpenAI-compatible endpoint. AI Studio has a free tier.",
  },
  {
    id: 'nvidia',
    label: 'NVIDIA NIM',
    kind: 'openai',
    baseUrl: 'https://integrate.api.nvidia.com/v1',
    keyHint: 'nvapi-…',
    keyUrl: 'https://build.nvidia.com/',
    keyWhere: 'build.nvidia.com (Get API Key on any model page)',
    keyPrefix: 'nvapi-',
    models: [
      { id: 'meta/llama-3.3-70b-instruct', label: 'Llama 3.3 70B Instruct' },
      { id: 'deepseek-ai/deepseek-r1', label: 'DeepSeek R1' },
      { id: 'qwen/qwen2.5-coder-32b-instruct', label: 'Qwen 2.5 Coder 32B' },
      { id: 'nvidia/llama-3.1-nemotron-70b-instruct', label: 'Llama 3.1 Nemotron 70B' },
    ],
    defaultModel: 'meta/llama-3.3-70b-instruct',
    browser: 'blocked',
    note: 'Checked Dec 11, 2026: NVIDIA’s API sends no CORS headers, so browsers refuse its replies to a web page. OpenRouter serves the same open models (Llama, DeepSeek, Qwen) and works here.',
  },
  {
    id: 'opencode',
    label: 'OpenCode Zen',
    kind: 'openai',
    baseUrl: 'https://opencode.ai/zen/v1',
    keyHint: 'Your OpenCode key',
    keyUrl: 'https://opencode.ai/auth',
    keyWhere: 'opencode.ai (sign in, then API keys under Zen)',
    models: [
      { id: 'qwen3-coder', label: 'Qwen3 Coder' },
      { id: 'kimi-k2', label: 'Kimi K2' },
      { id: 'glm-4.6', label: 'GLM 4.6' },
      { id: 'grok-code', label: 'Grok Code Fast' },
    ],
    defaultModel: 'qwen3-coder',
    browser: 'blocked',
    note: 'Checked Dec 11, 2026: OpenCode Zen does not answer the check browsers make before a call (no CORS), so it only works from apps on your computer. OpenRouter serves Qwen3 Coder, Kimi K2 and GLM and works here.',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    kind: 'openai',
    baseUrl: 'https://openrouter.ai/api/v1',
    keyHint: 'sk-or-…',
    keyUrl: 'https://openrouter.ai/settings/keys',
    keyWhere: 'openrouter.ai (Settings, API keys)',
    keyPrefix: 'sk-or-',
    models: [
      { id: 'openai/gpt-4o-mini', label: 'OpenAI GPT-4o mini' },
      { id: 'anthropic/claude-sonnet-4.5', label: 'Claude Sonnet 4.5' },
      { id: 'google/gemini-2.5-flash', label: 'Gemini 2.5 Flash' },
      { id: 'meta-llama/llama-3.3-70b-instruct', label: 'Llama 3.3 70B Instruct' },
    ],
    defaultModel: 'openai/gpt-4o-mini',
    browser: 'ok',
    note: 'One key for many model makers.',
    extraHeaders: ['http-referer', 'x-title'],
  },
  {
    id: 'groq',
    label: 'Groq',
    kind: 'openai',
    baseUrl: 'https://api.groq.com/openai/v1',
    keyHint: 'gsk_…',
    keyUrl: 'https://console.groq.com/keys',
    keyWhere: 'console.groq.com (API Keys)',
    keyPrefix: 'gsk_',
    models: [
      { id: 'llama-3.3-70b-versatile', label: 'Llama 3.3 70B Versatile' },
      { id: 'openai/gpt-oss-120b', label: 'GPT-OSS 120B' },
      { id: 'llama-3.1-8b-instant', label: 'Llama 3.1 8B Instant (fastest)' },
    ],
    defaultModel: 'llama-3.3-70b-versatile',
    browser: 'ok',
    note: 'Very fast replies. Has a free tier.',
  },
  {
    id: 'openai',
    label: 'OpenAI',
    kind: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    keyHint: 'sk-…',
    keyUrl: 'https://platform.openai.com/api-keys',
    keyWhere: 'platform.openai.com (API keys)',
    models: [
      { id: 'gpt-4o-mini', label: 'GPT-4o mini (cheap)' },
      { id: 'gpt-4.1', label: 'GPT-4.1' },
      { id: 'gpt-4.1-mini', label: 'GPT-4.1 mini' },
      { id: 'gpt-4o', label: 'GPT-4o' },
    ],
    defaultModel: 'gpt-4o-mini',
    browser: 'ok',
    note: '',
  },
  {
    id: 'custom',
    label: 'Custom',
    kind: 'openai',
    baseUrl: '',
    keyHint: 'Your key',
    keyUrl: '',
    keyWhere: "your provider's dashboard",
    models: [],
    defaultModel: '',
    browser: 'unknown',
    note: 'Any OpenAI-compatible API. It must accept calls straight from a web page (CORS).',
  },
];

export const PROVIDER_IDS = PROVIDERS.map(p => p.id);

export function providerInfo(id: string): ProviderInfo | undefined {
  return PROVIDERS.find(p => p.id === id);
}

/** The URL a chat request goes to, or '' when the base URL is missing. */
export function chatUrl(p: ProviderInfo, baseUrl = p.baseUrl): string {
  const base = baseUrl.trim().replace(/\/+$/, '');
  if (!base) return '';
  return p.kind === 'anthropic' ? `${base}/messages` : `${base}/chat/completions`;
}

/** Request headers a browser asks the provider to allow (sent in a CORS preflight). */
export function requestHeaderNames(p: ProviderInfo): string[] {
  const base = p.kind === 'anthropic'
    ? ['x-api-key', 'anthropic-version', 'anthropic-dangerous-direct-browser-access', 'content-type']
    : ['authorization', 'content-type'];
  return [...base, ...(p.extraHeaders ?? [])];
}
