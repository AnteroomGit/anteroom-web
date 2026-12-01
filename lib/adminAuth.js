import { createClient } from '@supabase/supabase-js';
import { rateLimit, clientIp, tooMany } from './rateLimit';
import { isAdminEmail } from './admin';

// The service role client the admin routes use. It bypasses every row level
// security rule, which is the point (an admin edits other people's rows) and
// also why nothing here runs before requireAdmin has said yes. Created on
// first use rather than when the file loads, so a missing setting cannot
// break the build.
let admin;
export function db() {
  if (!admin) {
    admin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.SUPABASE_SERVICE_ROLE_KEY,
      { auth: { persistSession: false, autoRefreshToken: false } }
    );
  }
  return admin;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (value) => UUID.test(String(value || ''));

// Every admin route starts here, before it reads anything else.
//
// The caller proves who they are with their login token (sent as
// "Authorization: Bearer <token>"). The token is checked with Supabase, and the
// email on that login must be confirmed and listed in ADMIN_EMAILS. If either
// is not true the route stops. An empty or missing ADMIN_EMAILS means nobody
// gets in.
//
// Returns { user } for an admin, or { response } for the route to return as is.
export async function requireAdmin(request) {
  const limited = rateLimit(`admin:ip:${clientIp(request)}`, { limit: 300, windowMs: 60 * 60 * 1000 });
  if (!limited.ok) return { response: tooMany(limited.retryAfter) };

  const header = request.headers.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) return { response: Response.json({ error: 'Sign in first.' }, { status: 401 }) };

  const { data, error } = await db().auth.getUser(token);
  const user = data && data.user;
  if (error || !user) return { response: Response.json({ error: 'Sign in first.' }, { status: 401 }) };

  if (!user.email || !user.email_confirmed_at || !isAdminEmail(user.email, process.env.ADMIN_EMAILS)) {
    // The caller's own email is echoed back so the admin page can say which
    // login is not allowed. It is never anyone else's.
    return { response: Response.json({ error: 'This login is not an admin.', email: user.email || null }, { status: 403 }) };
  }
  return { user };
}
