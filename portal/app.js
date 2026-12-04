/* Pantaz Co. caller portal — Phase 1.
   Plain JS, no build step (same as the rest of pantaz.ca). Data and
   permissions live in Supabase; every outcome goes through the log_call()
   database function so a lead is never half-updated. */
(() => {
'use strict';

const cfg = window.PORTAL_CONFIG;
// Grab the URL hash before Supabase reads (and clears) invite/recovery tokens.
const initialHash = location.hash;
const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit' },
});

const TZ = 'America/Toronto';
const OPEN_STATUSES = ['new', 'in_progress', 'callback', 'interested'];
const OUTCOMES = [
  ['no_answer', 'No answer'], ['voicemail', 'Left voicemail'],
  ['gatekeeper', 'Gatekeeper / owner not in'], ['wrong_number', 'Wrong number'],
  ['not_interested', 'Not interested'], ['callback', 'Call back later'],
  ['interested', 'Interested, sent demo'], ['meeting', 'Booked a Zoom'],
  ['sold', 'SOLD'], ['dnc', 'Do not call'],
];
const OUTCOME_LABEL = Object.fromEntries(OUTCOMES);
const REASONS = [
  ['has_site', 'Has a site'], ['doesnt_need', "Doesn't need one"], ['too_expensive', 'Too expensive'],
  ['bad_timing', 'Bad timing'], ['hung_up', 'Hung up'], ['other', 'Other'],
];
const REASON_LABEL = Object.fromEntries(REASONS);
const SITE_LABEL = {
  none: 'No website', broken: 'Website broken', outdated: 'Website outdated',
  maintenance: 'Site "under maintenance"', wrong_content: 'Website shows the wrong content', ok: 'Website OK',
};
const STATUS_LABEL = {
  new: 'New', in_progress: 'Retry', callback: 'Callback', interested: 'Interested', meeting: 'Zoom booked',
  sold: 'Sold', not_interested: 'Not interested', cold: 'Cold', wrong_number: 'Wrong number', dnc: 'Do not call',
};
const PICKUP_EXCLUDE = ['no_answer', 'voicemail', 'wrong_number'];
const CONVERSATION = ['not_interested', 'callback', 'interested', 'meeting', 'sold', 'dnc'];

const state = {
  user: null, profile: null, plans: [], scripts: [], settings: {},
  run: null,          // power-dial run: { ids: [...], i: 0 }
  openCall: {},       // lead id -> call log id from tapping CALL
};

const $app = document.getElementById('app');
const $sheet = document.getElementById('sheet');
const $tabs = document.getElementById('tabs');
const $toast = document.getElementById('toast');
const $signOut = document.getElementById('signOut');

// ───────────────────────────────────────────── helpers

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (cents) => '$' + (cents / 100).toLocaleString('en-CA',
  { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 });
const fmt = (ts, opts) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, ...opts }).format(new Date(ts));
const fmtWhen = (ts) => fmt(ts, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const fmtDay = (ts) => fmt(ts, { weekday: 'short', month: 'short', day: 'numeric' });
const fmtTime = (ts) => fmt(ts, { hour: 'numeric', minute: '2-digit' });
const firstName = () => (state.profile?.full_name || '').split(' ')[0] || 'me';
const isAdmin = () => state.profile?.role === 'admin';
const dial = (lead) => lead.phone_e164 || (lead.phone || '').replace(/[^\d+]/g, '');
const hour12 = (h) => `${((h + 11) % 12) + 1} ${h < 12 ? 'am' : 'pm'}`;

function ago(ts) {
  if (!ts) return 'never';
  const mins = Math.round((Date.now() - new Date(ts)) / 60000);
  if (mins < 60) return `${Math.max(mins, 1)} min ago`;
  if (mins < 60 * 24) return `${Math.round(mins / 60)} h ago`;
  return fmtDay(ts);
}

// Midnight today in Ontario, as an ISO string for queries.
function startOfTodayISO() {
  const now = new Date();
  const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  const off = new Intl.DateTimeFormat('en-US', { timeZone: TZ, timeZoneName: 'longOffset' })
    .formatToParts(now).find((p) => p.type === 'timeZoneName').value.replace('GMT', '') || '+00:00';
  return new Date(`${ymd}T00:00:00${off}`).toISOString();
}

function toast(msg, ms = 2600) {
  $toast.textContent = msg;
  $toast.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => { $toast.hidden = true; }, ms);
}

function errText(e) {
  return (e && (e.message || e.error_description || e.msg)) || 'Something went wrong. Try again.';
}

function stats(logs) {
  const done = logs.filter((l) => l.outcome);
  return {
    dials: done.length,
    pickups: done.filter((l) => !PICKUP_EXCLUDE.includes(l.outcome)).length,
    convos: done.filter((l) => CONVERSATION.includes(l.outcome)).length,
    sales: done.filter((l) => l.outcome === 'sold').length,
  };
}

// Recommended plan: manual pick on the lead > founding mode > Growth rule > Standard.
function recommend(lead) {
  const r = state.settings.recommendation || {};
  const byName = (n) => state.plans.find((p) => p.name === n);
  if (lead.recommended_plan_id) {
    const p = state.plans.find((x) => x.id === lead.recommended_plan_id);
    if (p) return { plan: p, reason: lead.recommended_reason || 'Picked for this business by Nick.' };
  }
  if (r.founding_mode && byName(r.founding_plan)) return { plan: byName(r.founding_plan), reason: r.founding_reason };
  const trade = (lead.trade || '').toLowerCase();
  const highTicket = (r.high_ticket_trades || []).some((k) => trade.includes(k));
  if ((highTicket || (lead.review_count || 0) >= (r.growth_min_reviews || 50)) && byName(r.growth_plan)) {
    return { plan: byName(r.growth_plan), reason: r.growth_reason };
  }
  return { plan: byName(r.standard_plan) || state.plans[0], reason: r.standard_reason };
}

// Warn outside the calling window in the business's local time.
function callingHoursWarning(lead) {
  const ch = state.settings.calling_hours;
  if (!ch) return null;
  const tz = lead.timezone || ch.timezone || TZ;
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date());
  const get = (t) => parts.find((p) => p.type === t).value;
  const weekend = ['Sat', 'Sun'].includes(get('weekday'));
  const win = weekend ? ch.weekend : ch.weekday;
  const toMin = (s) => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
  const cur = Number(get('hour')) * 60 + Number(get('minute'));
  if (cur >= toMin(win.start) && cur < toMin(win.end)) return null;
  const nice = (s) => { const [h, m] = s.split(':').map(Number); return `${((h + 11) % 12) + 1}${m ? ':' + String(m).padStart(2, '0') : ''} ${h < 12 ? 'am' : 'pm'}`; };
  return `It's ${get('hour')}:${get('minute')} there. ${weekend ? 'Weekend' : 'Weekday'} calling hours are ${nice(win.start)} to ${nice(win.end)}. Don't call now.`;
}

function fillScript(body, lead) {
  const map = {
    owner_name: lead.owner_name || 'the owner',
    business_name: lead.business_name,
    caller_name: firstName(),
    demo_url: lead.demo_url || '(no demo yet)',
    email_sent_date: lead.email_sent_at ? fmtDay(lead.email_sent_at) : 'recently',
    email: lead.email || 'your email',
  };
  return body.replace(/\{(\w+)\}/g, (m, k) => (k in map ? map[k] : m));
}

const ICON = {
  phone: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z"/></svg>',
};

// ───────────────────────────────────────────── boot + routing

async function loadReference() {
  const [plans, scripts, settings] = await Promise.all([
    sb.from('plans').select('*').order('sort'),
    sb.from('scripts').select('*').eq('active', true).order('sort'),
    sb.from('settings').select('key,value'),
  ]);
  state.plans = (plans.data || []).filter((p) => p.active);
  state.scripts = scripts.data || [];
  state.settings = Object.fromEntries((settings.data || []).map((s) => [s.key, s.value]));
}

async function signedIn(session) {
  state.user = session.user;
  const { data: profile } = await sb.from('profiles').select('*').eq('id', session.user.id).maybeSingle();
  state.profile = profile;
  if (!profile || !profile.active) {
    $app.innerHTML = `<div class="wrap"><h1>Account not active</h1><p class="muted">Ask Nick to turn your account on.</p></div>`;
    $signOut.hidden = false;
    return false;
  }
  await loadReference();
  $signOut.hidden = false;
  $tabs.hidden = false;
  $tabs.querySelectorAll('[data-admin]').forEach((a) => { a.hidden = !isAdmin(); });
  return true;
}

async function boot() {
  const { data: { session } } = await sb.auth.getSession();
  const linkType = (initialHash.match(/type=(\w+)/) || [])[1];
  const linkError = (initialHash.match(/error_description=([^&]+)/) || [])[1];

  sb.auth.onAuthStateChange((event) => {
    if (event === 'PASSWORD_RECOVERY') location.hash = '#/set-password';
    if (event === 'SIGNED_OUT') { state.user = null; state.profile = null; state.run = null; history.replaceState(null, '', '#/login'); renderLogin(); }
  });

  if (!session) {
    renderLogin(linkError ? decodeURIComponent(linkError.replace(/\+/g, ' ')) : '');
    return;
  }
  if (!(await signedIn(session))) return;
  if (linkType === 'invite' || linkType === 'recovery') history.replaceState(null, '', '#/set-password');
  else if (!/^#\/(today|lead|admin)/.test(location.hash)) history.replaceState(null, '', '#/today');
  route();
}

function route() {
  if (!state.profile) return;
  closeSheet();
  const h = location.hash.replace(/^#\/?/, '');
  const [page, arg] = h.split('/');
  $tabs.querySelectorAll('a').forEach((a) => a.classList.toggle('on',
    (page === 'today' && a.dataset.tab === 'today') || (page === 'admin' && a.dataset.tab === arg)));
  window.scrollTo(0, 0);
  if (page === 'lead' && arg) return renderLead(arg);
  if (page === 'set-password') return renderSetPassword();
  if (page === 'admin' && isAdmin() && arg === 'callers') return renderCallers();
  if (page === 'admin' && isAdmin() && arg === 'leads') return renderAdminLeads();
  return renderToday();
}
window.addEventListener('hashchange', route);
$signOut.addEventListener('click', () => sb.auth.signOut());

// ───────────────────────────────────────────── sign in

function renderLogin(message = '') {
  $tabs.hidden = true; $signOut.hidden = true;
  $app.innerHTML = `
    <div class="wrap">
      <h1>Sign in</h1>
      <p class="muted">Caller portal. Invite only: ask Nick for an invite.</p>
      <form id="loginForm" class="card" novalidate>
        <label for="em">Email</label>
        <input id="em" type="email" autocomplete="email" required>
        <label for="pw">Password</label>
        <input id="pw" type="password" autocomplete="current-password" required>
        <p class="err" id="loginErr" ${message ? '' : 'hidden'}>${esc(message)}</p>
        <button class="btn block" style="margin-top:14px">Sign in</button>
        <button type="button" class="link-btn" id="forgot" style="color:var(--navy);margin-top:10px">Forgot password?</button>
      </form>
    </div>`;
  const $err = document.getElementById('loginErr');
  const show = (m) => { $err.textContent = m; $err.hidden = false; };
  document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('.btn'); btn.disabled = true;
    const { data, error } = await sb.auth.signInWithPassword({
      email: document.getElementById('em').value.trim(), password: document.getElementById('pw').value,
    });
    btn.disabled = false;
    if (error) return show(error.message === 'Invalid login credentials' ? 'Wrong email or password.' : error.message);
    if (await signedIn(data.session)) {
      history.replaceState(null, '', '#/today');
      route();
    }
  });
  document.getElementById('forgot').addEventListener('click', async () => {
    const email = document.getElementById('em').value.trim();
    if (!email) return show('Type your email first, then tap "Forgot password?".');
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + '/portal/' });
    if (error) return show(error.message);
    $err.hidden = true; toast('Check your email for a reset link.', 4000);
  });
}

function renderSetPassword() {
  $app.innerHTML = `
    <div class="wrap">
      <h1>Set your password</h1>
      <p class="muted">You'll use it with ${esc(state.user.email)} to sign in.</p>
      <form id="pwForm" class="card">
        <label for="p1">New password (8+ characters)</label>
        <input id="p1" type="password" autocomplete="new-password" minlength="8" required>
        <p class="err" id="pwErr" hidden></p>
        <button class="btn block" style="margin-top:14px">Save password</button>
      </form>
    </div>`;
  document.getElementById('pwForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const p = document.getElementById('p1').value;
    const $e = document.getElementById('pwErr');
    if (p.length < 8) { $e.textContent = 'Use at least 8 characters.'; $e.hidden = false; return; }
    const { error } = await sb.auth.updateUser({ password: p });
    if (error) { $e.textContent = error.message; $e.hidden = false; return; }
    toast('Password saved.');
    location.hash = '#/today';
  });
}

// ───────────────────────────────────────────── today

async function fetchQueue() {
  const { data, error } = await sb.from('leads')
    .select('id,business_name,town,trade,attempts,last_called_at,next_call_at,status')
    .eq('assigned_to', state.user.id).in('status', OPEN_STATUSES)
    .order('next_call_at', { ascending: true, nullsFirst: false }).order('created_at');
  if (error) throw error;
  const now = Date.now();
  const due = (l) => !l.next_call_at || new Date(l.next_call_at) <= now;
  const endOfDay = new Date(startOfTodayISO()).getTime() + 86400000;
  return {
    callbacks: data.filter((l) => ['callback', 'interested'].includes(l.status) && due(l)),
    fresh: data.filter((l) => l.status === 'new' && due(l)),
    retries: data.filter((l) => l.status === 'in_progress' && due(l)),
    later: data.filter((l) => !due(l) && new Date(l.next_call_at) < endOfDay),
  };
}

async function renderToday() {
  $app.innerHTML = '<p class="muted pad">Loading your calls…</p>';
  let q, logs;
  try {
    const [queue, logRes] = await Promise.all([
      fetchQueue(),
      sb.from('call_logs').select('outcome').eq('caller_id', state.user.id).gte('started_at', startOfTodayISO()),
    ]);
    q = queue; logs = logRes.data || [];
  } catch (e) {
    $app.innerHTML = `<div class="wrap"><p class="err">${esc(errText(e))}</p></div>`; return;
  }
  const s = stats(logs);
  const goal = state.profile.daily_goal || 0;
  const pct = goal ? Math.min(100, Math.round((s.dials / goal) * 100)) : 0;
  const order = [...q.callbacks, ...q.fresh, ...q.retries];

  const item = (l, kind) => `
    <li class="${kind === 'due' ? 'due' : ''}"><a href="#/lead/${l.id}">
      <div class="line" style="display:flex;justify-content:space-between;gap:8px">
        <span class="q-name">${esc(l.business_name)}</span>
        ${kind === 'due' || kind === 'later' ? `<span class="q-when">${esc(fmtTime(l.next_call_at))}</span>` : ''}
      </div>
      <div class="q-meta">${esc([l.trade, l.town].filter(Boolean).join(' · ') || '—')}
        · ${l.attempts} ${l.attempts === 1 ? 'try' : 'tries'} · last ${esc(ago(l.last_called_at))}</div>
    </a></li>`;
  const section = (title, list, kind, emptyMsg) => `
    <h2>${title} <span class="badge${kind === 'due' && list.length ? ' due' : ''}">${list.length}</span></h2>
    ${list.length ? `<ul class="queue">${list.map((l) => item(l, kind)).join('')}</ul>` : `<div class="empty">${emptyMsg}</div>`}`;

  $app.innerHTML = `
    <div class="wrap">
      <h1>Today</h1>
      <div class="strip" style="margin-top:12px">
        <div class="stat"><b>${s.dials}</b><span>dials</span></div>
        <div class="stat"><b>${s.pickups}</b><span>pickups</span></div>
        <div class="stat"><b>${s.convos}</b><span>convos</span></div>
        <div class="stat"><b>${s.sales}</b><span>sales</span></div>
      </div>
      <div class="goal">
        <div class="goal-bar" role="progressbar" aria-valuenow="${s.dials}" aria-valuemin="0" aria-valuemax="${goal}"><i style="width:${pct}%"></i></div>
        <div class="goal-label"><span>${s.dials} / ${goal} dials</span><span>${pct}%</span></div>
      </div>
      <button id="startBtn" class="btn ask block" style="margin-top:16px;min-height:56px;font-size:19px" ${order.length ? '' : 'disabled'}>
        ${order.length ? `Start calling · ${order.length} in queue` : 'Queue is empty'}
      </button>
      ${section('Callbacks due now', q.callbacks, 'due', 'No callbacks due.')}
      ${section('New leads', q.fresh, 'new', 'No new leads. Ask Nick for more.')}
      ${section('Retries', q.retries, 'retry', 'No retries due.')}
      ${q.later.length ? section('Later today', q.later, 'later', '') : ''}
    </div>`;
  document.getElementById('startBtn').addEventListener('click', () => {
    state.run = { ids: order.map((l) => l.id), i: 0 };
    location.hash = `#/lead/${state.run.ids[0]}`;
  });
}

// ───────────────────────────────────────────── lead card

async function renderLead(id) {
  $app.innerHTML = '<p class="muted pad">Loading lead…</p>';
  const [{ data: lead, error }, hist] = await Promise.all([
    sb.from('leads').select('*').eq('id', id).maybeSingle(),
    sb.rpc('lead_history', { p_lead_id: id }),
  ]);
  if (error || !lead) {
    $app.innerHTML = `<div class="wrap"><p class="err">${esc(error ? errText(error) : "This lead isn't assigned to you.")}</p><a href="#/today">Back to Today</a></div>`;
    return;
  }
  let bestHour = null;
  if (lead.trade) { const r = await sb.rpc('best_hour_for_trade', { p_trade: lead.trade }); bestHour = r.data; }
  let callers = [];
  if (isAdmin()) {
    const r = await sb.from('profiles').select('id,full_name,active').eq('active', true).order('full_name');
    callers = r.data || [];
  }

  const rec = recommend(lead);
  const warn = callingHoursWarning(lead);
  const number = dial(lead);
  const opener = state.scripts.find((s) => s.kind === 'opener');
  const objections = state.scripts.filter((s) => s.kind === 'objection');
  const smsBody = `Hi ${lead.owner_name || 'there'}, it's ${firstName()} from Pantaz Co. Here's the site I built for ${lead.business_name}: ${lead.demo_url || ''}`;
  const best = bestHour != null
    ? `${hour12(bestHour)}–${hour12((bestHour + 1) % 24)} (best pickup rate for ${lead.trade})`
    : (state.settings.best_time_fallback || '9–11 am or 3–5 pm');
  const inRun = state.run && state.run.ids[state.run.i] === id;
  const history = hist.data || [];

  $app.innerHTML = `
    <section class="lead-head">
      <a href="#/today" class="mono" style="font-size:13px;text-decoration:none">← Today${inRun ? ` · lead ${state.run.i + 1} of ${state.run.ids.length}` : ''}</a>
      <h1 style="margin-top:8px">${esc(lead.business_name)}</h1>
      <div class="sub">${esc([lead.trade, lead.town].filter(Boolean).join(' · '))}
        <span class="badge">${esc(STATUS_LABEL[lead.status] || lead.status)}</span></div>
      <div class="ask-for">Ask for <b>${esc(lead.owner_name || 'the owner (name unknown)')}</b></div>
      ${number ? `
        <a id="callBtn" class="btn ask call-btn" href="tel:${esc(number)}">${ICON.phone} CALL</a>
        <div class="call-num">${esc(lead.phone)}</div>` : '<p class="err">No phone number. Flag it to Nick.</p>'}
      <div class="facts" style="margin-top:10px">
        <dt>Best time</dt><dd>${esc(best)}</dd>
        ${lead.hours ? `<dt>Hours</dt><dd>${esc(lead.hours)}</dd>` : ''}
      </div>
      ${warn ? `<div class="warn">${esc(warn)}</div>` : ''}
    </section>

    <div class="wrap">
      <h2>Why they need a site</h2>
      <div class="card">
        <div class="hook">${esc(lead.pitch_hook || 'No pitch notes yet.')}</div>
        <dl class="facts">
          <dt>Website</dt><dd>${esc(SITE_LABEL[lead.website_status] || 'Unknown')}${lead.website_url ? ` · <a href="${esc(lead.website_url)}" target="_blank" rel="noopener">view</a>` : ''}</dd>
          ${lead.google_rating != null || lead.review_count != null ? `<dt>Google</dt><dd>${lead.google_rating != null ? esc(lead.google_rating) + '★' : ''}${lead.review_count != null ? ` · ${esc(lead.review_count)} reviews` : ''}</dd>` : ''}
          ${lead.listing_url ? `<dt>Listing</dt><dd><a href="${esc(lead.listing_url)}" target="_blank" rel="noopener">Google / Facebook</a></dd>` : ''}
          ${lead.address ? `<dt>Address</dt><dd>${esc(lead.address)}</dd>` : ''}
        </dl>
      </div>

      <h2>Recommended plan</h2>
      ${rec.plan ? `
      <div class="card plan">
        <div class="plan-name">${esc(rec.plan.name)}</div>
        <div class="plan-price">${money(rec.plan.setup_cents)} setup + ${money(rec.plan.monthly_cents)}/mo</div>
        <p style="margin:8px 0 0">${esc(rec.reason || '')}</p>
        <details style="margin-top:10px"><summary class="mono" style="font-size:13px">Other plans</summary>
          ${state.plans.filter((p) => p.id !== rec.plan.id).map((p) => `
            <div class="plan-alt"><span>${esc(p.name)}</span><span class="mono">${money(p.setup_cents)} + ${money(p.monthly_cents)}/mo</span></div>`).join('')}
        </details>
      </div>` : '<div class="empty">No active plans. Nick needs to add one.</div>'}

      <h2>Demo</h2>
      ${lead.demo_url ? `
      <div class="row-btns">
        <a class="btn ghost" href="${esc(lead.demo_url)}" target="_blank" rel="noopener">Open demo</a>
        ${number ? `<a class="btn ghost" href="sms:${esc(number)}?&body=${encodeURIComponent(smsBody)}">Text demo</a>` : ''}
        <button class="btn ghost" id="copyDemo">Copy link</button>
      </div>` : '<div class="empty">No demo built for this business yet.</div>'}

      <h2>Email history</h2>
      <div class="card">${lead.email_sent_at
        ? `Cold email sent <b>${esc(fmtDay(lead.email_sent_at))}</b>${lead.email_subject ? `: “${esc(lead.email_subject)}”` : ''}${lead.email ? `<div class="muted" style="font-size:15px">to ${esc(lead.email)}</div>` : ''}`
        : `No cold email sent yet.${lead.email ? ` <span class="muted">(${esc(lead.email)})</span>` : ''}`}</div>

      <h2>Script</h2>
      <details class="card" ${lead.attempts === 0 ? 'open' : ''}>
        <summary>Opener</summary>
        <div class="script">${esc(opener ? fillScript(opener.body, lead) : 'No opener set.')}</div>
        <div class="chips" role="group" aria-label="Objections">
          ${objections.map((o, i) => `<button type="button" class="chip" data-obj="${i}">${esc(o.title)}</button>`).join('')}
        </div>
        <div class="script" id="objReply" hidden></div>
      </details>

      ${isAdmin() ? `
      <h2>Assigned to</h2>
      <div class="card">
        <select id="assignSel">
          <option value="">Unassigned</option>
          ${callers.map((c) => `<option value="${c.id}" ${c.id === lead.assigned_to ? 'selected' : ''}>${esc(c.full_name)}</option>`).join('')}
        </select>
      </div>` : ''}

      <h2>History</h2>
      <div class="card">${history.length ? `<ul class="history">${history.map((h) => `
        <li><b>${esc(OUTCOME_LABEL[h.outcome] || h.outcome)}</b>${h.not_interested_reason ? ` · ${esc(REASON_LABEL[h.not_interested_reason])}` : ''}
          <div class="muted">${esc(fmtWhen(h.started_at))} · ${esc(h.caller_name)}${h.callback_at ? ` · for ${esc(fmtWhen(h.callback_at))}` : ''}</div>
          ${h.notes ? `<div>${esc(h.notes)}</div>` : ''}</li>`).join('')}</ul>` : '<span class="muted">No calls yet.</span>'}</div>
      <div style="height:80px"></div>
    </div>
    <div class="log-bar"><button id="logBtn" class="btn block" style="min-height:54px;font-size:18px">Log outcome</button></div>`;

  const callBtn = document.getElementById('callBtn');
  if (callBtn) callBtn.addEventListener('click', () => {
    // Don't block the dialer: record the start time in the background.
    sb.rpc('start_call', { p_lead_id: id }).then(({ data }) => { if (data) state.openCall[id] = data; });
    setTimeout(() => openSheet(lead), 800);
  });
  const copy = document.getElementById('copyDemo');
  if (copy) copy.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(lead.demo_url); toast('Demo link copied.'); }
    catch { toast(lead.demo_url, 5000); }
  });
  document.querySelectorAll('[data-obj]').forEach((b) => b.addEventListener('click', () => {
    const reply = document.getElementById('objReply');
    const wasOn = b.classList.contains('on');
    document.querySelectorAll('[data-obj]').forEach((x) => x.classList.remove('on'));
    if (wasOn) { reply.hidden = true; return; }
    b.classList.add('on');
    reply.textContent = fillScript(objections[Number(b.dataset.obj)].body, lead);
    reply.hidden = false;
  }));
  const assign = document.getElementById('assignSel');
  if (assign) assign.addEventListener('change', async () => {
    const { error: e } = await sb.from('leads').update({ assigned_to: assign.value || null }).eq('id', id);
    if (e) { toast(errText(e), 4000); assign.value = lead.assigned_to || ''; return; }
    lead.assigned_to = assign.value || null;
    toast('Reassigned.');
  });
  document.getElementById('logBtn').addEventListener('click', () => openSheet(lead));
}

// ───────────────────────────────────────────── outcome sheet

function closeSheet() { $sheet.hidden = true; $sheet.innerHTML = ''; }

function openSheet(lead) {
  if (!$sheet.hidden) return;
  const plans = state.plans;
  const rec = recommend(lead).plan || plans[0];
  $sheet.innerHTML = `
    <div class="sheet-body">
      <div class="sheet-head">
        <h3 id="sheetTitle" style="font-size:20px">How did it go?</h3>
        <button class="link-btn" id="sheetClose" style="color:var(--navy)">Close</button>
      </div>
      <div class="muted" style="margin-bottom:10px">${esc(lead.business_name)}</div>
      <div class="outcomes">
        ${OUTCOMES.map(([k, v]) => `<button type="button" data-out="${k}">${esc(v)}</button>`).join('')}
      </div>
      <form id="outForm" novalidate>
        <div id="extra"></div>
        <label for="notes">Notes (optional)</label>
        <textarea id="notes" maxlength="2000"></textarea>
        <p class="err" id="outErr" hidden></p>
        <button class="btn block" id="saveOut" style="margin-top:12px;min-height:52px" disabled>Pick an outcome</button>
      </form>
    </div>`;
  $sheet.hidden = false;

  let outcome = null; let reason = null; let pay = null;
  const $extra = document.getElementById('extra');
  const $save = document.getElementById('saveOut');
  const $err = document.getElementById('outErr');
  const dt = (lbl, req) => `<label for="when">${lbl}${req ? '' : ' (optional)'}</label><input id="when" type="datetime-local" ${req ? 'required' : ''}>`;

  const extras = {
    gatekeeper: () => dt('When is the owner in?', false),
    callback: () => dt('Call back at', true),
    meeting: () => dt('Zoom date and time', true),
    not_interested: () => `<label>Reason</label><div class="chips" id="reasons">${REASONS.map(([k, v]) =>
      `<button type="button" class="chip" data-reason="${k}">${esc(v)}</button>`).join('')}</div>
      <label style="display:flex;gap:8px;align-items:center;font-weight:400"><input type="checkbox" id="noReoffer" style="width:auto">
        Don't re-offer in 6 months</label>`,
    interested: () => `<label for="contact">Confirm their email or phone for the demo</label>
      <input id="contact" value="${esc(lead.email || lead.phone || '')}" required>`,
    wrong_number: () => '<p class="muted">The lead leaves your queue and goes to Nick to fix.</p>',
    dnc: () => '<p class="warn">This number goes on the do-not-call list permanently. It can never be assigned again.</p>',
    sold: () => `<label for="plan">Plan</label>
      <select id="plan">${plans.map((p) => `<option value="${p.id}" ${rec && p.id === rec.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>
      <div class="inline">
        <div><label for="setup">Setup ($)</label><input id="setup" inputmode="decimal" value="${rec ? rec.setup_cents / 100 : ''}"></div>
        <div><label for="monthly">Monthly ($)</label><input id="monthly" inputmode="decimal" value="${rec ? rec.monthly_cents / 100 : ''}"></div>
      </div>
      <label>Payment method</label>
      <div class="chips" id="pays"><button type="button" class="chip" data-pay="stripe">Stripe link</button>
        <button type="button" class="chip" data-pay="etransfer">E-transfer</button></div>`,
  };

  $sheet.querySelectorAll('[data-out]').forEach((b) => b.addEventListener('click', () => {
    outcome = b.dataset.out; reason = null; pay = null; $err.hidden = true;
    $sheet.querySelectorAll('[data-out]').forEach((x) => x.classList.toggle('on', x === b));
    $extra.innerHTML = extras[outcome] ? extras[outcome]() : '';
    $save.disabled = false;
    $save.textContent = outcome === 'sold' ? 'Log the sale' : `Save: ${OUTCOME_LABEL[outcome]}`;
    $extra.querySelectorAll('[data-reason]').forEach((c) => c.addEventListener('click', () => {
      reason = c.dataset.reason;
      $extra.querySelectorAll('[data-reason]').forEach((x) => x.classList.toggle('on', x === c));
    }));
    $extra.querySelectorAll('[data-pay]').forEach((c) => c.addEventListener('click', () => {
      pay = c.dataset.pay;
      $extra.querySelectorAll('[data-pay]').forEach((x) => x.classList.toggle('on', x === c));
    }));
    const planSel = document.getElementById('plan');
    if (planSel) planSel.addEventListener('change', () => {
      const p = plans.find((x) => x.id === Number(planSel.value));
      document.getElementById('setup').value = p.setup_cents / 100;
      document.getElementById('monthly').value = p.monthly_cents / 100;
    });
    $save.scrollIntoView({ block: 'nearest' });
  }));
  document.getElementById('sheetClose').addEventListener('click', closeSheet);
  $sheet.addEventListener('click', (e) => { if (e.target === $sheet) closeSheet(); });

  document.getElementById('outForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fail = (m) => { $err.textContent = m; $err.hidden = false; };
    if (!outcome) return fail('Pick an outcome.');
    const whenEl = document.getElementById('when');
    const when = whenEl && whenEl.value ? new Date(whenEl.value).toISOString() : null;
    const args = { p_lead_id: lead.id, p_outcome: outcome, p_notes: document.getElementById('notes').value || null,
                   p_call_id: state.openCall[lead.id] || null };
    if (['callback', 'meeting'].includes(outcome) && !when) return fail('Pick a date and time.');
    if (when) args.p_callback_at = when;
    if (outcome === 'not_interested') {
      if (!reason) return fail('Pick a reason.');
      args.p_not_interested_reason = reason;
      args.p_do_not_reoffer = document.getElementById('noReoffer').checked;
    }
    if (outcome === 'interested') {
      const c = document.getElementById('contact').value.trim();
      if (!c) return fail('Confirm their email or phone number.');
      args.p_contact = c;
    }
    if (outcome === 'sold') {
      const setup = Math.round(parseFloat(document.getElementById('setup').value) * 100);
      const monthly = Math.round(parseFloat(document.getElementById('monthly').value) * 100);
      if (!(setup >= 0) || !(monthly >= 0)) return fail('Enter the setup and monthly amounts.');
      if (!pay) return fail('Pick the payment method.');
      Object.assign(args, { p_plan_id: Number(document.getElementById('plan').value), p_setup_cents: setup,
                            p_monthly_cents: monthly, p_payment_method: pay });
    }
    if (outcome === 'dnc' && !confirm('Add this number to the do-not-call list permanently?')) return;

    $save.disabled = true; $save.textContent = 'Saving…';
    const { data, error } = await sb.rpc('log_call', args);
    if (error) {
      $save.disabled = false; $save.textContent = 'Try again';
      return fail(navigator.onLine ? errText(error) : "You're offline. Your outcome wasn't saved: try again when you have signal.");
    }
    delete state.openCall[lead.id];
    closeSheet();
    if (outcome === 'sold') return renderSold(lead, data);
    toast(data.next_call_at ? `Saved. Next call ${fmtWhen(data.next_call_at)}.` : 'Saved.');
    nextLead(lead.id);
  });
}

function nextLead(doneId) {
  const run = state.run;
  if (run && run.ids[run.i] === doneId) {
    run.i += 1;
    if (run.i < run.ids.length) { location.hash = `#/lead/${run.ids[run.i]}`; return; }
    state.run = null;
    toast('Queue done. Nice work.', 3500);
    location.hash = '#/today';
    return;
  }
  if (location.hash === '#/today') route(); else location.hash = '#/today';
}

function renderSold(lead) {
  $app.innerHTML = `
    <div class="celebrate">
      <div class="big" aria-hidden="true">🎉</div>
      <h1>Sold: ${esc(lead.business_name)}</h1>
      <p class="muted">Logged for Nick. Send the payment link or e-transfer details now while they're keen.</p>
      <button class="btn block" id="afterSold" style="margin-top:18px;min-height:54px">
        ${state.run && state.run.i + 1 < state.run.ids.length ? 'Next lead' : 'Back to Today'}</button>
    </div>`;
  document.getElementById('afterSold').addEventListener('click', () => nextLead(lead.id));
}

// ───────────────────────────────────────────── admin: leads (Phase 1: view + assign)

async function renderAdminLeads() {
  $app.innerHTML = '<p class="muted pad">Loading leads…</p>';
  const filter = sessionStorage.getItem('leadFilter') || 'open';
  const [{ data: leads, error }, { data: callers }] = await Promise.all([
    sb.from('leads').select('id,business_name,town,trade,status,assigned_to,phone').order('business_name'),
    sb.from('profiles').select('id,full_name,active').order('full_name'),
  ]);
  if (error) { $app.innerHTML = `<div class="wrap"><p class="err">${esc(errText(error))}</p></div>`; return; }
  const shown = leads.filter((l) => filter === 'all' || (filter === 'open' ? OPEN_STATUSES.includes(l.status)
    : filter === 'unassigned' ? !l.assigned_to : l.status === filter));
  const active = (callers || []).filter((c) => c.active);
  $app.innerHTML = `
    <div class="wrap">
      <h1>Leads</h1>
      <p class="muted">CSV import, bulk assign and editing arrive in Phase 2.</p>
      <label for="lf">Show</label>
      <select id="lf">
        ${[['open', 'Open (in a queue)'], ['unassigned', 'Unassigned'], ['wrong_number', 'Wrong numbers to fix'], ['all', 'All']]
          .map(([k, v]) => `<option value="${k}" ${k === filter ? 'selected' : ''}>${v}</option>`).join('')}
      </select>
      <h2>${shown.length} leads</h2>
      <ul class="list">${shown.map((l) => `
        <li><div class="line"><a href="#/lead/${l.id}"><b>${esc(l.business_name)}</b></a><span class="badge">${esc(STATUS_LABEL[l.status])}</span></div>
          <div class="muted" style="font-size:14px">${esc([l.trade, l.town, l.phone].filter(Boolean).join(' · '))}</div>
          <select data-assign="${l.id}" style="margin-top:8px" aria-label="Assign ${esc(l.business_name)}">
            <option value="">Unassigned</option>
            ${active.map((c) => `<option value="${c.id}" ${c.id === l.assigned_to ? 'selected' : ''}>${esc(c.full_name)}</option>`).join('')}
          </select></li>`).join('') || '<div class="empty">Nothing here.</div>'}</ul>
    </div>`;
  document.getElementById('lf').addEventListener('change', (e) => { sessionStorage.setItem('leadFilter', e.target.value); renderAdminLeads(); });
  document.querySelectorAll('[data-assign]').forEach((sel) => {
    const before = sel.value;
    sel.addEventListener('change', async () => {
      const { error: e } = await sb.from('leads').update({ assigned_to: sel.value || null }).eq('id', sel.dataset.assign);
      if (e) { toast(errText(e), 4000); sel.value = before; } else toast('Assigned.');
    });
  });
}

// ───────────────────────────────────────────── admin: callers

async function renderCallers() {
  $app.innerHTML = '<p class="muted pad">Loading callers…</p>';
  const { data: people, error } = await sb.from('profiles').select('*').order('created_at');
  if (error) { $app.innerHTML = `<div class="wrap"><p class="err">${esc(errText(error))}</p></div>`; return; }
  $app.innerHTML = `
    <div class="wrap">
      <h1>Callers</h1>
      <h2>Invite a caller</h2>
      <form id="inviteForm" class="card">
        <label for="iname">Name</label><input id="iname" required maxlength="100" autocomplete="off">
        <label for="iemail">Email</label><input id="iemail" type="email" required autocomplete="off">
        <label for="igoal">Daily dial goal</label><input id="igoal" type="number" min="0" max="500" value="40">
        <p class="err" id="invErr" hidden></p>
        <button class="btn block" style="margin-top:12px">Send invite</button>
      </form>
      <h2>Team</h2>
      <ul class="list">${people.map((p) => `
        <li data-id="${p.id}">
          <div class="line"><b>${esc(p.full_name || p.email)}</b><span class="badge">${p.active ? esc(p.role) : 'inactive'}</span></div>
          <div class="muted" style="font-size:14px">${esc(p.email || '')}</div>
          <div class="inline">
            <div><label>Role</label><select data-f="role" ${p.id === state.user.id ? 'disabled' : ''}>
              <option value="caller" ${p.role === 'caller' ? 'selected' : ''}>Caller</option>
              <option value="admin" ${p.role === 'admin' ? 'selected' : ''}>Admin</option></select></div>
            <div><label>Daily goal</label><input data-f="daily_goal" type="number" min="0" max="500" value="${p.daily_goal}"></div>
          </div>
          <label style="display:flex;gap:8px;align-items:center;font-weight:400">
            <input type="checkbox" data-f="active" style="width:auto" ${p.active ? 'checked' : ''} ${p.id === state.user.id ? 'disabled' : ''}>
            Active (unticking returns their open leads to the pool)</label>
          <button class="btn ghost block" data-save style="margin-top:8px;min-height:42px">Save</button>
        </li>`).join('')}</ul>
    </div>`;

  document.getElementById('inviteForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const $e = document.getElementById('invErr'); $e.hidden = true;
    const btn = e.target.querySelector('.btn'); btn.disabled = true; btn.textContent = 'Sending…';
    const { data: { session } } = await sb.auth.getSession();
    try {
      const res = await fetch('/api/invite-caller', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({
          full_name: document.getElementById('iname').value.trim(),
          email: document.getElementById('iemail').value.trim(),
          daily_goal: Number(document.getElementById('igoal').value) || 40,
        }),
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(out.error || `Invite failed (${res.status})`);
      toast(`Invite sent to ${out.email}.`, 3500);
      renderCallers();
    } catch (err) {
      $e.textContent = errText(err); $e.hidden = false;
      btn.disabled = false; btn.textContent = 'Send invite';
    }
  });

  document.querySelectorAll('[data-save]').forEach((b) => b.addEventListener('click', async () => {
    const li = b.closest('li');
    const val = (f) => li.querySelector(`[data-f="${f}"]`);
    const patch = { role: val('role').value, daily_goal: Number(val('daily_goal').value) || 0, active: val('active').checked };
    const { error: e } = await sb.from('profiles').update(patch).eq('id', li.dataset.id);
    if (e) return toast(errText(e), 4000);
    toast('Saved.');
    renderCallers();
  }));
}

boot().catch((e) => { $app.innerHTML = `<div class="wrap"><p class="err">${esc(errText(e))}</p></div>`; });
})();
