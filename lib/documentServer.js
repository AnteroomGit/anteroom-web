import { createClient } from '@supabase/supabase-js';

// What the three document routes (upload, remove, briefing) have in common:
// who is asking, and which appointment they mean.
//
// The caller proves who they are with their login token, sent as
// "Authorization: Bearer <token>". Nothing here trusts an id the browser
// supplies: the appointment is read as that person (so the database's own
// row level security decides whether they can see it), and the code then
// checks which side of the appointment they are on.

// The service role client. It bypasses row level security, which is what lets
// these routes write to appointment_documents (browsers cannot), and why
// nothing uses it before the caller has been checked. Created on first use
// rather than when the file loads, so a missing setting cannot break the build.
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

export const reply = (error, status) => Response.json({ error }, { status });

export function bearerToken(request) {
  const header = request.headers.get('authorization') || '';
  return header.startsWith('Bearer ') ? header.slice(7).trim() : '';
}

// Who is asking? Returns { user, token } or { response } for the route to return.
export async function signedInUser(request) {
  const token = bearerToken(request);
  if (!token) return { response: reply('Please sign in first.', 401) };
  const { data, error } = await db().auth.getUser(token);
  const user = data && data.user;
  if (error || !user) return { response: reply('Please sign in first.', 401) };
  return { user, token };
}

// Who is asking, and what is the appointment? `role` is 'director' (the person
// who booked) or 'practitioner' (the one they booked with). Anyone else gets
// the same "not found" as an appointment that does not exist, so the answer
// never confirms that someone else's appointment is real.
export async function whoAndWhat(request, appointmentId) {
  const asked = await signedInUser(request);
  if (asked.response) return asked;
  const { user, token } = asked;

  const notFound = { response: reply('We could not find that appointment.', 404) };
  if (!isUuid(appointmentId)) return notFound;

  const asUser = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    }
  );
  const { data: appointment } = await asUser
    .from('appointments')
    .select('id, client_id, practitioner_id, notice_type, notice_date, financial_report, financial_report_generated_at')
    .eq('id', appointmentId)
    .maybeSingle();
  if (!appointment) return notFound;

  const role = appointment.client_id === user.id
    ? 'director'
    : appointment.practitioner_id === user.id ? 'practitioner' : null;
  if (!role) return notFound;

  return { user, appointment, role };
}

// The part of a saved document that is safe to send back to the browser. The
// digest (the figures the AI read) is left out: the director does not need it
// on screen, and the practitioner reads it as the briefing.
export function publicDocument(row) {
  return {
    id: row.id,
    created_at: row.created_at,
    status: row.status,
    detected_type: row.detected_type,
    item_key: row.item_key,
    file_name: row.file_name,
    entity_name: row.entity_name,
    period_start: row.period_start,
    period_end: row.period_end,
    as_at: row.as_at,
    note: row.note,
    issues: row.issues,
  };
}

// Every column the routes need to judge where an appointment's files stand.
export const DOCUMENT_COLUMNS = 'id, created_at, appointment_id, client_id, status, detected_type, item_key, file_name, file_sha256, entity_name, period_start, period_end, as_at, note, issues, digest';
