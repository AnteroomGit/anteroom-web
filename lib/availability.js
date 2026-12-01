// When a practitioner is free, and the maths that turns it into times a
// director can ask for. Plain functions with no imports, so the tests can load
// this file on its own.
//
// What is stored (practitioners.availability, a jsonb column):
//
//   {
//     version: 1,
//     timezone: 'Australia/Melbourne',
//     slotMinutes: 30,    // how long a first call is, and the gap between start times
//     noticeHours: 24,    // the soonest a director can ask for
//     weekly: { mon: [{ start: '09:00', end: '17:00' }], tue: [...], ... },
//     away: [{ from: '2026-12-24', to: '2027-01-04' }]
//   }
//
// A practitioner who has never saved anything has null there and gets the
// defaults below. Anything stored is untrusted: a practitioner can write
// whatever they like into their own row, and directors' browsers read it. So
// every read goes through normalizeAvailability, which never throws and drops
// whatever it cannot use.
//
// These are times a director can ask for, not a diary. Nothing here knows about
// requests already made, and nothing is booked until the practitioner confirms.

export const WEEK = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
// The order Date.getUTCDay() counts in: Sunday is 0.
const BY_WEEKDAY = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

export const DAY_NAMES = {
  mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday',
};
const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_LONG = [
  'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December',
];

export const TIME_ZONES = [
  { value: 'Australia/Melbourne', city: 'Melbourne', label: 'VIC, NSW, ACT and TAS' },
  { value: 'Australia/Brisbane', city: 'Brisbane', label: 'Queensland' },
  { value: 'Australia/Adelaide', city: 'Adelaide', label: 'South Australia' },
  { value: 'Australia/Darwin', city: 'Darwin', label: 'Northern Territory' },
  { value: 'Australia/Perth', city: 'Perth', label: 'Western Australia' },
];
export const DEFAULT_TIME_ZONE = 'Australia/Melbourne';

export const SLOT_CHOICES = [30, 45, 60];
export const DEFAULT_SLOT_MINUTES = 30;

export const NOTICE_CHOICES = [
  { hours: 0, label: 'Any time, even later today' },
  { hours: 4, label: 'At least 4 hours ahead' },
  { hours: 24, label: 'At least 1 day ahead' },
  { hours: 48, label: 'At least 2 days ahead' },
  { hours: 72, label: 'At least 3 days ahead' },
];
export const DEFAULT_NOTICE_HOURS = 24;

// How far ahead a director can ask, and how many time-away ranges are kept.
export const MAX_DAYS_AHEAD = 60;
export const MAX_AWAY_RANGES = 24;

// What directors see for a practitioner who has not saved any hours yet.
export const DEFAULT_HOURS_TEXT = 'Monday to Friday, 9:00 AM to 5:00 PM';
function defaultWeekly() {
  const weekly = {};
  for (const day of WEEK) {
    weekly[day] = ['sat', 'sun'].includes(day) ? [] : [{ start: '09:00', end: '17:00' }];
  }
  return weekly;
}

/* ---------------------------------------------------------------
   Clock and calendar helpers
--------------------------------------------------------------- */

// "09:00" or "9:00" to minutes since midnight, or null.
export function parseClock(text) {
  const m = /^(\d{1,2}):([0-5]\d)$/.exec(String(text ?? '').trim());
  if (!m) return null;
  const hours = Number(m[1]);
  if (hours > 23) return null;
  return hours * 60 + Number(m[2]);
}

// Minutes since midnight to "09:00".
export function clockText(minutes) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

// Minutes since midnight to the "9:30 AM" form the booking screen has always
// stored in appointments.slot_time. The request alert email only accepts this
// exact shape, so keep it.
export function formatSlot(minutes) {
  const h24 = Math.floor(minutes / 60);
  const m = minutes % 60;
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isISODate(text) {
  const m = ISO.exec(String(text ?? ''));
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.getUTCFullYear() === Number(m[1]) && d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[3]);
}

export function addDays(iso, days) {
  const m = ISO.exec(iso);
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + days));
  return d.toISOString().slice(0, 10);
}

function weekdayOf(iso) {
  const m = ISO.exec(iso);
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).getUTCDay();
}

// "Thu 3 Dec" and "Thursday 3 December". Built from the parts, so the time
// zone of the browser cannot move the date by a day.
export function formatDayShort(iso) {
  if (!isISODate(iso)) return '';
  const m = ISO.exec(iso);
  return `${DAY_SHORT[weekdayOf(iso)]} ${Number(m[3])} ${MONTH_SHORT[Number(m[2]) - 1]}`;
}

export function formatDayLong(iso) {
  if (!isISODate(iso)) return '';
  const m = ISO.exec(iso);
  return `${DAY_LONG[weekdayOf(iso)]} ${Number(m[3])} ${MONTH_LONG[Number(m[2]) - 1]}`;
}

// "Thu 24 Dec 2026", for time away that can run into next year.
export function formatDayYear(iso) {
  return isISODate(iso) ? `${formatDayShort(iso)} ${ISO.exec(iso)[1]}` : '';
}

// The weekday name for a date, for messages like "does not take requests on Saturdays".
export function weekdayName(iso) {
  return isISODate(iso) ? DAY_LONG[weekdayOf(iso)] : '';
}

/* ---------------------------------------------------------------
   Time zones
--------------------------------------------------------------- */

const formatters = new Map();
function formatterFor(timeZone) {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-AU', {
      timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    });
    formatters.set(timeZone, f);
  }
  return f;
}

function validNow(now) {
  return now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();
}

// The date and time on the clock in a given time zone at a given moment.
export function localParts(date, timeZone) {
  const at = validNow(date);
  let parts;
  try {
    parts = formatterFor(timeZone).formatToParts(at);
  } catch {
    parts = formatterFor(DEFAULT_TIME_ZONE).formatToParts(at);
  }
  const get = (type) => (parts.find((p) => p.type === type) || {}).value;
  // Some engines write midnight as 24.
  const hour = Number(get('hour')) % 24;
  return { dateISO: `${get('year')}-${get('month')}-${get('day')}`, minutes: hour * 60 + Number(get('minute')) };
}

export function timeZoneCity(raw) {
  const zone = TIME_ZONES.find((z) => z.value === normalizeAvailability(raw).timezone);
  return zone ? zone.city : 'Melbourne';
}

/* ---------------------------------------------------------------
   Reading what is stored
--------------------------------------------------------------- */

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// Only a practitioner who has saved something counts as having set their hours.
export function hasSavedAvailability(raw) {
  return isObject(raw);
}

function cleanWindows(list) {
  if (!Array.isArray(list)) return [];
  const found = [];
  for (const item of list.slice(0, 8)) {
    if (!isObject(item)) continue;
    const start = parseClock(item.start);
    const end = parseClock(item.end);
    if (start === null || end === null || end <= start) continue;
    found.push({ start, end });
  }
  found.sort((a, b) => a.start - b.start);
  // Windows that overlap or touch become one.
  const merged = [];
  for (const w of found) {
    const last = merged[merged.length - 1];
    if (last && w.start <= last.end) last.end = Math.max(last.end, w.end);
    else merged.push({ start: w.start, end: w.end });
  }
  return merged.slice(0, 3).map((w) => ({ start: clockText(w.start), end: clockText(w.end) }));
}

function cleanAway(list) {
  if (!Array.isArray(list)) return [];
  const found = [];
  for (const item of list.slice(0, MAX_AWAY_RANGES * 2)) {
    if (!isObject(item)) continue;
    const { from, to } = item;
    if (typeof from !== 'string' || typeof to !== 'string') continue;
    if (!isISODate(from) || !isISODate(to) || to < from) continue;
    found.push({ from, to });
  }
  found.sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0));
  return found.slice(0, MAX_AWAY_RANGES);
}

// Turns whatever is stored (or null) into a complete, safe set of hours.
// A field that is missing or wrong gets its default and the rest is kept.
export function normalizeAvailability(raw) {
  const out = {
    version: 1,
    timezone: DEFAULT_TIME_ZONE,
    slotMinutes: DEFAULT_SLOT_MINUTES,
    noticeHours: DEFAULT_NOTICE_HOURS,
    weekly: defaultWeekly(),
    away: [],
  };
  if (!isObject(raw)) return out;

  if (typeof raw.timezone === 'string' && TIME_ZONES.some((z) => z.value === raw.timezone)) out.timezone = raw.timezone;
  if (SLOT_CHOICES.includes(raw.slotMinutes)) out.slotMinutes = raw.slotMinutes;
  if (NOTICE_CHOICES.some((c) => c.hours === raw.noticeHours)) out.noticeHours = raw.noticeHours;
  // A weekly table that is present is taken as it is, even when every day is
  // empty: that is a practitioner who has switched everything off.
  if (isObject(raw.weekly)) {
    const weekly = {};
    for (const day of WEEK) weekly[day] = cleanWindows(raw.weekly[day]);
    out.weekly = weekly;
  }
  out.away = cleanAway(raw.away);
  return out;
}

// What to write to the database: the cleaned hours, without time-away ranges
// that have already finished.
export function serializeAvailability(raw, todayISO) {
  const n = normalizeAvailability(raw);
  const keep = isISODate(todayISO) ? (range) => range.to >= todayISO : () => true;
  return {
    version: 1,
    timezone: n.timezone,
    slotMinutes: n.slotMinutes,
    noticeHours: n.noticeHours,
    weekly: n.weekly,
    away: n.away.filter(keep),
  };
}

/* ---------------------------------------------------------------
   Working out open times
--------------------------------------------------------------- */

function earliestMoment(n, now) {
  return localParts(new Date(validNow(now).getTime() + n.noticeHours * 3600 * 1000), n.timezone);
}

function lastDate(n, now) {
  return addDays(localParts(validNow(now), n.timezone).dateISO, MAX_DAYS_AHEAD);
}

function isAway(n, dateISO) {
  return n.away.some((range) => dateISO >= range.from && dateISO <= range.to);
}

// Start times (minutes) open on one date. Does not check the date is in range.
function startsOn(n, dateISO, earliest) {
  if (isAway(n, dateISO)) return [];
  const windows = n.weekly[BY_WEEKDAY[weekdayOf(dateISO)]];
  const starts = [];
  for (const w of windows) {
    const from = parseClock(w.start);
    const to = parseClock(w.end);
    for (let t = from; t + n.slotMinutes <= to; t += n.slotMinutes) {
      if (dateISO === earliest.dateISO && t < earliest.minutes) continue;
      starts.push(t);
    }
  }
  return starts;
}

// The first date a director can ask for, as a date field wants it.
export function earliestDate(raw, now = new Date()) {
  return earliestMoment(normalizeAvailability(raw), now).dateISO;
}

// The last date a director can ask for.
export function latestDate(raw, now = new Date()) {
  return lastDate(normalizeAvailability(raw), now);
}

// The open times on one date, like ['9:00 AM', '9:30 AM'], or [] when there are none.
export function slotsForDate(raw, dateISO, now = new Date()) {
  const n = normalizeAvailability(raw);
  if (!isISODate(dateISO)) return [];
  const earliest = earliestMoment(n, now);
  if (dateISO < earliest.dateISO || dateISO > lastDate(n, now)) return [];
  return startsOn(n, dateISO, earliest).map(formatSlot);
}

// Why a date can or cannot be asked for:
//   ok, invalid, too-soon, too-far, closed (that weekday is off),
//   away (time away), full (open day, but nothing left after the notice period)
export function dayStatus(raw, dateISO, now = new Date()) {
  const n = normalizeAvailability(raw);
  if (!isISODate(dateISO)) return 'invalid';
  const earliest = earliestMoment(n, now);
  if (dateISO < earliest.dateISO) return 'too-soon';
  if (dateISO > lastDate(n, now)) return 'too-far';
  if (n.weekly[BY_WEEKDAY[weekdayOf(dateISO)]].length === 0) return 'closed';
  if (isAway(n, dateISO)) return 'away';
  return startsOn(n, dateISO, earliest).length > 0 ? 'ok' : 'full';
}

// The first date on or after fromISO that has at least one open time, or null.
export function nextOpenDate(raw, fromISO, now = new Date()) {
  const n = normalizeAvailability(raw);
  const earliest = earliestMoment(n, now);
  const last = lastDate(n, now);
  let date = isISODate(fromISO) && fromISO > earliest.dateISO ? fromISO : earliest.dateISO;
  for (let i = 0; i <= MAX_DAYS_AHEAD + 1 && date <= last; i += 1) {
    if (startsOn(n, date, earliest).length > 0) return date;
    date = addDays(date, 1);
  }
  return null;
}

// The soonest open time: { dateISO, label: '9:00 AM', minutes } or null.
export function nextAvailable(raw, now = new Date()) {
  const n = normalizeAvailability(raw);
  const date = nextOpenDate(raw, '', now);
  if (!date) return null;
  const starts = startsOn(n, date, earliestMoment(n, now));
  return { dateISO: date, label: formatSlot(starts[0]), minutes: starts[0] };
}

// "Thu 3 Dec, 9:00 AM" for a card. Empty unless the practitioner has actually
// saved their hours, so a card never promises times nobody chose.
export function describeNext(raw, now = new Date()) {
  if (!hasSavedAvailability(raw)) return '';
  const next = nextAvailable(raw, now);
  return next ? `${formatDayShort(next.dateISO)}, ${next.label}` : '';
}

// The next few open days with their first and last start times, for the
// practitioner's own preview.
export function previewDays(raw, now = new Date(), count = 5) {
  const n = normalizeAvailability(raw);
  const earliest = earliestMoment(n, now);
  const last = lastDate(n, now);
  const days = [];
  let date = earliest.dateISO;
  for (let i = 0; i <= MAX_DAYS_AHEAD + 1 && date <= last && days.length < count; i += 1) {
    const starts = startsOn(n, date, earliest);
    if (starts.length > 0) {
      days.push({
        dateISO: date,
        day: formatDayShort(date),
        first: formatSlot(starts[0]),
        last: formatSlot(starts[starts.length - 1]),
        count: starts.length,
      });
    }
    date = addDays(date, 1);
  }
  return days;
}

// Problems to show a practitioner before they save. An error stops the save;
// a warning does not.
export function checkAvailability(raw) {
  const n = normalizeAvailability(raw);
  const problems = [];
  let anyDay = false;
  for (const day of WEEK) {
    for (const w of n.weekly[day]) {
      anyDay = true;
      if (parseClock(w.end) - parseClock(w.start) < n.slotMinutes) {
        problems.push({ level: 'error', text: `${DAY_NAMES[day]}: the hours are shorter than one ${n.slotMinutes} minute call.` });
      }
    }
  }
  if (!anyDay) {
    problems.push({ level: 'warning', text: 'No days are switched on, so directors cannot ask for a time.' });
  } else if (!nextAvailable(raw)) {
    problems.push({ level: 'warning', text: `Nothing is open in the next ${MAX_DAYS_AHEAD} days, so directors cannot ask for a time.` });
  }
  return problems;
}
