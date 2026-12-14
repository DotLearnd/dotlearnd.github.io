'use client';
import { confetti } from './Motion';
// App-wide state: the learner's profile and progress. Always saved in this browser;
// also synced to Supabase when the learner is signed in.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { emptyState, markDone as markDoneFn, unmark, mergeStates, points as pointsOf, streaks, badges as badgesOf, type State, type Profile, type DoneEntry, type Badge } from '@/lib/progress';
import { cloudEnabled, supabase, loadCloud, saveCloud, removeCloudItem } from '@/lib/supabase';
import { migrateRoles } from '@/lib/catalog';

const KEY = 'korkai:v1';

export type SyncStatus = 'local' | 'saving' | 'saved' | 'error';

export interface Toast {
  id: number;
  text: string;
  tone: 'gold' | 'plain';
}

interface Ctx {
  ready: boolean;
  /** False while a signed-in account's saved progress is still being fetched and merged. */
  cloudLoaded: boolean;
  state: State;
  user: { id: string; email?: string; avatar?: string } | null;
  cloud: boolean;
  sync: SyncStatus;
  points: number;
  streak: number;
  longest: number;
  badges: Badge[];
  toasts: Toast[];
  isDone: (key: string) => boolean;
  markDone: (key: string, extra?: Partial<DoneEntry>, gained?: number) => void;
  toggle: (key: string, gained?: number) => void;
  setProfile: (p: Partial<Profile>) => void;
  replaceState: (s: State) => void;
  toast: (text: string, tone?: Toast['tone']) => void;
}

const StoreContext = createContext<Ctx | null>(null);

export function useStore() {
  const c = useContext(StoreContext);
  if (!c) throw new Error('useStore outside StoreProvider');
  return c;
}

/** Saved choices of roles that were merged move to the role that replaced them. */
function withCurrentRoles(s: State): State {
  const { roles, extraModules } = migrateRoles(s.profile.roles || [], s.profile.extraModules || []);
  if (roles.join() === (s.profile.roles || []).join() && extraModules.join() === (s.profile.extraModules || []).join()) return s;
  return { ...s, profile: { ...s.profile, roles, extraModules } };
}

function readLocal(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return emptyState();
    const s = JSON.parse(raw) as State;
    const base = emptyState();
    return withCurrentRoles({ ...base, ...s, profile: { ...base.profile, ...s.profile } });
  } catch {
    return emptyState();
  }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [cloudLoaded, setCloudLoaded] = useState(true);
  const [state, setState] = useState<State>(emptyState);
  const [user, setUser] = useState<Ctx['user']>(null);
  const [sync, setSync] = useState<SyncStatus>('local');
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastId = useRef(0);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loadedFor = useRef<string | null>(null);

  const toast = useCallback((text: string, tone: Toast['tone'] = 'plain') => {
    const id = ++toastId.current;
    setToasts(t => [...t.slice(-2), { id, text, tone }]);
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 3200);
  }, []);

  // Load from this browser first, so the app works instantly and offline.
  useEffect(() => {
    setState(readLocal());
    setReady(true);
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY) setState(readLocal());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Follow the signed-in user, and merge their cloud copy into this browser once per sign-in.
  useEffect(() => {
    const sb = supabase();
    if (!sb) return;
    const apply = async (session: any) => {
      const u = session?.user;
      if (!u) {
        setUser(null);
        setSync('local');
        loadedFor.current = null;
        setCloudLoaded(true);
        return;
      }
      setUser({ id: u.id, email: u.email, avatar: u.user_metadata?.avatar_url });
      if (loadedFor.current === u.id) return;
      loadedFor.current = u.id;
      setCloudLoaded(false);
      try {
        setSync('saving');
        const remote = await loadCloud(u.id);
        setState(local => {
          let merged = remote ? mergeStates(local, remote) : local;
          if (remote?.profile.handle && !merged.profile.handle) merged = { ...merged, profile: { ...merged.profile, handle: remote.profile.handle } };
          if (!merged.profile.name && u.user_metadata?.full_name) merged = { ...merged, profile: { ...merged.profile, name: u.user_metadata.full_name } };
          merged = withCurrentRoles(merged);
          return { ...merged, updatedAt: new Date().toISOString() };
        });
        setSync('saved');
      } catch (e) {
        console.error(e);
        setSync('error');
      } finally {
        setCloudLoaded(true);
      }
    };
    sb.auth.getSession().then(({ data }) => apply(data.session));
    const { data } = sb.auth.onAuthStateChange((event, session) => {
      // Signing out leaves this browser clean, so the next person to sign in here does not
      // inherit (and upload) the previous account's progress. Their data stays in the cloud.
      if (event === 'SIGNED_OUT') setState(emptyState());
      apply(session);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  // Save on every change: this browser at once, the cloud a moment later.
  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      /* storage full or blocked: the app still works for this visit */
    }
    if (!user || loadedFor.current !== user.id) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    setSync('saving');
    saveTimer.current = setTimeout(async () => {
      try {
        // Only what was done is sent; the database counts the points and streak itself.
        await saveCloud(user.id, state);
        setSync('saved');
      } catch (e) {
        console.error(e);
        setSync('error');
      }
    }, 1200);
  }, [state, ready, user]);

  const announce = useCallback(
    (before: State, after: State, gained?: number) => {
      if (gained) toast(`+${gained} points`, 'gold');
      const had = new Set(badgesOf(before).filter(b => b.earned).map(b => b.id));
      let earned = false;
      for (const b of badgesOf(after)) if (b.earned && !had.has(b.id)) { toast(`Badge earned: ${b.name}`, 'gold'); earned = true; }
      if (earned) confetti(110);
      else if (gained) confetti(26);
    },
    [toast],
  );

  const markDone = useCallback(
    (key: string, extra: Partial<DoneEntry> = {}, gained?: number) => {
      setState(s => {
        const next = markDoneFn(s, key, new Date(), extra);
        queueMicrotask(() => announce(s, next, s.done[key] && extra.score === undefined ? undefined : gained));
        return next;
      });
    },
    [announce],
  );

  const toggle = useCallback(
    (key: string, gained?: number) => {
      setState(s => {
        if (s.done[key]) {
          if (user) removeCloudItem(user.id, key);
          return unmark(s, key);
        }
        const next = markDoneFn(s, key);
        queueMicrotask(() => announce(s, next, gained));
        return next;
      });
    },
    [announce, user],
  );

  const setProfile = useCallback((p: Partial<Profile>) => {
    setState(s => ({ ...s, profile: { ...s.profile, ...p }, updatedAt: new Date().toISOString() }));
  }, []);

  const value = useMemo<Ctx>(() => {
    const st = streaks(state.activity);
    return {
      ready,
      cloudLoaded,
      state,
      user,
      cloud: cloudEnabled,
      sync,
      points: pointsOf(state),
      streak: st.current,
      longest: st.longest,
      badges: badgesOf(state),
      toasts,
      isDone: (k: string) => !!state.done[k],
      markDone,
      toggle,
      setProfile,
      replaceState: (s: State) => setState(s),
      toast,
    };
  }, [ready, cloudLoaded, state, user, sync, toasts, markDone, toggle, setProfile, toast]);

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

/**
 * Small browser-only value kept under `korkai:<name>` in localStorage (not synced, earns no
 * points, not counted as activity). Used for things like the resume builder and its checklist.
 */
export function usePersisted<T>(name: string, initial: T): [T, (v: T | ((prev: T) => T)) => void, boolean] {
  const storageKey = `korkai:${name}`;
  const [value, setValue] = useState<T>(initial);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw !== null) setValue(JSON.parse(raw) as T);
    } catch { /* ignore broken or blocked storage */ }
    setLoaded(true);
  }, [storageKey]);
  const set = useCallback((v: T | ((prev: T) => T)) => {
    setValue(prev => {
      const next = typeof v === 'function' ? (v as (p: T) => T)(prev) : v;
      try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* storage full or blocked */ }
      return next;
    });
  }, [storageKey]);
  return [value, set, loaded];
}
