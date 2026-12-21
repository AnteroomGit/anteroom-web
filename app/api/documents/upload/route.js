import { createHash } from 'crypto';
import { rateLimit, clientIp, tooMany } from '../../../../lib/rateLimit';
import { db, whoAndWhat, reply, publicDocument, DOCUMENT_COLUMNS } from '../../../../lib/documentServer';
import { readDocument, AiError } from '../../../../lib/documentAi';
import {
  DOCUMENT_TYPES, MAX_FILE_BYTES, MAX_FILES_PER_APPOINTMENT,
  sniffFileKind, fileProblemMessage, cleanFileName, cleanHint, checklistItem,
  cleanExtraction, judgeDocument, checklistState, formatBytes,
} from '../../../../lib/documents';

// Reading a long PDF can take the AI a while, so this route is allowed a full
// minute. The page adds files one at a time to keep each one inside that.
export const maxDuration = 60;

// What this route does, in order:
//   1. Works out who is asking and checks the appointment is theirs, as the
//      director. Only the director who booked can add files.
//   2. Checks the file is really a PDF, a screenshot or a CSV by its own first
//      bytes (never its name), and is not too big.
//   3. Stops a file that was already added (same bytes) from being read twice.
//   4. Has the AI read it, judges the result with the rules in lib/documents.js,
//      and saves a short summary of the figures. The file itself is never saved.
//
// Every AI call costs money, so each step that can refuse does so before the
// next one runs, and there are limits per visitor, per login and per appointment.
export async function POST(request) {
  const byIp = rateLimit(`documents-upload:ip:${clientIp(request)}`, { limit: 60, windowMs: 60 * 60 * 1000 });
  if (!byIp.ok) return tooMany(byIp.retryAfter);

  let form;
  try {
    form = await request.formData();
  } catch {
    return reply('We could not read that upload. Please try again.', 400);
  }
  const file = form.get('file');
  const appointmentId = form.get('appointmentId');
  if (!file || typeof file !== 'object' || typeof file.arrayBuffer !== 'function') {
    return reply('Choose a file to add.', 400);
  }

  const who = await whoAndWhat(request, appointmentId);
  if (who.response) return who.response;
  if (who.role !== 'director') return reply('Only the director who booked this appointment can add files.', 403);
  const { user } = who;

  const byUser = rateLimit(`documents-upload:user:${user.id}`, { limit: 40, windowMs: 60 * 60 * 1000 });
  if (!byUser.ok) return tooMany(byUser.retryAfter);
  const byAppointment = rateLimit(`documents-upload:appointment:${appointmentId}`, { limit: 30, windowMs: 60 * 60 * 1000 });
  if (!byAppointment.ok) return tooMany(byAppointment.retryAfter);

  if (file.size > MAX_FILE_BYTES) {
    return reply(`That file is ${formatBytes(file.size)}. The limit is ${formatBytes(MAX_FILE_BYTES)}. Try exporting just the report, or take a screenshot instead.`, 413);
  }
  const bytes = Buffer.from(await file.arrayBuffer());
  // The size the browser reports is not trusted either.
  if (bytes.length > MAX_FILE_BYTES) {
    return reply(`That file is over ${formatBytes(MAX_FILE_BYTES)}. Try exporting just the report, or take a screenshot instead.`, 413);
  }
  const sniffed = sniffFileKind(bytes);
  if (!sniffed.kind) return reply(fileProblemMessage(sniffed.reason), 415);

  try {
    const { data: existing, error: listError } = await db()
      .from('appointment_documents')
      .select(DOCUMENT_COLUMNS)
      .eq('appointment_id', appointmentId);
    if (listError) throw listError;
    let others = existing || [];

    const sha = createHash('sha256').update(bytes).digest('hex');
    const same = others.find((d) => d.file_sha256 === sha);
    if (same && same.status !== 'needs_attention') {
      return Response.json({ duplicate: true, document: publicDocument(same) });
    }
    if (same) {
      // The same file was turned away last time. Let it have another go
      // instead of repeating the same answer.
      const { error: dropError } = await db().from('appointment_documents').delete().eq('id', same.id);
      if (dropError) throw dropError;
      others = others.filter((d) => d.id !== same.id);
    }

    if (others.length >= MAX_FILES_PER_APPOINTMENT) {
      return reply(`You have added the most files we can read for one call (${MAX_FILES_PER_APPOINTMENT}). Remove one to add another.`, 409);
    }

    const fileName = cleanFileName(file.name);
    const hint = cleanHint(form.get('hint'));
    const hintItem = hint ? checklistItem(hint) : null;

    let raw;
    try {
      raw = await readDocument({
        types: DOCUMENT_TYPES,
        kind: sniffed.kind,
        mediaType: sniffed.mediaType,
        bytes,
        fileName,
        hintLabel: hintItem ? hintItem.label : null,
      });
    } catch (err) {
      if (err instanceof AiError && err.unreadable) {
        // The AI service itself said it cannot open this file (locked, damaged or
        // far too long). That is worth telling the director, not hiding.
        console.error('documents/upload: file rejected by the reader:', err.status, err.message);
        raw = {
          document_type: 'unreadable',
          note: 'We could not open this file. If it is locked with a password or very long, save a copy without the password, or send only the pages that matter.',
        };
      } else if (err instanceof AiError && err.retryable) {
        console.error('documents/upload: reader busy:', err.status, err.message);
        return reply('Our reader is busy right now. Please try that file again in a minute.', 503);
      } else {
        console.error('documents/upload: reader failed:', err && err.name, err && err.status, err && err.message);
        return reply('Something went wrong reading that file. Please try again, or contact us if it keeps happening.', 500);
      }
    }

    const extraction = cleanExtraction(raw);
    if (!extraction) return reply('Something went wrong reading that file. Please try again.', 500);

    const today = new Date().toISOString().slice(0, 10);
    const verdict = judgeDocument(extraction, { hint, today });

    const { data: saved, error: saveError } = await db()
      .from('appointment_documents')
      .insert({
        appointment_id: appointmentId,
        client_id: user.id,
        status: verdict.status,
        detected_type: extraction.document_type,
        item_key: verdict.item_key,
        file_name: fileName,
        file_kind: sniffed.kind,
        file_bytes: bytes.length,
        file_sha256: sha,
        entity_name: extraction.entity_name,
        period_start: extraction.period_start,
        period_end: extraction.period_end,
        as_at: extraction.as_at,
        note: String(verdict.note || '').slice(0, 400),
        issues: verdict.issues,
        digest: extraction.digest,
      })
      .select(DOCUMENT_COLUMNS)
      .single();

    if (saveError) {
      // 23505 is "that file is already there": two uploads of the same file
      // landed at once. The first one wins, and this one is simply a repeat.
      if (saveError.code === '23505') {
        const { data: winner } = await db()
          .from('appointment_documents').select(DOCUMENT_COLUMNS)
          .eq('appointment_id', appointmentId).eq('file_sha256', sha).maybeSingle();
        if (winner) return Response.json({ duplicate: true, document: publicDocument(winner) });
      }
      throw saveError;
    }

    const state = checklistState([...others, saved]);
    return Response.json({
      duplicate: false,
      document: publicDocument(saved),
      // True once every must have is in, which is the page's cue to ask for the briefing.
      ready: state.complete,
    });
  } catch (err) {
    console.error('documents/upload error:', err);
    return reply('Something went wrong saving that file. Please try again.', 500);
  }
}
