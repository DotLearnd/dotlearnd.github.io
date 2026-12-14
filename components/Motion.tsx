'use client';
import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';

const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Fades cards and sections up as they scroll into view. Without JS everything simply shows. */
const REVEAL = '.page .card, .page .section, .page .step, .page .badge-card, .page .day, .page .article-card, .page .quiz, .page .viz';

export function Reveal() {
  const path = usePathname();
  useEffect(() => {
    if (reduced() || !('IntersectionObserver' in window)) return;
    const seen = new WeakSet<Element>();
    const io = new IntersectionObserver(
      entries => {
        let n = 0;
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          const el = e.target as HTMLElement;
          el.style.setProperty('--rv-delay', `${Math.min(n++, 6) * 55}ms`);
          el.classList.add('rv-in');
          io.unobserve(el);
        }
      },
      { rootMargin: '0px 0px -6% 0px' },
    );
    const scan = () => {
      document.querySelectorAll(REVEAL).forEach(el => {
        if (seen.has(el)) return;
        seen.add(el);
        // Nested matches (a card inside a section) would animate twice, so only the outer one moves.
        if (el.parentElement?.closest(REVEAL)) return;
        el.classList.add('rv');
        io.observe(el);
      });
    };
    scan();
    const mo = new MutationObserver(() => scan());
    const main = document.querySelector('.main');
    if (main) mo.observe(main, { childList: true, subtree: true });
    return () => { io.disconnect(); mo.disconnect(); };
  }, [path]);
  return null;
}

/** Counts a number up from 0 when it first shows, and eases to new values after that. */
export function CountUp({ value, ms = 900 }: { value: number; ms?: number }) {
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    if (reduced()) { setShown(value); return; }
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / ms);
      const eased = 1 - Math.pow(1 - k, 3);
      setShown(Math.round(a + (value - a) * eased));
      if (k < 1) raf = requestAnimationFrame(tick);
      else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);
  return <span className="tnum">{shown}</span>;
}

/** Types the current path into the top bar like a shell prompt. */
export function Prompt() {
  const path = usePathname() || '/';
  const target = path === '/' ? '~' : `~${path.replace(/\/$/, '')}`;
  const [typed, setTyped] = useState(target);
  useEffect(() => {
    if (reduced()) { setTyped(target); return; }
    let i = 1;
    setTyped(target.slice(0, 1));
    const t = setInterval(() => {
      i++;
      setTyped(target.slice(0, i));
      if (i >= target.length) clearInterval(t);
    }, 28);
    return () => clearInterval(t);
  }, [target]);
  return (
    <span className="prompt hide-sm" aria-hidden="true">
      <span className="prompt-user">korkai</span><span className="faint">:</span><span className="prompt-path" suppressHydrationWarning>{typed}</span><span className="faint">$</span><span className="caret" />
    </span>
  );
}

/** A short burst of gold confetti and code glyphs: a big one for a badge, a small one for points. */
export function confetti(count = 90, x = window.innerWidth - 140, y = window.innerHeight - 60) {
  if (typeof document === 'undefined' || reduced()) return;
  const c = document.createElement('canvas');
  c.className = 'confetti';
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  c.width = window.innerWidth * dpr;
  c.height = window.innerHeight * dpr;
  document.body.appendChild(c);
  const ctx = c.getContext('2d');
  if (!ctx) { c.remove(); return; }
  ctx.scale(dpr, dpr);
  const css = getComputedStyle(document.documentElement);
  const colors = [css.getPropertyValue('--gold').trim() || '#4fb8a6', css.getPropertyValue('--gold-2').trim() || '#6fcab9', css.getPropertyValue('--green').trim() || '#9ad37e', '#ffffff'];
  const glyphs = ['{', '}', '0', '1', '<', '>', '+', '*', ''];
  const parts = Array.from({ length: count }, () => {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.6;
    const v = 6 + Math.random() * 9;
    return { x, y, vx: Math.cos(a) * v - 2.5, vy: Math.sin(a) * v, r: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.3, s: 5 + Math.random() * 6, c: colors[(Math.random() * colors.length) | 0], g: glyphs[(Math.random() * glyphs.length) | 0], life: 0 };
  });
  const start = performance.now();
  const frame = (t: number) => {
    ctx.clearRect(0, 0, c.width, c.height);
    const age = t - start;
    for (const p of parts) {
      p.vy += 0.32; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - age / 1800);
      ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c;
      if (p.g) { ctx.font = `700 ${p.s * 2.2}px 'JetBrains Mono Variable', monospace`; ctx.fillText(p.g, 0, 0); }
      else ctx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * 0.6);
      ctx.restore();
    }
    if (age < 1800) requestAnimationFrame(frame); else c.remove();
  };
  requestAnimationFrame(frame);
}
