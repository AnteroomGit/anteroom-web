import { db, requireAdmin, isUuid } from '../../../../lib/adminAuth';
import { cleanProfileFields } from '../../../../lib/admin';

// The admin page's list and save. Every handler asks requireAdmin first.

// Never cached: the list must be the live one, for the person asking.
export const dynamic = 'force-dynamic';

const COLUMNS = 'id, created_at, name, firm, practitioner_type, registration_number, verified, bio, suburb, lat, lng, tags, specialties, avatar_url, phone, contact_preference';

export async function GET(request) {
  const gate = await requireAdmin(request);
  if (gate.response) return gate.response;

  const { data, error } = await db()
    .from('practitioners')
    .select(COLUMNS)
    .order('created_at', { ascending: false });
  if (error) {
    console.error('Admin: could not list practitioners:', error);
    return Response.json({ error: 'Could not load the practitioners.' }, { status: 500 });
  }

  // Email addresses live in the login records, not in the practitioners table.
  // Without them the list still works, it just cannot show whose login is whose.
  const emails = new Map();
  try {
    const { data: listed } = await db().auth.admin.listUsers({ page: 1, perPage: 1000 });
    for (const u of (listed && listed.users) || []) emails.set(u.id, u.email);
  } catch (err) {
    console.error('Admin: could not look up emails:', err);
  }

  return Response.json({
    practitioners: (data || []).map((p) => ({ ...p, email: emails.get(p.id) || null })),
  });
}

export async function PATCH(request) {
  const gate = await requireAdmin(request);
  if (gate.response) return gate.response;

  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'That request could not be read.' }, { status: 400 });
  }
  if (!isUuid(body && body.id)) {
    return Response.json({ error: 'Missing practitioner id.' }, { status: 400 });
  }

  const { fields, problems } = cleanProfileFields(body.fields);
  if (problems.length) return Response.json({ error: problems.join(' ') }, { status: 400 });
  if (Object.keys(fields).length === 0) {
    return Response.json({ error: 'Nothing to change.' }, { status: 400 });
  }

  const { data, error } = await db()
    .from('practitioners')
    .update(fields)
    .eq('id', body.id)
    .select(COLUMNS)
    .maybeSingle();
  if (error) {
    console.error('Admin: could not save a practitioner:', error);
    return Response.json({ error: 'Could not save that.' }, { status: 500 });
  }
  if (!data) return Response.json({ error: 'No practitioner with that id.' }, { status: 404 });

  return Response.json({ practitioner: data });
}
