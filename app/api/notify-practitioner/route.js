import { createClient } from '@supabase/supabase-js';
import { rateLimit, clientIp, tooMany } from '../../../lib/rateLimit';
import { sendEmail } from '../../../lib/email';
import { SITE_URL, CONTACT_EMAIL } from '../../../lib/site';
import { practitionerEmail, ownerEmail } from '../../../lib/requestAlert';

// Emails a practitioner when a director has just asked to speak with them,
// and sends Jack a short copy so he can watch the first requests arrive.
//
// Uses the service role because a practitioner's email address lives in
// Supabase's login records, which no browser can read. Created on first use
// rather than when the file loads, so a missing setting cannot break the build.
let admin;
function db() {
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

// What this route trusts, honestly.
//
// It does not take anyone's word for which request to announce. The caller
// proves who they are with their login token, and the route then looks for
// that person's own newest request to that practitioner, made in the last
// fifteen minutes. So it can only ever announce a request the caller really
// made, and only just after they made it.
//
// Announcing the same request twice is held off by a memory of recent ones
// kept in this server instance, plus the rate limits below. Like every
// limiter in lib/rateLimit.js that is best effort, which is fine here: the
// worst case is a repeat email about a real request.
//
// The email carries no personal details about the director (see
// lib/requestAlert.js), and any failure here is invisible to the director.
const announced = new Map();
const ANNOUNCED_FOR_MS = 60 * 60 * 1000;

function alreadyAnnounced(id) {
  const now = Date.now();
  for (const [key, at] of announced) {
    if (now - at > ANNOUNCED_FOR_MS) announced.delete(key);
  }
  if (announced.has(id)) return true;
  announced.set(id, now);
  return false;
}

export async function POST(request) {
  const limited = rateLimit(`notify-practitioner:ip:${clientIp(request)}`, { limit: 20, windowMs: 60 * 60 * 1000 });
  if (!limited.ok) return tooMany(limited.retryAfter);

  try {
    const { practitionerId, accessToken } = await request.json();
    if (!UUID.test(practitionerId || '') || typeof accessToken !== 'string' || !accessToken) {
      return Response.json({ error: 'Missing practitionerId or accessToken' }, { status: 400 });
    }

    const { data: userData, error: userError } = await db().auth.getUser(accessToken);
    const user = userData?.user;
    if (userError || !user) {
      return Response.json({ sent: false, reason: 'not-signed-in' }, { status: 401 });
    }

    const perUser = rateLimit(`notify-practitioner:user:${user.id}`, { limit: 5, windowMs: 60 * 60 * 1000 });
    if (!perUser.ok) return tooMany(perUser.retryAfter);

    const since = new Date(Date.now() - 15 * 60 * 1000).toISOString();
    const { data: recent, error: recentError } = await db()
      .from('appointments')
      .select('id, appointment_date, slot_time')
      .eq('client_id', user.id)
      .eq('practitioner_id', practitionerId)
      .gte('created_at', since)
      .order('created_at', { ascending: false })
      .limit(1);
    if (recentError) throw recentError;

    const appointment = recent?.[0];
    if (!appointment) return Response.json({ sent: false, reason: 'no-recent-request' });
    if (alreadyAnnounced(appointment.id)) return Response.json({ sent: false, reason: 'already-sent' });

    const [practitionerResult, authResult] = await Promise.all([
      db().from('practitioners').select('name').eq('id', practitionerId).maybeSingle(),
      db().auth.admin.getUserById(practitionerId),
    ]);
    const practitionerName = practitionerResult?.data?.name || '';
    const to = authResult?.data?.user?.email;

    let practitionerEmailed = false;
    if (to) {
      const mail = practitionerEmail({
        name: practitionerName,
        date: appointment.appointment_date,
        slot: appointment.slot_time,
        siteUrl: SITE_URL,
      });
      const result = await sendEmail({ to, subject: mail.subject, text: mail.text, replyTo: CONTACT_EMAIL });
      practitionerEmailed = !!result.sent;
    }

    const copy = ownerEmail({
      practitionerName,
      date: appointment.appointment_date,
      slot: appointment.slot_time,
      practitionerEmailed,
    });
    await sendEmail({
      to: process.env.CONTACT_NOTIFY_TO || CONTACT_EMAIL,
      subject: copy.subject,
      text: copy.text,
    });

    return Response.json({ sent: practitionerEmailed });
  } catch (err) {
    // Fails safe: the request itself was saved before this was ever called.
    console.error('notify-practitioner error:', err);
    return Response.json({ sent: false, reason: 'error' });
  }
}
