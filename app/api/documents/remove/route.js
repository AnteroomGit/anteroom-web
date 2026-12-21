import { rateLimit, clientIp, tooMany } from '../../../../lib/rateLimit';
import { db, signedInUser, isUuid, reply } from '../../../../lib/documentServer';

// Lets a director take a file back off an appointment.
//
// The file itself was never kept, so this removes the summary of its figures.
// If the briefing the practitioner sees was built using this file, the
// briefing goes too: it would otherwise keep showing figures from a file the
// director has withdrawn. The page then builds a fresh one if enough is left.
export async function POST(request) {
  const limited = rateLimit(`documents-remove:ip:${clientIp(request)}`, { limit: 120, windowMs: 60 * 60 * 1000 });
  if (!limited.ok) return tooMany(limited.retryAfter);

  const asked = await signedInUser(request);
  if (asked.response) return asked.response;
  const { user } = asked;

  let body;
  try {
    body = await request.json();
  } catch {
    return reply('Something was missing from that request.', 400);
  }
  const documentId = body && body.documentId;
  if (!isUuid(documentId)) return reply('We could not find that file.', 404);

  try {
    const { data: doc, error: findError } = await db()
      .from('appointment_documents')
      .select('id, appointment_id, client_id')
      .eq('id', documentId)
      .maybeSingle();
    if (findError) throw findError;
    // Someone else's file gets the same answer as one that does not exist.
    if (!doc || doc.client_id !== user.id) return reply('We could not find that file.', 404);

    const { error: deleteError } = await db().from('appointment_documents').delete().eq('id', doc.id);
    if (deleteError) throw deleteError;

    let briefingRemoved = false;
    const { data: appointment, error: appointmentError } = await db()
      .from('appointments')
      .select('id, financial_report')
      .eq('id', doc.appointment_id)
      .maybeSingle();
    if (appointmentError) throw appointmentError;

    const report = appointment && appointment.financial_report;
    if (report && report.source === 'upload' && Array.isArray(report.doc_ids) && report.doc_ids.includes(doc.id)) {
      const { error: clearError } = await db()
        .from('appointments')
        .update({ financial_report: null, financial_report_generated_at: null })
        .eq('id', doc.appointment_id);
      if (clearError) throw clearError;
      briefingRemoved = true;
    }

    return Response.json({ ok: true, briefingRemoved });
  } catch (err) {
    console.error('documents/remove error:', err);
    return reply('We could not remove that file just now. Please try again.', 500);
  }
}
