import { rateLimit, clientIp, tooMany } from '../../../../lib/rateLimit';
import { db, whoAndWhat, reply, DOCUMENT_COLUMNS } from '../../../../lib/documentServer';
import { writeBriefing, AiError } from '../../../../lib/documentAi';
import {
  checklistState, briefingDocs, briefingIsCurrent, briefingMaterial, briefingFooter, plainText,
} from '../../../../lib/documents';

export const maxDuration = 60;

// Writes the briefing a practitioner reads before the call, from the files the
// director has added so far, and saves it on the appointment.
//
// Either side of the appointment may ask for it:
//   * the director's page asks once every must have is in (and when they say
//     they have added everything they can find), and
//   * the practitioner can ask at any time, from whatever is there so far.
//
// If nothing has changed since the last briefing, the saved one is returned
// and nothing is spent. Only the practitioner can force a fresh one.
//
// The AI writes the body. The page itself adds the lines about what the
// briefing was built from and what is missing (see briefingFooter), so a gap
// can never be smoothed over by the AI.
export async function POST(request) {
  const byIp = rateLimit(`documents-briefing:ip:${clientIp(request)}`, { limit: 40, windowMs: 60 * 60 * 1000 });
  if (!byIp.ok) return tooMany(byIp.retryAfter);

  let body;
  try {
    body = await request.json();
  } catch {
    return reply('Something was missing from that request.', 400);
  }

  const who = await whoAndWhat(request, body && body.appointmentId);
  if (who.response) return who.response;
  const { user, appointment, role } = who;

  const byUser = rateLimit(`documents-briefing:user:${user.id}`, { limit: 15, windowMs: 60 * 60 * 1000 });
  if (!byUser.ok) return tooMany(byUser.retryAfter);
  const byAppointment = rateLimit(`documents-briefing:appointment:${appointment.id}`, { limit: 10, windowMs: 60 * 60 * 1000 });
  if (!byAppointment.ok) return tooMany(byAppointment.retryAfter);

  try {
    const { data: docs, error: listError } = await db()
      .from('appointment_documents')
      .select(DOCUMENT_COLUMNS)
      .eq('appointment_id', appointment.id)
      .order('created_at', { ascending: true });
    if (listError) throw listError;

    const usable = briefingDocs(docs || []);
    if (!usable.length) {
      return reply('There is nothing to build a briefing from yet. Add a file first.', 400);
    }

    const force = role === 'practitioner' && body.force === true;
    const saved = appointment.financial_report;
    if (!force && saved && saved.source === 'upload' && briefingIsCurrent(saved, docs)) {
      return Response.json({ text: saved.text, built_at: saved.built_at, partial: !!saved.partial, reused: true });
    }

    let text;
    try {
      text = await writeBriefing({
        material: briefingMaterial(docs),
        noticeType: appointment.notice_type,
        noticeDate: appointment.notice_date,
        today: new Date().toISOString().slice(0, 10),
      });
    } catch (err) {
      if (err instanceof AiError && err.retryable) {
        console.error('documents/briefing: writer busy:', err.status, err.message);
        return reply('We could not write the briefing just now. Please try again in a minute.', 503);
      }
      console.error('documents/briefing: writer failed:', err && err.name, err && err.status, err && err.message);
      return reply('Something went wrong writing the briefing. Please try again.', 500);
    }

    const state = checklistState(docs);
    const builtAt = new Date().toISOString();
    const report = {
      text: `${plainText(text).trim()}\n\n${briefingFooter(docs)}`.trim(),
      source: 'upload',
      doc_ids: usable.map((d) => d.id),
      built_at: builtAt,
      // True when it was built before every must have was in.
      partial: !state.complete,
      built_by: role,
    };

    const { error: saveError } = await db()
      .from('appointments')
      .update({ financial_report: report, financial_report_generated_at: builtAt })
      .eq('id', appointment.id);
    if (saveError) throw saveError;

    return Response.json({ text: report.text, built_at: builtAt, partial: report.partial, reused: false });
  } catch (err) {
    console.error('documents/briefing error:', err);
    return reply('Something went wrong building the briefing. Please try again.', 500);
  }
}
