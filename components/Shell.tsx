'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { useStore } from './Store';
import { Reveal } from './Motion';
import { GlobalTilt } from './LiveTiles';
import { IHome, IBook, IPath, ICode, ICalendar, IChart, ITrophy, ISettings, ISun, IMoon, IFlame, IStar, ISearch, IBuilding, IMic, IFile, IShield, ITerminal, IVideo, ISign, Logo, IPuzzle, IUser } from './icons';
import { useMe } from './useMe';

type NavItem = { href: string; label: string; icon: typeof IHome };
type Section = { id: string; label: string; icon: typeof IHome; pages: NavItem[] };

// Five sections, each with its own pages. The side menu shows the open section's pages under it,
// and phones show them as a row of links under the top bar.
const SECTIONS: Section[] = [
  { id: 'today', label: 'Today', icon: IHome, pages: [
    { href: '/', label: 'Home', icon: IHome },
    { href: '/planner/', label: 'Planner', icon: ICalendar },
    { href: '/daily/', label: 'Daily puzzles', icon: IPuzzle },
  ] },
  { id: 'learn', label: 'Learn', icon: IBook, pages: [
    { href: '/learn/', label: 'Courses', icon: IBook },
    { href: '/paths/', label: 'Paths', icon: ISign },
    { href: '/learn/dsa/', label: 'DSA path', icon: IPath },
    { href: '/resources/', label: 'Videos', icon: IVideo },
  ] },
  { id: 'practice', label: 'Practice', icon: ICode, pages: [
    { href: '/practice/', label: 'Problems', icon: ICode },
    { href: '/code/', label: 'Python', icon: ITerminal },
    { href: '/mock/', label: 'Mock interview', icon: IMic },
  ] },
  { id: 'companies', label: 'Companies', icon: IBuilding, pages: [
    { href: '/companies/', label: 'Company guides', icon: IBuilding },
    { href: '/resume/', label: 'Resume', icon: IFile },
  ] },
  { id: 'me', label: 'Me', icon: IUser, pages: [
    { href: '/progress/', label: 'Progress', icon: IChart },
    { href: '/leaderboard/', label: 'Leaderboard', icon: ITrophy },
    { href: '/settings/', label: 'Settings', icon: ISettings },
  ] },
];
const NAV_ADMIN: NavItem = { href: '/admin/', label: 'Admin', icon: IShield };
const EXTRA: { href: string; section: string }[] = [
  { href: '/learn-extra/', section: 'learn' }, { href: '/start/', section: 'today' }, { href: '/u/', section: 'me' }, { href: '/admin/', section: 'me' },
];

export function useTheme() {
  const [theme, setTheme] = useState<'dark' | 'light'>('light');
  useEffect(() => {
    setTheme((document.documentElement.dataset.theme as 'dark' | 'light') || 'light');
  }, []);
  const set = (next: 'dark' | 'light') => {
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('learnd:theme', next); } catch {}
    const meta = document.querySelector('meta[name="theme-color"]');
    meta?.setAttribute('content', next === 'dark' ? '#0d1114' : '#f6f7f5');
    setTheme(next);
  };
  const toggle = () => set(theme === 'dark' ? 'light' : 'dark');
  return { theme, toggle, setTheme: set };
}

function isOn(path: string, href: string) {
  if (href === '/') return path === '/';
  if (href === '/learn/') return path.startsWith('/learn') && !path.startsWith('/learn/dsa') && !path.startsWith('/learn-extra');
  return path.startsWith(href.replace(/\/$/, ''));
}

/** The page link that matches the address best (the longest match wins). */
function currentPage(path: string, pages: NavItem[]) {
  return pages.filter(n => isOn(path, n.href)).sort((a, b) => b.href.length - a.href.length)[0];
}

/** The section the current address belongs to, or undefined for pages outside the menu, such as search. */
function sectionOf(path: string): Section | undefined {
  const all = SECTIONS.flatMap(s => s.pages.map(p => ({ s, p })));
  const hit = all.filter(x => isOn(path, x.p.href)).sort((a, b) => b.p.href.length - a.p.href.length)[0];
  if (hit) return hit.s;
  const extra = EXTRA.find(e => path.startsWith(e.href.replace(/\/$/, '')));
  return extra ? SECTIONS.find(s => s.id === extra.section) : undefined;
}

function PageLinks({ section, path, extra }: { section: Section; path: string; extra?: NavItem[] }) {
  const pages = [...section.pages, ...(extra || [])];
  const cur = currentPage(path, pages);
  return (
    <>
      {pages.map(n => (
        <Link key={n.href} href={n.href} prefetch={false} className={cur === n ? 'on' : ''} aria-current={cur === n ? 'page' : undefined}>
          {n.label}
        </Link>
      ))}
    </>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname() || '/';
  const router = useRouter();
  const { theme, toggle } = useTheme();
  const { ready, state, user, cloud, sync, points, streak, toasts } = useStore();
  const { admin } = useMe();
  // Ctrl K (or Cmd K) opens search from anywhere.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') { e.preventDefault(); router.push('/search/'); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [router]);

  const name = state.profile.name || user?.email || '';
  const section = sectionOf(path);
  const extra = section?.id === 'me' && admin ? [NAV_ADMIN] : undefined;
  const syncText = !ready ? '' : !cloud ? 'Local mode: progress is saved in this browser.' : !user ? '' : sync === 'saving' ? 'Saving…' : sync === 'error' ? 'Could not sync. Your progress is safe here.' : 'Synced to your account';
  return (
    <div className="app">
      <aside className="sidebar side" aria-label="Main">
        <Link href="/" className="brand" aria-label="LearnD home"><Logo size={30} /><span className="brand-name">LearnD</span></Link>
        <nav className="nav">
          {SECTIONS.map(s => {
            const open = section?.id === s.id;
            return (
              <div key={s.id} className={`nav-group${open ? ' open' : ''}`}>
                <Link href={s.pages[0].href} prefetch={false} className={`nav-top${open ? ' on' : ''}`}>
                  <s.icon /> <span>{s.label}</span>
                </Link>
                {open && <div className="nav-pages"><PageLinks section={s} path={path} extra={extra} /></div>}
              </div>
            );
          })}
        </nav>
        {ready && state.profile.onboarded && (
          <Link href="/progress/" className="side-week">
            <span className="small muted">Your streak</span>
            <b>{streak} {streak === 1 ? 'day' : 'days'}</b>
            <span className="small muted">{points} points</span>
          </Link>
        )}
      </aside>
      <div className="main">
        <header className="topbar">
          <Link href="/" className="brand mobile-only" aria-label="LearnD home"><Logo size={28} /></Link>
          <Link href="/search/" className="top-search" aria-label="Search">
            <ISearch width={16} /><span className="ts-text">Search lessons, problems and companies</span><kbd>Ctrl K</kbd>
          </Link>
          <div className="spacer" />
          {ready && state.profile.onboarded && (
            <>
              <Link href="/progress/" className="stat-pill" title="Day streak" style={{ color: 'var(--text)' }}><IFlame width={16} className="flame" /> {streak}</Link>
              <Link href="/progress/" className="stat-pill" title="Points" style={{ color: 'var(--text)' }}><IStar width={16} className="flame" /> {points}</Link>
            </>
          )}
          <button className="icon-btn" aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'} onClick={toggle}>{theme === 'dark' ? <ISun /> : <IMoon />}</button>
          {ready && cloud && !user && <Link href="/signin/" className="btn primary sm">Sign in to sync</Link>}
          {ready && user && (
            <span className="avatar-wrap">
              <Link href="/settings/" className="avatar" title={name} aria-label="Your account">
                {user.avatar ? <img src={user.avatar} alt="" /> : (name[0] || '?').toUpperCase()}
              </Link>
              <i className="sync-dot" data-state={sync} aria-hidden="true" />
            </span>
          )}
          <span className="sync-status sr-only">{syncText}</span>
        </header>
        {section && section.pages.length + (extra ? 1 : 0) > 1 && (
          <nav className="subnav" aria-label={`${section.label} pages`}><PageLinks section={section} path={path} extra={extra} /></nav>
        )}
        {children}
      </div>
      <nav className="bottom-tabs" aria-label="Quick links">
        {SECTIONS.map(s => (
          <Link key={s.id} href={s.pages[0].href} prefetch={false} className={section?.id === s.id ? 'on' : ''} aria-current={section?.id === s.id ? 'page' : undefined}>
            <s.icon /> <span>{s.label}</span>
          </Link>
        ))}
      </nav>
      <div className="toasts" aria-live="polite">
        {toasts.map(t => <div key={t.id} className={`toast ${t.tone}`}>{t.text}</div>)}
      </div>
      <Reveal />
      <GlobalTilt />
    </div>
  );
}
