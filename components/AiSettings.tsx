'use client';
import { useEffect, useState } from 'react';
import {
  PROVIDERS, baseUrlFor, configProblem, emptyConfig, forgetAiConfig, loadAiConfig, providerInfo, saveAiConfig, switchProvider,
  type AiConfig,
} from '@/lib/ai';
import { IShield } from './icons';

/** Reads the saved AI settings once the page is in the browser. */
export function useAiConfig() {
  const [config, setConfig] = useState<AiConfig>(emptyConfig);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => { setConfig(loadAiConfig()); setLoaded(true); }, []);
  const update = (c: AiConfig) => { setConfig(c); saveAiConfig(c); };
  const forget = () => { forgetAiConfig(); setConfig(emptyConfig()); };
  return { config, loaded, ready: loaded && !configProblem(config), update, forget };
}

/** Provider picker, key and model form, with the privacy note and a "Forget my key" button. */
export function AiSettings({ ai, compact = false }: { ai: ReturnType<typeof useAiConfig>; compact?: boolean }) {
  const { config, update, forget } = ai;
  const [show, setShow] = useState(false);
  const [open, setOpen] = useState(!compact);
  const p = providerInfo(config.provider) ?? PROVIDERS[0];
  const listed = p.models.some(m => m.id === config.model);
  const [customModel, setCustomModel] = useState(false);
  // A saved model that is not in the list (or a provider with no list) shows the free-text field.
  useEffect(() => {
    if (p.models.length === 0 || (config.model && !listed)) setCustomModel(true);
  }, [config.provider, config.model, listed, p.models.length]);
  const problem = configProblem(config);
  const set = (patch: Partial<AiConfig>) => update({ ...config, ...patch });
  const pick = (id: AiConfig['provider']) => {
    const next = switchProvider(config, id);
    const np = providerInfo(id)!;
    setCustomModel(np.models.length === 0 || (!!next.model && !np.models.some(m => m.id === next.model)));
    setShow(false);
    update(next);
  };

  if (compact && !open) {
    return (
      <div className="ai-summary row between wrap">
        <span className="muted small">
          <IShield width={14} height={14} aria-hidden="true" /> Using {p.id === 'custom' ? (hostOf(baseUrlFor(config)) || 'a custom provider') : p.label} · <code>{config.model || 'no model'}</code>
          {p.browser === 'blocked' ? <span className="danger-text"> · blocks calls from web pages</span> : null}
          {problem ? <span className="danger-text"> · {problem}</span> : null}
        </span>
        <button className="btn ghost sm" type="button" onClick={() => setOpen(true)}>Change AI settings</button>
      </div>
    );
  }

  return (
    <div className="card ai-settings stack">
      <div className="row between wrap">
        <h3 style={{ margin: 0 }}>Your AI key</h3>
        {compact ? <button className="btn ghost sm" type="button" onClick={() => setOpen(false)}>Done</button> : null}
      </div>
      <p className="callout plain small" style={{ margin: 0 }}>
        <IShield width={14} height={14} aria-hidden="true" /> Your key is saved only in this browser (local storage) and is sent only to the provider you choose below, straight from your device.
        It never goes to Korkai or our database. Anyone who uses this browser profile could read it, so use <b>Forget my key</b> on a shared computer.
        Calls are billed by your provider to your account.
      </p>

      <div className="stack" style={{ gap: 6 }}>
        <span className="small muted" id="ai-provider-label">Provider</span>
        <div className="seg" role="group" aria-labelledby="ai-provider-label">
          {PROVIDERS.map(x => (
            <button key={x.id} type="button" aria-pressed={config.provider === x.id}
              title={x.browser === 'blocked' ? `${x.label}: refuses calls from a web page` : x.label}
              onClick={() => pick(x.id)}>
              {x.label}
            </button>
          ))}
        </div>
        {p.id !== 'custom' ? (
          <span className="muted small row wrap" style={{ gap: 8 }}>
            <code style={{ wordBreak: 'break-all' }}>{p.baseUrl}</code>
            {p.browser === 'ok' ? <span className="badge green">Works from the browser</span> : null}
            {p.browser === 'unknown' ? <span className="badge">Browser support not checked yet</span> : null}
            {p.browser === 'blocked' ? <span className="badge red">Blocked in browsers</span> : null}
          </span>
        ) : null}
      </div>

      {p.browser === 'blocked' ? (
        <p className="callout small" role="alert" style={{ margin: 0 }}>
          <b>{p.label} will not work in Korkai yet.</b> Its servers refuse calls made from a web page (they send no CORS permission), and Korkai never
          passes your key through a server of its own. You can still save a key here, and it will work once {p.label} allows browser calls.
          Until then, pick another provider.
        </p>
      ) : null}

      {p.note ? <p className="muted small" style={{ margin: 0 }}>{p.note}</p> : null}

      <div className="form-grid">
        {p.id === 'custom' ? (
          <label className="field">
            <span>Base URL</span>
            <input type="url" inputMode="url" placeholder="https://api.example.com/v1" value={config.baseUrl}
              onChange={e => set({ baseUrl: e.target.value })} spellCheck={false} autoCapitalize="off" />
            <span className="hint">Korkai calls <code>/chat/completions</code> under it.</span>
          </label>
        ) : null}

        {p.models.length ? (
          <label className="field">
            <span>Model</span>
            <select value={customModel ? 'custom' : config.model} onChange={e => {
              if (e.target.value === 'custom') { setCustomModel(true); return; }
              setCustomModel(false);
              set({ model: e.target.value });
            }}>
              {p.models.map(m => <option key={m.id} value={m.id}>{m.label}{m.id === p.defaultModel ? ' · default' : ''}</option>)}
              <option value="custom">Other model (type its id)</option>
            </select>
            <span className="hint">Examples only; providers rename models often.</span>
          </label>
        ) : null}
        {customModel ? (
          <label className="field">
            <span>Model id</span>
            <input type="text" placeholder={p.defaultModel ? `e.g. ${p.defaultModel}` : "Model id from your provider's docs"} value={config.model}
              onChange={e => set({ model: e.target.value })} spellCheck={false} autoCapitalize="off" />
          </label>
        ) : null}
      </div>

      <label className="field">
        <span>API key</span>
        <div className="row" style={{ gap: 8 }}>
          <input style={{ flex: 1 }} type={show ? 'text' : 'password'} autoComplete="off" spellCheck={false} autoCapitalize="off"
            placeholder={p.keyHint || 'Your key'}
            value={config.apiKey} onChange={e => set({ apiKey: e.target.value })} />
          <button className="btn ghost sm" type="button" onClick={() => setShow(s => !s)}>{show ? 'Hide' : 'Show'}</button>
        </div>
        <span className="hint">
          {p.keyUrl
            ? <>Create a key at <a href={p.keyUrl} target="_blank" rel="noopener noreferrer">{p.keyWhere}</a>.</>
            : <>Create a key in {p.keyWhere}.</>}
        </span>
      </label>

      <div className="row between wrap">
        <span className={problem ? 'muted small' : 'small'} style={problem ? undefined : { color: 'var(--green)' }}>
          {problem ?? (p.browser === 'blocked' ? `Saved in this browser, but ${p.label} blocks calls from web pages.` : 'Saved in this browser. Ready.')}
        </span>
        <button className="btn ghost sm danger-text" type="button" disabled={!config.apiKey && !Object.keys(config.saved).length}
          onClick={() => { forget(); setShow(false); setCustomModel(false); }}>Forget my key</button>
      </div>
    </div>
  );
}

function hostOf(url: string) {
  try { return new URL(url).host; } catch { return ''; }
}
