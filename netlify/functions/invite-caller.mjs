// POST /api/invite-caller  { email, full_name, daily_goal }
// Admin-only. Sends a Supabase invite email and sets up the caller's profile.
// Needs Netlify env vars SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (secret,
// never in front-end code). No npm dependencies: plain fetch to Supabase.

const json = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function serviceHeaders(key) {
  // New-style secret keys (sb_secret_...) go only in `apikey`; legacy
  // service_role JWTs also need the Authorization header.
  return key.startsWith('sb_secret_') ? { apikey: key } : { apikey: key, Authorization: `Bearer ${key}` };
}

export default async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'POST only' });

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return json(500, { error: 'Invite service is not configured yet (missing Netlify env vars).' });
  const svc = serviceHeaders(key);

  // 1. Who is asking? Verify their Supabase session token.
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return json(401, { error: 'Sign in again.' });
  const userRes = await fetch(`${url}/auth/v1/user`, { headers: { apikey: key, Authorization: `Bearer ${token}` } });
  if (!userRes.ok) return json(401, { error: 'Sign in again.' });
  const user = await userRes.json();

  // 2. Only an active admin may invite.
  const profRes = await fetch(`${url}/rest/v1/profiles?id=eq.${encodeURIComponent(user.id)}&select=role,active`, { headers: svc });
  const [me] = profRes.ok ? await profRes.json() : [];
  if (!me || me.role !== 'admin' || !me.active) return json(403, { error: 'Only an admin can invite callers.' });

  // 3. Validate input.
  let body;
  try { body = await req.json(); } catch { return json(400, { error: 'Bad request.' }); }
  const email = String(body.email || '').trim().toLowerCase();
  const fullName = String(body.full_name || '').trim().slice(0, 100);
  const goal = Math.max(0, Math.min(500, parseInt(body.daily_goal, 10) || 40));
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json(400, { error: 'Enter a valid email.' });
  if (!fullName) return json(400, { error: 'Enter their name.' });

  // 4. Send the invite. The link lands back on this site's /portal/.
  const origin = new URL(req.url).origin;
  const invRes = await fetch(`${url}/auth/v1/invite?redirect_to=${encodeURIComponent(origin + '/portal/')}`, {
    method: 'POST',
    headers: { ...svc, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, data: { full_name: fullName } }),
  });
  const inv = await invRes.json().catch(() => ({}));
  if (!invRes.ok) {
    const msg = inv.msg || inv.message || inv.error_description || 'Invite failed.';
    return json(invRes.status === 422 ? 409 : 502, { error: /already/i.test(msg) ? 'That email already has an account.' : msg });
  }

  // 5. The database trigger created the profile (role caller); set name + goal.
  await fetch(`${url}/rest/v1/profiles?id=eq.${encodeURIComponent(inv.id)}`, {
    method: 'PATCH',
    headers: { ...svc, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
    body: JSON.stringify({ full_name: fullName, daily_goal: goal }),
  });

  return json(200, { ok: true, id: inv.id, email });
};

export const config = { path: '/api/invite-caller' };
