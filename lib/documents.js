// The checklist a director works through before a call, and the plain rules
// around it: what each kind of file is called, what counts as ready, and how a
// file the AI has read gets judged.
//
// Everything about WHAT AnteRoom asks directors for lives in CHECKLIST below.
// To add, drop or reword an item, change it there and nowhere else (the page,
// the upload route and the briefing all read from it).
//
// This file has no imports on purpose. The tests load it on its own, and the
// browser and the server share the same copy, so the director's page and the
// route that checks the upload can never disagree about the rules.

// ---------------------------------------------------------------------
// What the AI can say a file is. The database repeats this list in
// supabase-migrations/2026-12-22_appointment_documents.sql, and a test
// checks that the two agree.
// ---------------------------------------------------------------------
export const DOCUMENT_TYPES = [
  'profit_and_loss',
  'balance_sheet',
  'aged_payables',
  'aged_receivables',
  'ato_account',
  'ato_notice',
  'bas',
  'super',
  'bank_statement',
  'other',
  'unreadable',
];

export const TYPE_LABELS = {
  profit_and_loss: 'Profit and loss',
  balance_sheet: 'Balance sheet',
  aged_payables: 'Aged payables',
  aged_receivables: 'Aged receivables',
  ato_account: 'ATO account balances',
  ato_notice: 'ATO letter or notice',
  bas: 'Activity statement (BAS)',
  super: 'Superannuation',
  bank_statement: 'Bank statement',
  other: 'Other document',
  unreadable: 'Could not read',
};

// ---------------------------------------------------------------------
// The checklist. `required` ones are the must haves: once each has a file,
// the briefing is built by itself. The rest are worth having.
//
// `how` is plain help for getting the file out of the software. It is kept
// general because every accounting package words its menus differently.
// ---------------------------------------------------------------------
export const CHECKLIST = [
  {
    key: 'profit_and_loss',
    label: 'Profit and loss',
    detail: 'The last 12 months, up to the end of last month',
    required: true,
    why: 'Shows what the business earns and spends.',
    how: 'In your accounting software, open Reports and choose Profit and Loss (sometimes called Income Statement). Set the dates to the last 12 months, month by month if it lets you, then save or export it as a PDF.',
  },
  {
    key: 'balance_sheet',
    label: 'Balance sheet',
    detail: 'As at the end of last month',
    required: true,
    why: 'Shows what the business owns and owes.',
    how: 'Open Reports and choose Balance Sheet. Set the date to the end of last month, then save or export it as a PDF.',
  },
  {
    key: 'aged_payables',
    label: 'Aged payables',
    detail: 'Who you owe, and how overdue each bill is',
    required: true,
    why: 'Shows which bills are unpaid and for how long.',
    how: 'Open Reports and choose Aged Payables (sometimes called Aged Creditors). The summary version is fine. Set it to today or the end of last month, then save or export it as a PDF.',
  },
  {
    key: 'ato_account',
    label: 'ATO account balances',
    detail: 'What you owe the ATO, split by tax type',
    required: true,
    why: 'Most directors come here because of an ATO debt, so the practitioner will want the exact figures.',
    how: 'Sign in to the ATO online services for business, or ask your registered tax agent or BAS agent for it. Open the account summary or statement of account, then save it as a PDF or take a screenshot.',
  },
  {
    key: 'aged_receivables',
    label: 'Aged receivables',
    detail: 'Who owes you money, and how overdue it is',
    required: false,
    why: 'Shows money the business is still waiting to collect.',
    how: 'Open Reports and choose Aged Receivables (sometimes called Aged Debtors). The summary version is fine. Save or export it as a PDF.',
  },
  {
    key: 'ato_notices',
    label: 'ATO letters and notices',
    detail: 'A director penalty notice, statutory demand, or payment plan letter',
    required: false,
    multi: true,
    why: 'These carry deadlines your practitioner needs to see.',
    how: 'A photo, scan or screenshot of each letter is fine. Add them one at a time.',
  },
  {
    key: 'bas_super',
    label: 'Latest BAS and super',
    detail: 'Your most recent activity statement, and proof of your latest super payments',
    required: false,
    multi: true,
    why: 'Shows whether tax and super are being kept up to date.',
    how: 'Your latest BAS or activity statement as a PDF or screenshot, and anything that shows your most recent super payments, such as a clearing house report.',
  },
  {
    key: 'bank_statements',
    label: 'Bank statements',
    detail: 'The last 3 months for your main business account',
    required: false,
    multi: true,
    why: 'Shows what has actually been moving in and out.',
    how: 'Download them from your online banking as PDFs or CSV files.',
  },
];

// Which checklist item each kind of file counts towards.
export const ITEM_FOR_TYPE = {
  profit_and_loss: 'profit_and_loss',
  balance_sheet: 'balance_sheet',
  aged_payables: 'aged_payables',
  aged_receivables: 'aged_receivables',
  ato_account: 'ato_account',
  ato_notice: 'ato_notices',
  bas: 'bas_super',
  super: 'bas_super',
  bank_statement: 'bank_statements',
};

// A file counts as out of date when the date it is "as at" (or the end of the
// period it covers) is older than this many days. Kinds not listed are never
// judged on age (a letter or a bank statement is what it is).
export const STALE_AFTER_DAYS = {
  profit_and_loss: 100,
  balance_sheet: 100,
  aged_payables: 60,
  aged_receivables: 60,
  ato_account: 60,
};

export const MAX_FILE_BYTES = 4000000;
export const MAX_FILES_PER_APPOINTMENT = 15;

export function checklistItem(key) {
  return CHECKLIST.find((item) => item.key === key) || null;
}

// A hint is which row the director dropped the file onto. It is only ever a
// hint: the AI decides what the file is.
export function cleanHint(value) {
  return typeof value === 'string' && checklistItem(value) ? value : null;
}

// ---------------------------------------------------------------------
// Small text and date helpers
// ---------------------------------------------------------------------
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// The AI sometimes writes long dashes. The site never does, so they become a
// plain hyphen before anything is saved or shown. Built from character codes
// so this file stays free of the characters it removes.
const LONG_DASHES = new RegExp(`[${String.fromCharCode(8211, 8212)}]`, 'g');

export function plainText(value) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/\r\n?/g, '\n')
    .replace(LONG_DASHES, '-')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .replace(/\n{3,}/g, '\n\n');
}

export function cleanText(value, max) {
  return plainText(value).replace(/\s+/g, ' ').trim().slice(0, max);
}

export function formatDay(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  if (!m) return '';
  const month = Number(m[2]);
  if (month < 1 || month > 12) return '';
  return `${Number(m[3])} ${MONTHS[month - 1]} ${m[1]}`;
}

// A real calendar date written YYYY-MM-DD, in a sensible range, or null.
export function cleanDate(value, now = new Date()) {
  if (typeof value !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
  if (y < 1990 || y > now.getUTCFullYear() + 1) return null;
  return value.trim();
}

export function daysBetween(fromIso, toIso) {
  const a = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fromIso || '');
  const b = /^(\d{4})-(\d{2})-(\d{2})$/.exec(toIso || '');
  if (!a || !b) return null;
  const from = Date.UTC(Number(a[1]), Number(a[2]) - 1, Number(a[3]));
  const to = Date.UTC(Number(b[1]), Number(b[2]) - 1, Number(b[3]));
  return Math.round((to - from) / 86400000);
}

// Whole calendar months a period touches, counting both ends: 1 Jan to 31 Dec
// is 12, 1 Jan to 30 Nov is 11.
export function monthsCovered(startIso, endIso) {
  const a = /^(\d{4})-(\d{2})/.exec(startIso || '');
  const b = /^(\d{4})-(\d{2})/.exec(endIso || '');
  if (!a || !b) return null;
  return (Number(b[1]) - Number(a[1])) * 12 + (Number(b[2]) - Number(a[2])) + 1;
}

export function periodText(doc) {
  if (!doc) return '';
  if (doc.period_start && doc.period_end) return `${formatDay(doc.period_start)} to ${formatDay(doc.period_end)}`;
  if (doc.as_at) return `as at ${formatDay(doc.as_at)}`;
  if (doc.period_end) return `to ${formatDay(doc.period_end)}`;
  return '';
}

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '';
  if (bytes < 1000) return `${bytes} B`;
  if (bytes < 1000000) return `${Math.round(bytes / 1000)} KB`;
  return `${(bytes / 1000000).toFixed(1)} MB`;
}

// The file's name as it will be stored and shown: no folders, no odd
// characters, a sensible length. Never used as a path on any disk.
export function cleanFileName(name) {
  const base = String(name || '').split(/[\\/]/).pop() || '';
  const cleaned = cleanText(base, 120).replace(/[<>"]/g, '');
  return cleaned || 'document';
}

// ---------------------------------------------------------------------
// What kind of file is this? Decided from the file's own first bytes, never
// from its name or what the browser says it is.
// ---------------------------------------------------------------------
export function sniffFileKind(bytes) {
  if (!bytes || !bytes.length) return { kind: null, reason: 'empty' };
  const at = (sig, from = 0) => sig.every((value, i) => bytes[from + i] === value);

  if (at([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return { kind: 'image', mediaType: 'image/png' };
  if (at([0xff, 0xd8, 0xff])) return { kind: 'image', mediaType: 'image/jpeg' };
  // "RIFF", four size bytes, then "WEBP"
  if (at([0x52, 0x49, 0x46, 0x46]) && at([0x57, 0x45, 0x42, 0x50], 8)) return { kind: 'image', mediaType: 'image/webp' };

  const pdfSearchEnd = Math.min(bytes.length - 4, 1024);
  for (let i = 0; i < pdfSearchEnd; i++) {
    if (at([0x25, 0x50, 0x44, 0x46, 0x2d], i)) return { kind: 'pdf', mediaType: 'application/pdf' };
  }

  // "ftyp" at byte 4 marks the iPhone's HEIC photos, among others.
  if (at([0x66, 0x74, 0x79, 0x70], 4)) return { kind: null, reason: 'heic' };
  // A zip (a modern Excel or Word file) or an older Office file.
  if (at([0x50, 0x4b, 0x03, 0x04]) || at([0xd0, 0xcf, 0x11, 0xe0])) return { kind: null, reason: 'office' };

  // Anything else has to look like a plain text table.
  const sample = bytes.subarray ? bytes.subarray(0, Math.min(bytes.length, 8192)) : bytes.slice(0, 8192);
  let odd = 0;
  for (let i = 0; i < sample.length; i++) {
    const v = sample[i];
    if (v === 0) return { kind: null, reason: 'unknown' };
    if (v < 9 || (v > 13 && v < 32)) odd += 1;
  }
  if (odd > sample.length * 0.02) return { kind: null, reason: 'unknown' };
  const text = new TextDecoder('utf-8').decode(sample);
  const broken = (text.match(/\uFFFD/g) || []).length;
  if (broken > 4) return { kind: null, reason: 'unknown' };
  if (!/[,;\t]/.test(text) || !/\n/.test(text)) return { kind: null, reason: 'unknown' };
  return { kind: 'csv', mediaType: 'text/csv' };
}

export function fileProblemMessage(reason) {
  switch (reason) {
    case 'empty':
      return 'That file is empty.';
    case 'heic':
      return 'We cannot read that kind of photo (HEIC). Take a screenshot instead, or choose a JPG or PNG.';
    case 'office':
      return 'We cannot read Excel or Word files yet. In your accounting software, export the report as a PDF or CSV instead.';
    default:
      return 'We can read PDFs, screenshots (PNG or JPG) and CSV files. That file is none of those.';
  }
}

// ---------------------------------------------------------------------
// What the AI hands back, cleaned before anything relies on it
// ---------------------------------------------------------------------

// Defence in depth. The AI is told never to copy these out, and this removes
// the obvious ones if it does anyway: a tax file number, a BSB or account
// number, or anything the length of a card number.
export function scrubDigest(value, max = 9000) {
  let text = plainText(value);
  if (!text) return '';
  text = text.replace(/(\b(?:tfn|tax file number)\b[\s:#.\-]*)\d[\d \-]{6,14}\d/gi, '$1[removed]');
  text = text.replace(/(\b(?:bsb|account (?:number|no\.?|#))\b[\s:#.\-]*)\d[\d \-]{4,14}\d/gi, '$1[removed]');
  text = text.replace(/\b(?:\d[ \-]?){13,19}\b/g, '[removed]');
  return text.trim().slice(0, max);
}

export function cleanExtraction(raw, now = new Date()) {
  if (!raw || typeof raw !== 'object') return null;
  const type = DOCUMENT_TYPES.includes(raw.document_type) ? raw.document_type : 'other';

  let start = cleanDate(raw.period_start, now);
  let end = cleanDate(raw.period_end, now);
  if (start && end && start > end) [start, end] = [end, start];

  const issues = Array.isArray(raw.issues)
    ? raw.issues.map((issue) => cleanText(issue, 200)).filter(Boolean).slice(0, 6)
    : [];

  // A file that is not one of the things we ask for keeps no figures at all:
  // there is nothing to build a briefing from, so nothing is kept.
  const keepsFigures = type !== 'other' && type !== 'unreadable';

  return {
    document_type: type,
    entity_name: cleanText(raw.entity_name, 200) || null,
    period_start: start,
    period_end: end,
    as_at: cleanDate(raw.as_at, now),
    note: cleanText(raw.note, 300),
    issues,
    digest: keepsFigures ? scrubDigest(raw.digest, 9000) || null : null,
  };
}

// "Balance sheet" becomes "balance sheet" when it sits in the middle of a
// sentence, but "ATO account balances" keeps its capitals.
export function lowerFirst(text) {
  const s = String(text || '');
  return /^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s;
}

// Decides what to do with a file the AI has read: which box (if any) it
// ticks, whether it is current, and what to tell the director.
//
// status:
//   received         ticks its box
//   outdated         readable and used in the briefing, but too old to tick a box
//   needs_attention  not usable; says why
//
// `today` is YYYY-MM-DD. `hint` is the checklist row the file was dropped on.
export function judgeDocument(extraction, { hint = null, today } = {}) {
  const type = extraction.document_type;
  const typeLabel = TYPE_LABELS[type] || 'Document';

  if (type === 'unreadable') {
    return {
      status: 'needs_attention',
      item_key: null,
      note: extraction.note || 'We could not read this file. A PDF, or a clearer and fuller screenshot, usually fixes it.',
      issues: extraction.issues,
    };
  }
  if (type === 'other') {
    return {
      status: 'needs_attention',
      item_key: null,
      note: extraction.note || 'This does not look like one of the documents on the list.',
      issues: extraction.issues,
    };
  }

  const itemKey = ITEM_FOR_TYPE[type];
  const issues = [...extraction.issues];

  if (hint && hint !== itemKey) {
    const wanted = checklistItem(hint);
    const actual = checklistItem(itemKey);
    issues.unshift(`You added this as "${wanted ? wanted.label : hint}", but it looks like ${lowerFirst(actual ? actual.label : typeLabel)}, so that is where we have counted it.`);
  }

  let status = 'received';
  const maxAge = STALE_AFTER_DAYS[type];
  if (maxAge && today) {
    const reference = (type === 'profit_and_loss' ? extraction.period_end : extraction.as_at)
      || extraction.as_at || extraction.period_end;
    if (!reference) {
      issues.push('We could not see a date on this. Please make sure it is up to date.');
    } else {
      const age = daysBetween(reference, today);
      if (age !== null && age > maxAge) {
        status = 'outdated';
        issues.push(`This is dated ${formatDay(reference)}. A more recent one is better, but your practitioner will still see this one.`);
      } else if (age !== null && age < -31) {
        issues.push('The date on this looks like it is in the future. Please check it is the right file.');
      }
    }
  }

  if (type === 'profit_and_loss') {
    const months = monthsCovered(extraction.period_start, extraction.period_end);
    if (months !== null && months < 5) {
      issues.push(`This covers about ${months} month${months === 1 ? '' : 's'}. Practitioners usually like to see the last 12.`);
    }
  }

  const fallbackNote = [typeLabel, extraction.entity_name && `for ${extraction.entity_name}`, periodText(extraction)]
    .filter(Boolean).join(' ');

  return {
    status,
    item_key: itemKey,
    note: extraction.note || fallbackNote,
    issues: issues.slice(0, 8),
  };
}

// ---------------------------------------------------------------------
// Where a director is up to
// ---------------------------------------------------------------------
export const isUsable = (doc) => doc && (doc.status === 'received' || doc.status === 'outdated');

export function checklistState(docs) {
  const list = Array.isArray(docs) ? docs : [];
  const items = CHECKLIST.map((item) => {
    const mine = list.filter((d) => d.item_key === item.key);
    const received = mine.filter((d) => d.status === 'received');
    const outdated = mine.filter((d) => d.status === 'outdated');
    return { ...item, received, outdated, done: received.length > 0 };
  });
  const required = items.filter((i) => i.required);
  const requiredDone = required.filter((i) => i.done).length;
  return {
    items,
    attention: list.filter((d) => d.status === 'needs_attention'),
    usable: list.filter(isUsable),
    requiredTotal: required.length,
    requiredDone,
    complete: requiredDone === required.length,
    missingRequired: required.filter((i) => !i.done).map((i) => i.label),
    missingOptional: items.filter((i) => !i.required && !i.done).map((i) => i.label),
  };
}

// The dates that a set of files for one item together cover, for example the
// three bank statements that make up "the last 3 months".
export function coverageText(docs) {
  const starts = docs.map((d) => d.period_start).filter(Boolean).sort();
  const ends = docs.map((d) => d.period_end).filter(Boolean).sort();
  if (!starts.length || !ends.length) return '';
  return `${formatDay(starts[0])} to ${formatDay(ends[ends.length - 1])}`;
}

// ---------------------------------------------------------------------
// The briefing
// ---------------------------------------------------------------------

// Files that can go into a briefing: usable, and with figures to build from.
export const briefingDocs = (docs) => (Array.isArray(docs) ? docs : []).filter((d) => isUsable(d) && d.digest);

// Who built what from which files, so a later change to the files can be
// noticed. The same set of files gives the same signature in any order.
export function docSignature(docs) {
  return briefingDocs(docs).map((d) => d.id).sort().join(',');
}

export function briefingIsCurrent(report, docs) {
  if (!report || !Array.isArray(report.doc_ids)) return false;
  return [...report.doc_ids].sort().join(',') === docSignature(docs);
}

const attr = (value) => String(value || '').replace(/["<>]/g, "'").replace(/\s+/g, ' ').trim().slice(0, 200);

// The figures the AI wrote the briefing from, one block per file. A file's own
// text can never close its block or open a new one.
export function briefingMaterial(docs) {
  return briefingDocs(docs).map((d, i) => {
    const digest = String(d.digest).replace(/<\/?\s*document/gi, '[document');
    const warnings = [...(d.status === 'outdated' ? ['out of date'] : []), ...(Array.isArray(d.issues) ? d.issues : [])];
    return [
      `<document number="${i + 1}" kind="${attr(TYPE_LABELS[d.detected_type] || 'Document')}" business="${attr(d.entity_name)}" covers="${attr(periodText(d))}" warnings="${attr(warnings.join('; '))}">`,
      digest,
      '</document>',
    ].join('\n');
  }).join('\n\n');
}

// The browser's version of "is this briefing out of date?". The browser never
// sees the figures, so it goes by time: any usable file added after the
// briefing was written means the briefing should be refreshed.
export function briefingIsStale(report, docs) {
  if (!report || !report.built_at) return false;
  const builtAt = Date.parse(report.built_at);
  if (Number.isNaN(builtAt)) return false;
  return (Array.isArray(docs) ? docs : []).some((d) => isUsable(d) && Date.parse(d.created_at) > builtAt);
}

// A line the page writes itself (never the AI) that says what the briefing was
// built from and what was left out, so the practitioner can see the gaps at a
// glance and the AI can never smooth them over.
export function briefingFooter(docs) {
  const state = checklistState(docs);
  const lines = [];
  const used = briefingDocs(docs);
  if (used.length) {
    lines.push(`Built from ${used.length} file${used.length === 1 ? '' : 's'} the director added: ${used.map((d) => {
      const label = TYPE_LABELS[d.detected_type] || 'Document';
      const when = periodText(d);
      return when ? `${label} (${when})` : label;
    }).join('; ')}.`);
  }
  if (state.missingRequired.length) lines.push(`Not yet provided: ${state.missingRequired.join('; ')}.`);
  if (state.missingOptional.length) lines.push(`Also not provided: ${state.missingOptional.join('; ')}.`);
  const outdated = used.filter((d) => d.status === 'outdated');
  if (outdated.length) {
    lines.push(`Older than usual: ${outdated.map((d) => `${TYPE_LABELS[d.detected_type] || 'Document'} (${periodText(d) || 'no date seen'})`).join('; ')}.`);
  }
  return lines.join('\n');
}
