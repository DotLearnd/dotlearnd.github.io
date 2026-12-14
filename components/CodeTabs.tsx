'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ICopy, ICheck, IPlay } from './icons';

/** sessionStorage key the playground reads once (components/py/Workbench.tsx HANDOFF_KEY). */
const HANDOFF_KEY = 'korkai:py-handoff';

const LABEL: Record<string, string> = { python: 'Python', cpp: 'C++', java: 'Java', javascript: 'JavaScript' };
const KEY = 'korkai:lang';
const EVENT = 'korkai-lang';

/** The language a learner picked once applies to every code box on every page. */
export function usePreferredLang(available: string[]) {
  const [lang, setLang] = useState(available[0]);
  useEffect(() => {
    const read = () => {
      const saved = localStorage.getItem(KEY);
      if (saved && available.includes(saved)) setLang(saved);
    };
    read();
    window.addEventListener(EVENT, read);
    return () => window.removeEventListener(EVENT, read);
  }, [available.join()]);
  const choose = (l: string) => {
    try { localStorage.setItem(KEY, l); } catch {}
    setLang(l);
    window.dispatchEvent(new Event(EVENT));
  };
  return [lang, choose] as const;
}

export function CodeTabs({ blocks }: { blocks: { lang: string; html: string; raw: string }[] }) {
  const langs = blocks.map(b => b.lang);
  const [lang, choose] = usePreferredLang(langs);
  const [copied, setCopied] = useState(false);
  const router = useRouter();
  const cur = blocks.find(b => b.lang === lang) || blocks[0];
  const tryIt = () => {
    try {
      sessionStorage.setItem(HANDOFF_KEY, cur.raw);
    } catch {}
    router.push('/code/playground/');
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(cur.raw);
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {}
  };
  return (
    <div className="code-tabs">
      <div className="tabbar" role="tablist">
        {blocks.map(b => (
          <button key={b.lang} role="tab" aria-selected={b.lang === cur.lang} onClick={() => choose(b.lang)}>{LABEL[b.lang] || b.lang}</button>
        ))}
        {cur.lang === 'python' && (
          <button className="try-py" onClick={tryIt} title="Open this code in the Python playground" aria-label="Try it in Python">
            <IPlay width={12} /> Try it<span className="hide-sm"> in Python</span>
          </button>
        )}
        <button className="copy" onClick={copy} aria-label="Copy code" title="Copy code">
          {copied ? <ICheck width={15} /> : <ICopy width={15} />}
        </button>
      </div>
      <pre className="code" key={cur.lang}><code className={`hljs lang-${cur.lang}`} dangerouslySetInnerHTML={{ __html: cur.html }} /></pre>
    </div>
  );
}
