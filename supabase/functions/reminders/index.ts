// @ts-nocheck -- Deno code for Supabase Edge Functions; the Next.js type check does not know Deno or npm: imports.
//
// Korkai reminders. Called once an hour by pg_cron (see the SQL at the bottom of this file).
// For every learner whose chosen reminder hour is now, in their own time zone:
//   - if they have done nothing yet today: a streak nudge by phone push and/or email;
//   - on Sundays, if they asked for it: the weekly summary instead (by email, and push if on).
// Also handles the one-click unsubscribe link in the emails (POST or GET ?unsubscribe=<token>).
//
// Secrets (Supabase dashboard > Edge Functions > Secrets, or `supabase secrets set`):
//   CRON_SECRET        a long random string; the cron job sends it in the x-cron-secret header
//   VAPID_PUBLIC_KEY   from `npx web-push generate-vapid-keys` (same value as NEXT_PUBLIC_VAPID_PUBLIC_KEY)
//   VAPID_PRIVATE_KEY  from the same command; never put this one in the website
//   VAPID_SUBJECT      mailto:you@example.com (who push services can contact)
//   RESEND_API_KEY     from resend.com (optional: without it no emails are sent)
//   REMINDER_FROM      e.g. "Korkai <reminders@yourdomain.com>" (a domain verified in Resend)
//   SITE_URL           e.g. https://korkai.vercel.app (links in emails and notifications)
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase automatically.
//
// Deploy without JWT checks, because pg_cron and email links do not carry a Supabase login:
//   supabase functions deploy reminders --no-verify-jwt
// The cron secret protects the hourly run; the unsubscribe token protects unsubscribing.

import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const env = (k: string) => Deno.env.get(k) || '';
const SITE = env('SITE_URL').replace(/\/+$/, '') || 'https://korkai.vercel.app';
const FN_URL = `${env('SUPABASE_URL').replace(/\/+$/, '')}/functions/v1/reminders`;

const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });

const pushReady = !!(env('VAPID_PUBLIC_KEY') && env('VAPID_PRIVATE_KEY'));
if (pushReady) webpush.setVapidDetails(env('VAPID_SUBJECT') || 'mailto:admin@example.com', env('VAPID_PUBLIC_KEY'), env('VAPID_PRIVATE_KEY'));
const emailReady = !!(env('RESEND_API_KEY') && env('REMINDER_FROM'));

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

interface Due {
  user_id: string;
  email: string | null;
  name: string;
  time_zone: string;
  local_date: string;
  is_sunday: boolean;
  done_today: boolean;
  streak: number;
  email_reminders: boolean;
  push_reminders: boolean;
  weekly_summary: boolean;
  last_reminded_on: string | null;
  last_summary_on: string | null;
  points: number;
  summary_points_base: number | null;
  week_days_active: number;
  week_articles: number;
  week_problems: number;
  week_quizzes: number;
  unsubscribe_token: string;
}

const esc = (s: string) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const firstName = (n: string) => (n || 'there').split(/\s+/)[0].slice(0, 40);

function settingsLink(u: Due) {
  return `${SITE}/settings/?unsubscribe=${u.unsubscribe_token}`;
}

function nudge(u: Due) {
  const streak = u.streak;
  const title = streak > 0 ? `Keep your ${streak}-day streak going` : 'A few minutes of practice today?';
  const body = streak > 0
    ? `You haven't studied yet today. One problem or one article keeps your ${streak}-day streak alive.`
    : "You haven't studied yet today. One problem or one short article is enough to start a streak.";
  const text = `Hi ${firstName(u.name)},\n\n${body}\n\nPick up where you left off: ${SITE}/\n\nYou get this because you turned on reminders in Korkai. Turn them off: ${settingsLink(u)}`;
  const html = emailHtml(title, `<p>Hi ${esc(firstName(u.name))},</p><p>${esc(body)}</p>`, 'Open Korkai', `${SITE}/`, u);
  return { title, body, text, html, url: '/' };
}

function summary(u: Due) {
  const gained = u.summary_points_base != null ? Math.max(0, u.points - u.summary_points_base) : null;
  const lines = [
    gained != null ? `Points gained: ${gained} (total ${u.points})` : `Points: ${u.points}`,
    `Days active: ${u.week_days_active} of 7`,
    `Articles read: ${u.week_articles}`,
    `Problems and items done: ${u.week_problems}`,
    `Quizzes taken: ${u.week_quizzes}`,
    `Current streak: ${u.streak} day${u.streak === 1 ? '' : 's'}`,
  ];
  const quiet = u.week_days_active === 0;
  const title = quiet ? 'Your Korkai week: a fresh start' : `Your Korkai week: ${u.week_days_active} day${u.week_days_active === 1 ? '' : 's'} active`;
  const close = quiet ? 'A new week starts tomorrow. Ten minutes a day adds up fast.' : u.done_today ? 'Nice work this week.' : "You haven't studied yet today; there is still time to add one more day.";
  const body = quiet ? close : `${gained != null ? `+${gained} points, ` : ''}${u.week_articles} articles, ${u.week_problems} problems. Streak: ${u.streak}.`;
  const text = `Hi ${firstName(u.name)},\n\nHere is your week on Korkai:\n\n${lines.map(l => `- ${l}`).join('\n')}\n\n${close}\n\nSee your progress: ${SITE}/progress/\n\nTurn off these emails: ${settingsLink(u)}`;
  const html = emailHtml(title, `<p>Hi ${esc(firstName(u.name))},</p><p>Here is your week on Korkai:</p><table role="presentation" cellpadding="6" style="border-collapse:collapse;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:14px">${lines.map(l => { const [k, v] = l.split(': '); return `<tr><td style="color:#9aa8b0">${esc(k)}</td><td style="color:#4fb8a6;font-weight:700">${esc(v)}</td></tr>`; }).join('')}</table><p>${esc(close)}</p>`, 'See my progress', `${SITE}/progress/`, u);
  return { title, body, text, html, url: '/progress/' };
}

function emailHtml(title: string, inner: string, cta: string, href: string, u: Due) {
  return `<!doctype html><html><body style="margin:0;background:#0d1114;color:#e6edf0;font-family:Inter,Segoe UI,Arial,sans-serif">
<div style="max-width:520px;margin:0 auto;padding:28px 22px">
<div style="font-family:ui-monospace,Menlo,Consolas,monospace;font-weight:700;font-size:20px;margin-bottom:18px">Learn<span style="color:#4fb8a6">D</span></div>
<h1 style="font-family:ui-monospace,Menlo,Consolas,monospace;font-size:20px;margin:0 0 14px">${esc(title)}</h1>
<div style="font-size:15px;line-height:1.6">${inner}</div>
<p style="margin:24px 0"><a href="${esc(href)}" style="background:#4fb8a6;color:#061210;padding:11px 18px;text-decoration:none;font-weight:700;font-family:ui-monospace,Menlo,Consolas,monospace;border-radius:4px">${esc(cta)}</a></p>
<p style="font-size:12px;color:#66635c">You get this because you turned it on in Korkai settings. <a href="${esc(settingsLink(u))}" style="color:#9aa8b0">Unsubscribe</a></p>
</div></body></html>`;
}

async function sendEmail(u: Due, m: { title: string; text: string; html: string }) {
  if (!emailReady || !u.email) return false;
  const oneClick = `${FN_URL}?unsubscribe=${u.unsubscribe_token}`;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env('RESEND_API_KEY')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: env('REMINDER_FROM'),
      to: [u.email],
      subject: m.title,
      text: m.text,
      html: m.html,
      headers: { 'List-Unsubscribe': `<${oneClick}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
    }),
  });
  if (!res.ok) {
    console.error('resend failed', res.status, (await res.text()).slice(0, 300));
    return false;
  }
  return true;
}

async function sendPush(u: Due, m: { title: string; body: string; url: string }, tag: string) {
  if (!pushReady) return 0;
  const { data: subs, error } = await db.from('push_subscriptions').select('id, endpoint, keys').eq('user_id', u.user_id);
  if (error || !subs?.length) return 0;
  let sent = 0;
  const payload = JSON.stringify({ title: m.title, body: m.body, url: m.url, tag });
  for (const s of subs) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, payload, { TTL: 60 * 60 * 6, urgency: 'normal' });
      sent++;
    } catch (e) {
      const code = e?.statusCode;
      if (code === 404 || code === 410) {
        // The browser dropped this subscription (app removed, permission revoked): forget it.
        await db.from('push_subscriptions').delete().eq('id', s.id);
      } else {
        console.error('push failed', code, String(e?.body || e).slice(0, 200));
      }
    }
  }
  return sent;
}

async function runHourly() {
  const { data, error } = await db.rpc('reminder_batch');
  if (error) throw error;
  const due = (data || []) as Due[];
  let nudges = 0, summaries = 0;
  for (const u of due) {
    try {
      if (u.is_sunday && u.weekly_summary && u.last_summary_on !== u.local_date) {
        const m = summary(u);
        const mailed = await sendEmail(u, m);
        const pushed = u.push_reminders ? await sendPush(u, m, 'korkai-week') : 0;
        await db.from('profiles').update({ last_summary_on: u.local_date, last_reminded_on: u.local_date, summary_points_base: u.points }).eq('id', u.user_id);
        if (mailed || pushed) summaries++;
        continue; // the summary already mentions today's practice
      }
      if (!u.done_today && u.last_reminded_on !== u.local_date && (u.email_reminders || u.push_reminders)) {
        const m = nudge(u);
        const mailed = u.email_reminders ? await sendEmail(u, m) : false;
        const pushed = u.push_reminders ? await sendPush(u, m, 'korkai-streak') : 0;
        await db.from('profiles').update({ last_reminded_on: u.local_date }).eq('id', u.user_id);
        if (mailed || pushed) nudges++;
      }
    } catch (e) {
      console.error('reminder failed for one learner', String(e).slice(0, 200));
    }
  }
  return { due: due.length, nudges, summaries, email: emailReady, push: pushReady };
}

async function unsubscribe(token: string) {
  if (!/^[0-9a-f-]{36}$/i.test(token)) return false;
  const { data, error } = await db.rpc('unsubscribe_email', { token });
  if (error) throw error;
  return !!data;
}

function timingSafeEqual(a: string, b: string) {
  if (!a || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const url = new URL(req.url);
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
  try {
    // One-click unsubscribe from the email's List-Unsubscribe header (POST), or the link (GET).
    const token = url.searchParams.get('unsubscribe');
    if (token) {
      const ok = await unsubscribe(token);
      if (req.method === 'GET') {
        return new Response(ok ? 'Korkai: reminder and summary emails are now off for this address. You can turn them on again in Settings.' : 'Korkai: this unsubscribe link is not valid any more. Sign in and turn emails off in Settings.', { status: ok ? 200 : 404, headers: { ...CORS, 'Content-Type': 'text/plain; charset=utf-8' } });
      }
      return json({ ok });
    }

    if (req.method !== 'POST') return json({ error: 'not found' }, 404);
    if (!timingSafeEqual(req.headers.get('x-cron-secret') || '', env('CRON_SECRET'))) return json({ error: 'unauthorized' }, 401);
    const result = await runHourly();
    console.log('reminders', result);
    return json(result);
  } catch (e) {
    console.error(e);
    return json({ error: 'failed' }, 500);
  }
});

/* ---------- Run it every hour (paste into Supabase > SQL Editor once) ----------
-- 1. Database > Extensions: turn on pg_cron and pg_net (or run the two lines below).
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- 2. Keep the secret out of the job text by storing it in Vault (Project Settings > Vault),
--    or replace the vault lookup below with the secret itself.
select vault.create_secret('PASTE-THE-SAME-CRON_SECRET', 'korkai_cron_secret');

-- 3. Schedule it at minute 0 of every hour. Replace YOUR-PROJECT with your project ref.
select cron.schedule(
  'korkai-reminders',
  '0 * * * *',
  $$
  select net.http_post(
    url := 'https://YOUR-PROJECT.supabase.co/functions/v1/reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'korkai_cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 55000
  );
  $$
);

-- To stop it: select cron.unschedule('korkai-reminders');
-- To see recent runs: select * from cron.job_run_details order by start_time desc limit 20;
--                     select * from net._http_response order by created desc limit 20;
*/
