'use client';
// Supabase gives Korkai sign-in (Google, GitHub, email) and a Postgres database.
// Without the two environment variables, Korkai runs in local mode: progress
// stays in this browser and the sign-in, leaderboard and public profiles are hidden.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { State } from './progress';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const cloudEnabled = Boolean(url && anon);

let client: SupabaseClient | null = null;

export function supabase(): SupabaseClient | null {
  if (!cloudEnabled) return null;
  if (!client) client = createClient(url!, anon!, { auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  return client;
}

export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || '';

export function redirectUrl(path = '/') {
  return `${window.location.origin}${BASE_PATH}${path}`;
}

export type Provider = 'google' | 'github';

export async function signInWith(provider: Provider) {
  const sb = supabase();
  if (!sb) throw new Error('Sign-in is not set up yet.');
  const { error } = await sb.auth.signInWithOAuth({ provider, options: { redirectTo: redirectUrl('/') } });
  if (error) throw error;
}

export async function sendMagicLink(email: string) {
  const sb = supabase();
  if (!sb) throw new Error('Sign-in is not set up yet.');
  const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectUrl('/') } });
  if (error) throw error;
}

export async function signInWithPassword(email: string, password: string) {
  const sb = supabase();
  if (!sb) throw new Error('Sign-in is not set up yet.');
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) throw error;
}

/** Creates an account. Returns true when Supabase wants the email confirmed first. */
export async function signUpWithPassword(email: string, password: string): Promise<boolean> {
  const sb = supabase();
  if (!sb) throw new Error('Sign-in is not set up yet.');
  const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: redirectUrl('/') } });
  if (error) throw error;
  return !data.session;
}

export async function sendPasswordReset(email: string) {
  const sb = supabase();
  if (!sb) throw new Error('Sign-in is not set up yet.');
  const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: redirectUrl('/signin/?reset=1') });
  if (error) throw error;
}

export async function setNewPassword(password: string) {
  const sb = supabase();
  if (!sb) throw new Error('Sign-in is not set up yet.');
  const { error } = await sb.auth.updateUser({ password });
  if (error) throw error;
}

/** Deletes the signed-in account and everything it owns, then signs out. */
export async function deleteMyAccount() {
  const sb = supabase();
  if (!sb) throw new Error('Accounts are not set up.');
  const { error } = await sb.rpc('delete_my_account');
  if (error) throw error;
  await sb.auth.signOut();
}

export async function signOut() {
  await supabase()?.auth.signOut();
}

// ---------- sync ----------
// One row per user holds the profile fields; progress and activity live in their own tables.
// Points, streaks and the solved count on the profile are counted by the database from the
// progress and activity rows (supabase/migrations/*_server_points.sql), so they are never sent.

/** This browser's time zone, so the database counts streak days the way the learner sees them. */
export function browserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export async function loadCloud(userId: string): Promise<State | null> {
  const sb = supabase();
  if (!sb) return null;
  const [p, d, a] = await Promise.all([
    sb.from('profiles').select('*').eq('id', userId).maybeSingle(),
    sb.from('progress').select('item_key, done_at, score, max_score').eq('user_id', userId),
    sb.from('activity').select('day, count').eq('user_id', userId),
  ]);
  if (p.error) throw p.error;
  if (d.error) throw d.error;
  if (a.error) throw a.error;
  const row = p.data;
  if (!row) return null;
  const done: State['done'] = {};
  for (const r of d.data || []) {
    done[r.item_key] = { at: r.done_at };
    if (r.score !== null) done[r.item_key].score = r.score;
    if (r.max_score !== null) done[r.item_key].of = r.max_score;
  }
  const activity: State['activity'] = {};
  for (const r of a.data || []) activity[r.day] = r.count;
  return {
    v: 1,
    profile: {
      name: row.display_name || '',
      handle: row.handle || '',
      roles: row.roles || [],
      companies: row.companies || [],
      extraModules: row.extra_modules || [],
      level: row.level,
      placementScore: row.placement_score,
      interviewDate: row.interview_date,
      dailyHours: Number(row.daily_hours ?? 2),
      onboarded: !!row.onboarded,
      isPublic: row.is_public ?? true,
      planStart: row.plan_start_day ? { day: row.plan_start_day, minutes: row.plan_start_minutes || 0 } : null,
    },
    done,
    activity,
    updatedAt: row.updated_at || new Date(0).toISOString(),
  };
}

export async function saveCloud(userId: string, s: State) {
  const sb = supabase();
  if (!sb) return;
  const p = s.profile;
  const profile = {
    id: userId,
    handle: p.handle || null,
    display_name: p.name || null,
    roles: p.roles,
    companies: p.companies,
    extra_modules: p.extraModules,
    level: p.level,
    placement_score: p.placementScore,
    interview_date: p.interviewDate,
    daily_hours: p.dailyHours,
    onboarded: p.onboarded,
    is_public: p.isPublic,
    plan_start_day: p.planStart?.day ?? null,
    plan_start_minutes: p.planStart?.minutes ?? null,
    time_zone: browserTimeZone(),
    updated_at: s.updatedAt,
  };
  const progress = Object.entries(s.done).map(([k, e]) => ({ user_id: userId, item_key: k, done_at: e.at, score: e.score ?? null, max_score: e.of ?? null }));
  const activity = Object.entries(s.activity).map(([day, count]) => ({ user_id: userId, day, count }));
  const r1 = await sb.from('profiles').upsert(profile);
  if (r1.error) throw r1.error;
  if (progress.length) {
    const r2 = await sb.from('progress').upsert(progress, { onConflict: 'user_id,item_key' });
    if (r2.error) throw r2.error;
  }
  if (activity.length) {
    const r3 = await sb.from('activity').upsert(activity, { onConflict: 'user_id,day' });
    if (r3.error) throw r3.error;
  }
}

export async function removeCloudItem(userId: string, key: string) {
  await supabase()?.from('progress').delete().eq('user_id', userId).eq('item_key', key);
}

/** Removes all of a learner's progress and activity rows (their profile row stays). */
export async function resetCloud(userId: string) {
  const sb = supabase();
  if (!sb) return;
  const a = await sb.from('progress').delete().eq('user_id', userId);
  if (a.error) throw a.error;
  const b = await sb.from('activity').delete().eq('user_id', userId);
  if (b.error) throw b.error;
}

export interface LeaderRow {
  handle: string;
  display_name: string | null;
  points: number;
  streak: number;
  solved: number;
}

export async function fetchLeaderboard(): Promise<LeaderRow[]> {
  const sb = supabase();
  if (!sb) return [];
  const { data, error } = await sb.from('leaderboard').select('handle, display_name, points, streak, solved').limit(100);
  if (error) throw error;
  return data as LeaderRow[];
}

export async function fetchPublicProfile(handle: string) {
  const sb = supabase();
  if (!sb) return null;
  const { data, error } = await sb.from('public_profiles').select('id, handle, display_name, roles, level, points, streak, longest_streak, solved, created_at').eq('handle', handle).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const [d, a] = await Promise.all([
    sb.from('progress').select('item_key, done_at, score, max_score').eq('user_id', data.id),
    sb.from('activity').select('day, count').eq('user_id', data.id),
  ]);
  return { profile: data, progress: d.data || [], activity: a.data || [] };
}

export async function handleTaken(handle: string, userId: string) {
  const sb = supabase();
  if (!sb) return false;
  const { data, error } = await sb.rpc('handle_taken', { h: handle, me: userId });
  if (error) throw error;
  return !!data;
}
