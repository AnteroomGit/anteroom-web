// The email a practitioner gets when a director asks to speak with them, and
// the short note Jack gets alongside it. Plain functions with no imports, so
// the tests can load this file on its own.
//
// What goes in the email is deliberately small. It says a request exists,
// when the director would like to talk, and where to log in. It never carries
// the director's name, answers or notes: those stay behind the practitioner's
// login.

const SLOT = /^\d{1,2}:\d{2} (AM|PM)$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

// A request is saved by the director's own browser, so a hand-made one could
// put any text in the time or the date. Only text shaped exactly like a real
// time or date is ever allowed into an email.
export function cleanSlot(value) {
  const text = String(value ?? '').trim();
  return SLOT.test(text) ? text : null;
}

export function cleanDate(value) {
  const text = String(value ?? '').trim();
  if (!DATE.test(text)) return null;
  const date = new Date(`${text}T00:00:00Z`);
  // A date that rolled over (2026-02-30 becoming 2 March) is not a date.
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== text) return null;
  return text;
}

// "Friday 5 December 2026 at 11:30 AM", or whichever half is valid, or null
// when neither is.
export function describeWhen(date, slot) {
  const day = cleanDate(date);
  const time = cleanSlot(slot);
  const dayText = day
    ? new Date(`${day}T00:00:00Z`).toLocaleDateString('en-AU', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
      })
    : null;
  return [dayText, time].filter(Boolean).join(' at ') || null;
}

function greeting(name) {
  const first = String(name ?? '').trim().split(/\s+/)[0];
  // Names come from the database, but keep anything odd out of the greeting.
  return /^[A-Za-z][A-Za-z'.]{0,30}$/.test(first) ? `Hi ${first},` : 'Hello,';
}

export function practitionerEmail({ name, date, slot, siteUrl }) {
  const when = describeWhen(date, slot);
  const lines = [
    greeting(name),
    '',
    'A director has asked for a consultation with you through AnteRoom.',
    '',
    when ? `They asked for: ${when}.` : 'They did not give a preferred time.',
    'That is a preference only. Nothing is booked until you confirm a time with them.',
    '',
    'Log in to see their answers and the notice they received:',
    `${siteUrl}/practitioner/appointments`,
    '',
    'AnteRoom',
    'If anything here looks wrong, reply to this email.',
  ];
  return { subject: 'A director has asked to speak with you', text: lines.join('\n') };
}

export function ownerEmail({ practitionerName, date, slot, practitionerEmailed }) {
  const when = describeWhen(date, slot);
  const who = String(practitionerName ?? '').trim() || 'a practitioner';
  const lines = [
    `A director has asked to speak with ${who} through AnteRoom.`,
    '',
    when ? `Preferred time: ${when}.` : 'No preferred time was given.',
    practitionerEmailed
      ? 'The practitioner has been emailed.'
      : 'The practitioner could not be emailed, so they will only see it in their dashboard.',
    '',
    'The full request is in the appointments table in Supabase.',
  ];
  return { subject: `New consultation request for ${who}`, text: lines.join('\n') };
}
