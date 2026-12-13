'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { useStore } from './Store';
import { Reveal } from './Motion';
import { GlobalTilt } from './LiveTiles';
import { IHome, IBook, IPath, ICode, ICalendar, IChart, ITrophy, ISettings, ISun, IMoon, IMore, IFlame, IStar, ISearch, IBuilding, IMic, IFile, IShield, ITerminal, IVideo, ISign, Logo, IPuzzle } from './icons';
import { useMe } from './useMe';

type NavItem = { href: string; label: string; title?: string; icon: typeof IHome };

// The icon rail, top to bottom. Labels are short so they fit under the icons; title gives the full name.
const NAV_STUDY: NavItem[] = [
  { href: '/', label: 'Home', icon: IHome },
  { href: '/paths/', label: 'Paths', icon: ISign },
  { href: '/learn/', label: 'Courses', icon: IBook },
  { href: '/learn/dsa/', label: 'DSA', title: 'DSA path', icon: IPath },
  { href: '/practice/', label: 'Practice', icon: ICode },
  { href: '/daily/', label: 'Daily', title: 'Daily puzzles', icon: IPuzzle },
  { href: '/code/', label: 'Python', icon: ITerminal },
  { href: '/resources/', label: 'Videos', title: 'Free resources', icon: IVideo },
  { href: '/companies/', label: 'Companies', icon: IBuilding },
  { href: '/mock/', label: 'Mock', title: 'Mock interview', icon: IMic },
  { href: '/resume/', label: 'Resume', icon: IFile },
];
const NAV_YOU: NavItem[] = [
  { href: '/planner/', label: 'Planner', icon: ICalendar },
  { href: '/progress/', label: 'Progress', icon: IChart },
  { href: '/leaderboard/', label: 'Ranks', title: 'Leaderboard', icon: ITrophy },
];
const NAV_SETTINGS: NavItem = { href: '/settings/', label: 'Settings', icon: ISettings };
const NAV_ADMIN: NavItem = { href: '/admin/', label: 'Admin', icon: IShield };
// Phones get these as bottom tabs; the rest sit behind More.
const TABS: NavItem[] = [NAV_STUDY[0], NAV_STUDY[1], NAV_STUDY[2], NAV_STUDY[4]];
const ALL: NavItem[] = [...NAV_STUDY, ...NAV_YOU, NAV_SETTINGS, NAV_ADMIN, { href: '/search/', label: 'Search', icon: ISearch }];

export function useTheme() {
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  useEffect(() => {
    setTheme((document.documentElement.dataset.theme as 'dark' | 'light') || 'dark');
  }, []);
  const set = (next: 'dark' | 'light') => {
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('learnd:theme', next); } catch {}
    const meta = document.querySelector('meta[name="theme-color"]');
    meta?.setAttribute('content', next === 'dark' ? '#0d1114' : '#f3f6f7');
    setTheme(next);
  };
  const toggle = () => set(theme === 'dark' ? 'light' : 'dark');
  return { theme, toggle, setTheme: set };
}

function isOn(path: string, href: string) {
  if (href === '/') return path === '/';
  if (href === '/learn/') return (path.startsWith('/learn') && !path.startsWith('/learn/dsa'));
  return path.startsWith(href.replace(/\/$/, ''));
}

function NavLink({ n, path }: { n: NavItem; path: string }) {
  const on = isOn(path, n.href);
  return (
    <Link href={n.href} prefetch={false} className={on ? 'on' : ''} aria-current={on ? 'page' : undefined} title={n.title || n.label}>
      <n.icon /> <span>{n.label}</span>
    </Link>
  );
}

/** The section the current page belongs to, for the top bar (most specific match wins). */
function sectionOf(path: string): string {
  const hits = ALL.filter(n => isOn(path, n.href)).sort((a, b) => b.href.length - a.href.length);
  const n = hits[0];
  if (!n) return '';
  return n.href === '/' ? 'Home' : n.title || n.label;
}

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname() || '/';
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { theme, toggle } = useTheme();
  const { ready, state, user, cloud, sync, points, streak, toasts } = useStore();
  const { admin } = useMe();
  useEffect(() => setOpen(false), [path]);
  // Ctrl K (or Cmd K) opens search from anywhere; Escape closes the More sheet.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') { e.preventDefault(); router.push('/search/'); }
      else if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [router]);

  const name = state.profile.name || user?.email || '';
  const section = sectionOf(path);
  const syncText = !ready ? '' : !cloud ? 'Local mode: progress is saved in this browser.' : !user ? '' : sync === 'saving' ? 'Saving…' : sync === 'error' ? 'Could not sync. Your progress is safe here.' : 'Synced to your account';
  return (
    <div className="app">
      <aside className={`sidebar rail ${open ? 'open' : ''}`} aria-label="Main">
        <Link href="/" className="brand" title="LearnD home"><Logo size={38} /><span className="sr-only">LearnD</span></Link>
        <nav className="nav">
          {NAV_STUDY.map(n => <NavLink key={n.href} n={n} path={path} />)}
          <div className="nav-sep" role="separator" />
          {NAV_YOU.map(n => <NavLink key={n.href} n={n} path={path} />)}
          <div className="nav-grow" />
          {admin ? <NavLink n={NAV_ADMIN} path={path} /> : null}
          <NavLink n={NAV_SETTINGS} path={path} />
        </nav>
      </aside>
      {open && <div className="scrim" onClick={() => setOpen(false)} />}
      <div className="main">
        <header className="topbar">
          <Link href="/" className="brand mobile-only" style={{ padding: 0 }} aria-label="LearnD home"><Logo size={30} /></Link>
          <div className="crumb"><Link href="/">LearnD</Link>{section && <> <span className="faint">/</span> <b>{section}</b></>}</div>
          <Link href="/search/" className="top-search" aria-label="Search">
            <ISearch width={16} /><span className="ts-text">Search articles, problems and companies</span><kbd>Ctrl K</kbd>
          </Link>
          {ready && state.profile.onboarded && (
            <>
              <Link href="/progress/" className="stat-pill" title="Day streak" style={{ color: 'var(--text)' }}><IFlame width={16} className="flame flame-live" /> {streak}</Link>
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
        {children}
      </div>
      <nav className="bottom-tabs" aria-label="Quick links">
        {TABS.map(n => <NavLink key={n.href} n={n} path={path} />)}
        <button aria-expanded={open} onClick={() => setOpen(o => !o)}><IMore /> <span>More</span></button>
      </nav>
      <div className="toasts" aria-live="polite">
        {toasts.map(t => <div key={t.id} className={`toast ${t.tone}`}><span className="toast-p">&gt;</span> {t.text}</div>)}
      </div>
      <Reveal />
      <GlobalTilt />
    </div>
  );
}
