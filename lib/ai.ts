'use client';
// Bring-your-own-key AI for the mock interview and resume review.
// The key is kept only in this browser's localStorage and is sent only to the provider the
// learner picked (see lib/ai-providers.ts). It never goes to Supabase or to Korkai.
// Every provider is called straight from the browser with streaming; there is no Korkai proxy.

import { PROVIDERS, PROVIDER_IDS, chatUrl, providerInfo, type ProviderId, type ProviderInfo } from './ai-providers';

export { PROVIDERS, providerInfo, type ProviderId, type ProviderInfo } from './ai-providers';

/** What one provider was last set to, so switching back and forth keeps each key and model. */
export interface ProviderSlot {
  apiKey: string;
  model: string;
  baseUrl?: string;
}

export interface AiConfig {
  /** Storage format version. Configs saved before named providers had none. */
  v: 2;
  provider: ProviderId;
  apiKey: string;
  model: string;
  /** Only used by the "custom" provider; named providers use their own fixed base URL. */
  baseUrl: string;
  /** Keys and models of the providers not selected right now. */
  saved: Partial<Record<ProviderId, ProviderSlot>>;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

const STORE = 'korkai:ai';

export const ANTHROPIC_MODELS = providerInfo('anthropic')!.models;
export const DEFAULT_ANTHROPIC_MODEL = providerInfo('anthropic')!.defaultModel;

export const emptyConfig = (): AiConfig => ({ v: 2, provider: 'anthropic', apiKey: '', model: DEFAULT_ANTHROPIC_MODEL, baseUrl: '', saved: {} });

const str = (x: unknown) => (typeof x === 'string' ? x : '');
const trimUrl = (u: string) => u.trim().replace(/\/+$/, '').toLowerCase();

/** The named provider whose base URL matches, or 'custom'. */
export function providerForBaseUrl(baseUrl: string): ProviderId {
  const u = trimUrl(baseUrl);
  if (!u) return 'custom';
  return PROVIDERS.find(p => p.baseUrl && p.kind === 'openai' && trimUrl(p.baseUrl) === u)?.id ?? 'custom';
}

function cleanSlot(x: unknown): ProviderSlot | null {
  if (!x || typeof x !== 'object') return null;
  const o = x as Record<string, unknown>;
  const slot: ProviderSlot = { apiKey: str(o.apiKey), model: str(o.model) };
  if (typeof o.baseUrl === 'string') slot.baseUrl = o.baseUrl;
  return slot;
}

/**
 * Turns whatever was saved (this version, an older one, or junk) into a valid config.
 * Older configs had provider 'anthropic' or 'openai' plus a base URL; 'openai' then meant
 * "any OpenAI-compatible API", so it is matched to a named provider by its base URL.
 */
export function normalizeConfig(raw: unknown): AiConfig {
  if (!raw || typeof raw !== 'object') return emptyConfig();
  const o = raw as Record<string, unknown>;
  const apiKey = str(o.apiKey);
  const model = str(o.model);
  const baseUrl = str(o.baseUrl);

  if (o.v !== 2) {
    if (o.provider === 'anthropic' || o.provider === undefined) {
      return { ...emptyConfig(), apiKey, model: model || DEFAULT_ANTHROPIC_MODEL };
    }
    if (o.provider === 'openai') {
      const id = providerForBaseUrl(baseUrl);
      return { v: 2, provider: id, apiKey, model, baseUrl: id === 'custom' ? baseUrl.trim() : '', saved: {} };
    }
    return emptyConfig();
  }

  const p = providerInfo(str(o.provider));
  // An unknown provider id: start over rather than send the key somewhere the learner did not pick.
  if (!p) return emptyConfig();
  const saved: AiConfig['saved'] = {};
  if (o.saved && typeof o.saved === 'object') {
    for (const [k, val] of Object.entries(o.saved as Record<string, unknown>)) {
      const slot = cleanSlot(val);
      if (slot && (PROVIDER_IDS as string[]).includes(k) && k !== p.id) saved[k as ProviderId] = slot;
    }
  }
  return { v: 2, provider: p.id, apiKey, model, baseUrl: p.id === 'custom' ? baseUrl : '', saved };
}

/** Selects another provider, keeping the current key and model aside for when the learner comes back. */
export function switchProvider(c: AiConfig, id: ProviderId): AiConfig {
  if (id === c.provider) return c;
  const p = providerInfo(id);
  if (!p) return c;
  const saved = { ...c.saved };
  const here: ProviderSlot = { apiKey: c.apiKey, model: c.model };
  if (c.provider === 'custom') here.baseUrl = c.baseUrl;
  if (here.apiKey || here.model || here.baseUrl) saved[c.provider] = here;
  const back = saved[id];
  delete saved[id];
  return {
    v: 2,
    provider: id,
    apiKey: back?.apiKey ?? '',
    model: back?.model || p.defaultModel,
    baseUrl: id === 'custom' ? (back?.baseUrl ?? '') : '',
    saved,
  };
}

/** The base URL requests go to for this config. */
export function baseUrlFor(c: AiConfig): string {
  const p = providerInfo(c.provider);
  if (!p) return '';
  return (p.id === 'custom' ? c.baseUrl : p.baseUrl).trim().replace(/\/+$/, '');
}

export function loadAiConfig(): AiConfig {
  try {
    const raw = localStorage.getItem(STORE);
    if (!raw) return emptyConfig();
    return normalizeConfig(JSON.parse(raw));
  } catch {
    return emptyConfig();
  }
}

export function saveAiConfig(c: AiConfig) {
  try { localStorage.setItem(STORE, JSON.stringify(c)); } catch { /* storage blocked: the key lives only for this visit */ }
}

/** Removes every saved key and model, for all providers. */
export function forgetAiConfig() {
  try { localStorage.removeItem(STORE); } catch {}
}

/** A provider whose keys this one looks like, when it is not the provider selected. */
export function keyLooksLike(c: AiConfig): ProviderInfo | null {
  const key = c.apiKey.trim();
  if (!key || c.provider === 'custom') return null;
  const match = PROVIDERS.filter(p => p.keyPrefix && key.startsWith(p.keyPrefix))
    .sort((a, b) => b.keyPrefix!.length - a.keyPrefix!.length)[0];
  return match && match.id !== c.provider ? match : null;
}

export function configProblem(c: AiConfig): string | null {
  const p = providerInfo(c.provider);
  if (!p) return 'Choose a provider.';
  if (!c.apiKey.trim()) return 'Paste your API key first.';
  if (/\s/.test(c.apiKey.trim())) return 'The key has a space or line break in it. Paste just the key.';
  const other = keyLooksLike(c);
  if (other) return `This looks like a ${other.label} key. Choose ${other.label} above so the key goes to the right place.`;
  if (!c.model.trim()) return 'Choose or type a model name.';
  if (p.id === 'custom') {
    if (!/^https:\/\/[^\s/]+\.[^\s]+$/i.test(c.baseUrl.trim())) return 'The base URL must be a full https:// address, like https://api.example.com/v1';
  }
  return null;
}

export class AiError extends Error {
  constructor(message: string, public status?: number) { super(message); }
}

// Models this app knows accept effort settings and server-side refusal fallbacks.
const KNOWN_CLAUDE = new Set(['claude-sonnet-5-5', 'claude-opus-5-5', 'claude-haiku-5-5']);
const FALLBACK_OK = new Set(['claude-sonnet-5-5', 'claude-opus-5-5']);

export interface StreamOptions {
  config: AiConfig;
  system: string;
  messages: ChatMessage[];
  /** Called with each new piece of text as it arrives. */
  onText: (chunk: string) => void;
  signal?: AbortSignal;
  /** 'low' for quick chat turns, 'high' for careful feedback. Only sent to models known to accept it. */
  effort?: 'low' | 'medium' | 'high';
}

/** Streams a reply and resolves with the full text. */
export async function streamChat(o: StreamOptions): Promise<string> {
  const bad = configProblem(o.config);
  if (bad) throw new AiError(bad);
  const p = providerInfo(o.config.provider)!;
  return p.kind === 'anthropic' ? streamAnthropic(o, p) : streamOpenAI(o, p);
}

/** Reads a server-sent-events body and calls onEvent with each event's data. */
async function readSse(res: Response, onEvent: (data: string) => void) {
  if (!res.body) throw new AiError('The provider sent no data.');
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true }).replace(/\r\n/g, '\n');
    let i: number;
    while ((i = buf.indexOf('\n\n')) >= 0) {
      const block = buf.slice(0, i);
      buf = buf.slice(i + 2);
      const data = block.split('\n').filter(l => l.startsWith('data:')).map(l => l.slice(5).replace(/^ /, '')).join('\n');
      if (data) onEvent(data);
    }
  }
  if (buf.trim()) {
    const data = buf.split('\n').filter(l => l.startsWith('data:')).map(l => l.slice(5).replace(/^ /, '')).join('\n');
    if (data) onEvent(data);
  }
}

async function httpError(res: Response, provider: string): Promise<AiError> {
  let detail = '';
  try {
    const j = await res.json();
    detail = j?.error?.message || j?.message || (typeof j?.error === 'string' ? j.error : '');
  } catch { /* not JSON */ }
  const s = res.status;
  if (s === 401 || s === 403) return new AiError(`${provider} rejected the key (${s}). Check that you pasted the whole key and that it is active.${detail ? ` ${detail}` : ''}`, s);
  if (s === 404) return new AiError(`${provider} could not find that model or address (404).${detail ? ` ${detail}` : ''}`, s);
  if (s === 429) return new AiError(`${provider} says you are over your rate limit or out of credit (429). Wait a minute or check your billing.${detail ? ` ${detail}` : ''}`, s);
  if (s === 529 || s === 503) return new AiError(`${provider} is overloaded right now. Try again in a moment.`, s);
  return new AiError(`${provider} returned an error (${s}).${detail ? ` ${detail}` : ''}`, s);
}

function networkError(e: unknown, p: ProviderInfo): never {
  if ((e as Error)?.name === 'AbortError') throw e;
  if (p.browser === 'blocked') {
    throw new AiError(`${p.label} refuses calls made from a web page (its servers send no CORS permission), so it cannot work in Korkai yet. Your key was not sent anywhere else. Choose another provider.`);
  }
  throw new AiError(`Could not reach ${p.label}. Check your connection. Some providers do not allow calls straight from a browser; if this keeps happening, try another provider.`);
}

async function streamAnthropic(o: StreamOptions, p: ProviderInfo): Promise<string> {
  const model = o.config.model.trim();
  const known = KNOWN_CLAUDE.has(model);
  const body: Record<string, unknown> = {
    model,
    max_tokens: 64000,
    stream: true,
    system: o.system,
    messages: o.messages.map(m => ({ role: m.role, content: m.content })),
  };
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    'x-api-key': o.config.apiKey.trim(),
    'anthropic-version': '2026-10-21',
    // Lets the API answer a browser directly. Safe here because the key is the learner's own.
    'anthropic-dangerous-direct-browser-access': 'true',
  };
  if (known && o.effort) body.output_config = { effort: o.effort };
  if (FALLBACK_OK.has(model)) {
    // If the model declines a request, the API retries it on a suitable model in the same call.
    headers['anthropic-beta'] = 'server-side-fallback-2026-07-01';
    body.fallbacks = 'default';
  }

  let res: Response;
  try {
    res = await fetch(chatUrl(p), { method: 'POST', headers, body: JSON.stringify(body), signal: o.signal });
  } catch (e) { networkError(e, p); }
  if (!res!.ok) throw await httpError(res!, 'Anthropic');

  let text = '';
  let stop = '';
  let streamErr = '';
  await readSse(res!, data => {
    let ev: any;
    try { ev = JSON.parse(data); } catch { return; }
    if (ev.type === 'content_block_delta' && ev.delta?.type === 'text_delta') {
      text += ev.delta.text;
      o.onText(ev.delta.text);
    } else if (ev.type === 'message_delta' && ev.delta?.stop_reason) {
      stop = ev.delta.stop_reason;
    } else if (ev.type === 'error') {
      streamErr = ev.error?.message || 'The stream stopped with an error.';
    }
    // thinking blocks and fallback markers carry no text for the learner, so they are skipped
  });
  if (streamErr) throw new AiError(`Anthropic: ${streamErr}`);
  if (stop === 'refusal') throw new AiError('The model declined to answer this. Try rephrasing, or choose another model.');
  if (!text.trim() && stop === 'max_tokens') throw new AiError('The reply was cut off before any text. Try again.');
  return text;
}

/** Values for the optional headers a provider asks for (see extraHeaders in lib/ai-providers.ts). */
function extraHeaderValues(p: ProviderInfo): Record<string, string> {
  const h: Record<string, string> = {};
  for (const name of p.extraHeaders ?? []) {
    // OpenRouter's optional app attribution, shown on its rankings page.
    if (name === 'http-referer') h['HTTP-Referer'] = typeof location !== 'undefined' ? location.origin : 'https://dotlearnd.github.io';
    if (name === 'x-title') h['X-Title'] = 'Korkai';
  }
  return h;
}

async function streamOpenAI(o: StreamOptions, p: ProviderInfo): Promise<string> {
  const url = chatUrl(p, baseUrlFor(o.config));
  const who = p.id === 'custom' ? 'Your provider' : p.label;
  const body = {
    model: o.config.model.trim(),
    stream: true,
    messages: [{ role: 'system', content: o.system }, ...o.messages.map(m => ({ role: m.role, content: m.content }))],
  };
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${o.config.apiKey.trim()}`, ...extraHeaderValues(p) },
      body: JSON.stringify(body),
      signal: o.signal,
    });
  } catch (e) { networkError(e, p); }
  if (!res!.ok) throw await httpError(res!, who);

  let text = '';
  let finish = '';
  await readSse(res!, data => {
    if (data.trim() === '[DONE]') return;
    let ev: any;
    try { ev = JSON.parse(data); } catch { return; }
    if (ev.error) throw new AiError(`${who}: ${ev.error.message || 'stream error'}`);
    const c = ev.choices?.[0];
    const piece = c?.delta?.content;
    if (typeof piece === 'string' && piece) {
      text += piece;
      o.onText(piece);
    }
    if (c?.finish_reason) finish = c.finish_reason;
  });
  if (!text.trim() && finish === 'content_filter') throw new AiError(`${who} filtered this reply. Try rephrasing.`);
  return text;
}
