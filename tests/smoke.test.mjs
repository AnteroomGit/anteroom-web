// Dependency-free checks, run with `npm test` (Node's built-in test runner).
//
// Part 1 reads the source files. It needs nothing running and takes about a
// second, so it is safe to run before every push.
//
// Part 2 checks a running copy of the site. It only runs when SMOKE_URL is
// set. For example, in one terminal:
//
//     npm run build && npm start
//
// and in another:
//
//     SMOKE_URL=http://localhost:3000 npm test
//
// The same thing runs on every pull request (see .github/workflows/ci.yml).
// It cannot sign in, because that needs a real Supabase project, so still
// click through the login, booking and password flows on the preview link.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

function walk(dir, found = []) {
  for (const name of readdirSync(join(root, dir))) {
    if (name === 'node_modules' || name === '.next') continue;
    const rel = `${dir}/${name}`;
    if (statSync(join(root, rel)).isDirectory()) walk(rel, found);
    else found.push(rel.split(sep).join('/'));
  }
  return found;
}

const sourceFiles = walk('app').filter((f) => /\.(js|jsx)$/.test(f));

// ---------------------------------------------------------------------
// Part 1: the source files
// ---------------------------------------------------------------------

test('the build stamp looks like a release label', () => {
  assert.match(read('lib/build.js'), /export const BUILD_STAMP = 'v\d+';/);
});

test('no em or en dashes in any page, component, shared setting or stylesheet', () => {
  const checked = [...sourceFiles, ...walk('lib'), 'app/globals.css', 'README.md', '.env.local.example', 'DESIGN.md'];
  // The character itself, plus the ways of writing it that still show up on the page:
  // a \u2013 style escape in a string, or an HTML entity.
  const dash = /[\u2013\u2014]|\\u\{?(2013|2014)\}?|&(ndash|mdash);|&#(8211|8212|x2013|x2014);/i;
  const offenders = checked.filter((f) => existsSync(join(root, f)) && dash.test(read(f)));
  assert.deepEqual(offenders, [], `Use a comma, colon, "to" or a full stop instead in: ${offenders.join(', ')}`);
});

test('the cookie banner is gone and stays gone', () => {
  assert.equal(existsSync(join(root, 'app/components/CookieBanner.jsx')), false);
  assert.doesNotMatch(read('app/globals.css'), /ar-cookie/);
  assert.doesNotMatch(read('app/layout.jsx'), /CookieBanner/);
});

test('claims that were removed do not come back', () => {
  const home = read('app/components/Home.jsx');
  for (const phrase of ['ar-dropzone', 'type="file"', 'Booking confirmed', 'Get notified', 'Share your documents ahead']) {
    assert.ok(!home.includes(phrase), `Home.jsx should not contain "${phrase}"`);
  }
  // A box that does nothing when ticked is a claim too: sessions are kept by
  // the browser regardless, so the sign-up page must not offer a choice.
  assert.ok(!read('app/signup/client/page.jsx').includes('Keep me signed in'), 'the sign-up page should not offer "Keep me signed in" until it does something');
});

test('the practitioner sign-up page takes both link parameters and does not claim a phone call', () => {
  const src = read('app/signup/practitioner/page.jsx');
  assert.match(src, /params\.get\('lead'\) \|\| params\.get\('leadId'\)/, 'a link ending in ?lead= or ?leadId= should both work');
  assert.ok(!/on our call|from our call/i.test(src), 'the sign-up page must not say anything was confirmed on a call');
});

test('the request alert email only carries a real time and date, and no personal details', async () => {
  const source = read('lib/requestAlert.js');
  const { cleanSlot, cleanDate, describeWhen, practitionerEmail, ownerEmail } =
    await import(`data:text/javascript;charset=utf-8,${encodeURIComponent(source)}`);

  assert.equal(cleanSlot('11:30 AM'), '11:30 AM');
  assert.equal(cleanSlot('9:00 AM'), '9:00 AM');
  assert.equal(cleanSlot('Click http://evil.example now'), null);
  assert.equal(cleanSlot('11:30 AM\r\nBcc: someone@example.com'), null);
  assert.equal(cleanDate('2026-12-05'), '2026-12-05');
  assert.equal(cleanDate('2026-02-30'), null);
  assert.equal(cleanDate('tomorrow'), null);
  assert.match(describeWhen('2026-12-05', '11:30 AM'), /5 December 2026 at 11:30 AM$/);
  assert.equal(describeWhen('nonsense', 'also nonsense'), null);

  const mail = practitionerEmail({ name: 'Jeremy Robert Abeyratne', date: '2026-12-05', slot: 'http://evil.example', siteUrl: 'https://www.anteroom.com.au' });
  assert.match(mail.text, /^Hi Jeremy,/);
  assert.ok(mail.text.includes('https://www.anteroom.com.au/practitioner/appointments'));
  assert.ok(mail.text.includes('Nothing is booked until you confirm a time with them.'));
  assert.ok(!mail.text.includes('evil'), 'a made-up time must not reach the email');
  assert.doesNotMatch(mail.subject + mail.text, /[–—]/);
  assert.equal(practitionerEmail({ name: '<script>', siteUrl: 'x' }).text.split('\n')[0], 'Hello,');

  const copy = ownerEmail({ practitionerName: 'Jeremy Robert Abeyratne', date: '2026-12-05', slot: '9:00 AM', practitionerEmailed: false });
  assert.ok(copy.text.includes('could not be emailed'));
  assert.doesNotMatch(copy.subject + copy.text, /[–—]/);
});

test('the booking screen asks for the practitioner alert after saving, and never waits on it', () => {
  const home = read('app/components/Home.jsx');
  assert.match(home, /notifyPractitioner\(practitioner\.id\);/);
  assert.ok(
    home.indexOf("from('appointments').insert") < home.indexOf('notifyPractitioner(practitioner.id);'),
    'the alert must come after the request is saved'
  );
  assert.ok(!/await notifyPractitioner/.test(home), 'the alert must not hold up the confirmation screen');
});

const loadLib = async (file) => import(`data:text/javascript;charset=utf-8,${encodeURIComponent(read(file))}`);

test('picture helpers place a picture on a square and name the file safely', async () => {
  const { squareLayout, avatarPath, initialsOf, AVATAR_SIZE, AVATAR_MAX_UPLOAD_BYTES } = await loadLib('lib/avatar.js');

  // A wide logo kept whole is letterboxed; filled, it overflows the sides.
  assert.deepEqual(squareLayout(800, 400, 320, 'fit'), { dx: 0, dy: 80, dw: 320, dh: 160 });
  assert.deepEqual(squareLayout(800, 400, 320, 'fill'), { dx: -160, dy: 0, dw: 640, dh: 320 });
  assert.deepEqual(squareLayout(300, 600, 320, 'fit'), { dx: 80, dy: 0, dw: 160, dh: 320 });
  assert.equal(squareLayout(0, 400, 320, 'fit'), null);
  assert.equal(squareLayout(400, 400, 0, 'fit'), null);

  const id = '11111111-1111-1111-1111-111111111111';
  assert.equal(avatarPath(id, 5), `${id}/5.jpg`);
  assert.notEqual(avatarPath(id, 1), avatarPath(id, 2), 'each upload needs its own file name');

  assert.equal(initialsOf('Jeremy Robert Abeyratne'), 'JR');
  assert.equal(initialsOf('  tester '), 'T');
  assert.equal(initialsOf(''), '?');

  assert.ok(AVATAR_SIZE >= 92, 'the stored picture should stay sharp at the card size');
  // The migration's file limit must match what the code allows.
  const migration = read('supabase-migrations/2026-12-01_avatars_storage.sql');
  assert.ok(migration.includes(String(AVATAR_MAX_UPLOAD_BYTES)), 'migration and code should agree on the file size limit');
});

test('the address helper shortens a search result to a line that fits on a card', async () => {
  const { shortAddress } = await loadLib('lib/address.js');
  assert.equal(
    shortAddress({
      display_name: 'Collins Street, East End Theatre District, Melbourne, Victoria, 3000, Australia',
      address: { road: 'Collins Street', neighbourhood: 'East End Theatre District', suburb: 'Melbourne', state: 'Victoria', postcode: '3000', country: 'Australia' },
    }),
    'Collins Street, Melbourne VIC 3000'
  );
  assert.equal(
    shortAddress({ display_name: 'x', address: { house_number: '12', road: 'Bridge Road', suburb: 'Richmond', state: 'Victoria', postcode: '3121' } }),
    '12 Bridge Road, Richmond VIC 3121'
  );
  // A building or business: its name is the first part of the full result.
  assert.equal(
    shortAddress({ display_name: 'Rialto Towers, 525 Collins Street, Melbourne, Victoria, 3000', address: { suburb: 'Melbourne', state: 'Victoria', postcode: '3000' } }),
    'Rialto Towers, Melbourne VIC 3000'
  );
  // No detail at all: fall back to the full text rather than showing nothing.
  assert.equal(shortAddress({ display_name: 'Somewhere, Australia' }), 'Somewhere, Australia');
  assert.equal(shortAddress(null), '');
});

test('admin rules: only listed, confirmed logins, and only the fields an admin may change', async () => {
  const { isAdminEmail, adminEmails, cleanProfileFields, isHostedAvatarUrl } = await loadLib('lib/admin.js');

  assert.deepEqual(adminEmails(' A@x.com, ,b@y.com '), ['a@x.com', 'b@y.com']);
  assert.equal(isAdminEmail('Jack@AnteRoom.com.au ', ' jack@anteroom.com.au, x@y.com'), true);
  assert.equal(isAdminEmail('someone@else.com', 'jack@anteroom.com.au'), false);
  assert.equal(isAdminEmail('jack@anteroom.com.au', ''), false, 'an empty list means nobody');
  assert.equal(isAdminEmail('jack@anteroom.com.au', undefined), false, 'a missing list means nobody');
  assert.equal(isAdminEmail('', 'jack@anteroom.com.au'), false);

  const good = 'https://abc.supabase.co/storage/v1/object/public/avatars/11111111-1111-1111-1111-111111111111/1700000000000.jpg';
  assert.equal(isHostedAvatarUrl(good), true);
  assert.equal(isHostedAvatarUrl('https://evil.example/x.png'), false);
  assert.equal(isHostedAvatarUrl('http://abc.supabase.co/storage/v1/object/public/avatars/11111111-1111-1111-1111-111111111111/1.jpg'), false);

  const ok = cleanProfileFields({
    name: '  Jeremy ', bio: 'Hi\r\nthere', suburb: '', lat: '-37.8', lng: 144.9,
    tags: ['Liquidation', ' Liquidation ', ''], avatar_url: good, contact_preference: 'call', verified: true,
    id: 'nope', registration_number: 'nope', practitioner_type: 'nope',
  });
  assert.deepEqual(ok.problems, []);
  assert.equal(ok.fields.name, 'Jeremy');
  assert.equal(ok.fields.bio, 'Hi\nthere');
  assert.equal(ok.fields.suburb, null);
  assert.deepEqual([ok.fields.lat, ok.fields.lng], [-37.8, 144.9]);
  assert.deepEqual(ok.fields.tags, ['Liquidation']);
  for (const forbidden of ['id', 'registration_number', 'practitioner_type']) {
    assert.ok(!(forbidden in ok.fields), `${forbidden} must never be changeable from the admin page`);
  }

  const bad = cleanProfileFields({
    name: '', lat: 1, lng: null, avatar_url: 'https://evil.example/x.png',
    contact_preference: 'fax', verified: 'yes', tags: 'nope', bio: 'x'.repeat(1300),
  });
  assert.equal(bad.problems.length, 7);
  assert.deepEqual(bad.fields, {});
  assert.equal(cleanProfileFields({ lat: 95, lng: 10 }).problems.length, 1);
  assert.deepEqual(cleanProfileFields(null), { fields: {}, problems: [] });
  assert.doesNotMatch([...bad.problems, ...ok.problems].join(' '), /[–—]/);
});

test('every admin route asks requireAdmin before it does anything else', () => {
  const dir = join(root, 'app/api/admin');
  const routes = readdirSync(dir).map((d) => join('app/api/admin', d, 'route.js')).filter((f) => existsSync(join(root, f)));
  assert.ok(routes.length >= 2, 'expected the admin routes to exist');
  for (const file of routes) {
    const src = read(file);
    const handlers = [...src.matchAll(/export async function (GET|POST|PATCH|PUT|DELETE)\(request\) \{\n([\s\S]*?)\n\}\n/g)];
    assert.ok(handlers.length > 0, `${file} should export a handler`);
    for (const [, name, body] of handlers) {
      assert.match(
        body.trimStart(),
        /^const gate = await requireAdmin\(request\);\s*\n\s*if \(gate\.response\) return gate\.response;/,
        `${file} ${name} must check for an admin before anything else`
      );
    }
  }
  // The service role client is only created inside the helper that checks, never at load time.
  assert.doesNotMatch(read('lib/adminAuth.js'), /^const .*createClient\(/m);
});

test('the profile page uploads a picture instead of asking for a link', () => {
  const profile = read('app/practitioner/profile/page.jsx');
  assert.match(profile, /<PhotoUpload /);
  assert.match(profile, /storage\.from\(AVATAR_BUCKET\)\.upload\(/);
  assert.ok(!/Paste a direct image link|Link to a photo you already host/.test(profile), 'the paste-a-link box should be gone');
  // Uploads go into a folder named after the signed-in user, which is what the bucket's rules allow.
  assert.match(profile, /avatarPath\(user\.id\)/);
});

test('a card shows a picture or initials (never nothing), the bio, and the map gets locations', () => {
  const home = read('app/components/Home.jsx');
  assert.match(home, /<PractitionerAvatar /);
  assert.ok(!/e\.target\.style\.display = 'none'/.test(home), 'a broken picture must fall back to initials, not vanish');
  assert.match(home, /className="ar-card-bio"/);
  const columns = home.match(/const PRACTITIONER_COLUMNS = '([^']*verified)';/);
  assert.ok(columns, 'the directors list columns should be findable');
  for (const column of ['lat', 'lng', 'avatar_url', 'bio']) {
    assert.ok(columns[1].split(/,\s*/).includes(column), `the directors list should ask for ${column}`);
  }
  assert.match(home, /\.select\(`\$\{PRACTITIONER_COLUMNS\}, availability`\)\s*\.eq\('verified', true\)/);
  const avatar = read('app/components/PractitionerAvatar.jsx');
  assert.match(avatar, /setFailed\(true\)/);
  assert.match(avatar, /initialsOf\(name\)/);

  // The previews a practitioner and the admin look at must hand the card the bio,
  // or what they check is not what directors see.
  assert.match(read('app/practitioner/profile/page.jsx'), /previewPractitioner = \{[^}]*\bbio\b/);
  assert.match(read('app/admin/page.jsx'), /function previewFor[\s\S]*?\bbio: d\.bio\b/);

  // The booking screen carries the picture through, and the map says "request", not "book".
  assert.ok(!/<div className="ar-avatar">\{practitioner\.initials\}<\/div>/.test(home), 'the booking screen should show the picture, not only initials');
  assert.match(home, /<PractitionerAvatar url=\{practitioner\.avatar_url\}/);
  assert.ok(!/Book consultation/.test(read('app/components/PractitionerMap.jsx')));
});

test('the avatars storage migration comes with a rollback', () => {
  const dir = readdirSync(join(root, 'supabase-migrations'));
  assert.ok(dir.some((f) => /avatars_storage\.sql$/.test(f)));
  assert.ok(dir.some((f) => /avatars_storage_rollback\.sql$/.test(f)));
  const sql = read('supabase-migrations/2026-12-01_avatars_storage.sql');
  // Writes are limited to the user's own folder.
  assert.match(sql, /\(storage\.foldername\(name\)\)\[1\] = auth\.uid\(\)::text/);
  assert.match(sql, /file_size_limit/);
  assert.match(sql, /allowed_mime_types/);
});

test('availability: weekly hours become the times a director can ask for', async () => {
  const A = await loadLib('lib/availability.js');
  const { cleanSlot } = await loadLib('lib/requestAlert.js');
  // 12:00 PM on Wednesday 2 December 2026 in Melbourne (daylight saving, UTC+11).
  const now = new Date('2026-12-02T01:00:00Z');

  // Never saved: Monday to Friday, 9 to 5, half-hour calls, a day's notice.
  assert.equal(A.DEFAULT_HOURS_TEXT, 'Monday to Friday, 9:00 AM to 5:00 PM');
  const defaults = A.normalizeAvailability(null);
  for (const day of ['mon', 'tue', 'wed', 'thu', 'fri']) assert.deepEqual(defaults.weekly[day], [{ start: '09:00', end: '17:00' }]);
  assert.deepEqual([defaults.weekly.sat, defaults.weekly.sun], [[], []]);
  assert.equal(defaults.slotMinutes, 30);
  assert.equal(defaults.noticeHours, 24);

  // The first day starts after the notice period. The next is the full day.
  assert.equal(A.earliestDate(null, now), '2026-12-03');
  assert.deepEqual(A.slotsForDate(null, '2026-12-03', now).slice(0, 2), ['12:00 PM', '12:30 PM']);
  const friday = A.slotsForDate(null, '2026-12-04', now);
  assert.equal(friday.length, 16);
  assert.equal(friday[0], '9:00 AM');
  assert.equal(friday[15], '4:30 PM');

  // Each date that is not on offer says why.
  assert.deepEqual(A.slotsForDate(null, '2026-12-05', now), []);
  assert.equal(A.dayStatus(null, '2026-12-05', now), 'closed');
  assert.equal(A.dayStatus(null, '2026-12-02', now), 'too-soon');
  assert.equal(A.dayStatus(null, '2026-12-03', now), 'ok');
  assert.equal(A.latestDate(null, now), '2027-01-31');
  assert.equal(A.dayStatus(null, '2027-01-29', now), 'ok');
  assert.equal(A.dayStatus(null, '2027-02-01', now), 'too-far');
  assert.equal(A.dayStatus(null, 'not a date', now), 'invalid');

  // Call length sets the gap between start times, and a call must fit before closing.
  assert.deepEqual(A.slotsForDate({ slotMinutes: 45 }, '2026-12-04', now).slice(0, 4), ['9:00 AM', '9:45 AM', '10:30 AM', '11:15 AM']);
  assert.equal(A.slotsForDate({ slotMinutes: 45 }, '2026-12-04', now).pop(), '3:45 PM');
  assert.equal(A.slotsForDate({ slotMinutes: 60 }, '2026-12-04', now).length, 8);

  // Notice period.
  assert.deepEqual(A.slotsForDate({ noticeHours: 0 }, '2026-12-02', now).slice(0, 1), ['12:00 PM']);
  assert.deepEqual(A.slotsForDate({ noticeHours: 4 }, '2026-12-02', now), ['4:00 PM', '4:30 PM']);
  assert.equal(A.earliestDate({ noticeHours: 72 }, now), '2026-12-05');
  assert.equal(A.nextAvailable({ noticeHours: 72 }, now).dateISO, '2026-12-07', 'a Saturday start moves to Monday');

  // Time away.
  const away = { away: [{ from: '2026-12-03', to: '2026-12-10' }] };
  assert.equal(A.dayStatus(away, '2026-12-08', now), 'away');
  assert.deepEqual(A.nextAvailable(away, now), { dateISO: '2026-12-11', label: '9:00 AM', minutes: 540 });

  // The practitioner's own time zone decides what "today" and "now" mean.
  assert.deepEqual(A.slotsForDate({ timezone: 'Australia/Perth' }, '2026-12-03', now).slice(0, 2), ['9:00 AM', '9:30 AM']);
  assert.equal(A.timeZoneCity({ timezone: 'Australia/Perth' }), 'Perth');
  assert.equal(A.timeZoneCity(null), 'Melbourne');

  // Every time offered is in the exact shape the booking, the database and the alert email expect.
  for (let minutes = 0; minutes < 24 * 60; minutes += 5) {
    const text = A.formatSlot(minutes);
    assert.equal(cleanSlot(text), text, `${text} should be accepted by the alert email`);
  }
  assert.equal(A.formatSlot(0), '12:00 AM');
  assert.equal(A.formatSlot(720), '12:00 PM');
  assert.equal(A.formatSlot(1410), '11:30 PM');
});

test('availability: what is stored is cleaned before anyone relies on it', async () => {
  const A = await loadLib('lib/availability.js');
  const now = new Date('2026-12-02T01:00:00Z');
  const defaults = A.normalizeAvailability(null);

  // A practitioner can write anything into their own row, so nothing odd may get through or throw.
  for (const junk of ['hello', 42, true, [], [1, 2], () => 1]) assert.deepEqual(A.normalizeAvailability(junk), defaults);
  const messy = A.normalizeAvailability({
    timezone: 'Mars/Base',
    slotMinutes: 17,
    noticeHours: 5,
    weekly: {
      mon: 'x',
      tue: [{ start: '9:00', end: '8:00' }],
      wed: [{ start: '11:00', end: '14:00' }, { start: '10:00', end: '12:00' }, { start: 'no', end: 'no' }],
      thu: [{ start: '09:00', end: '24:00' }],
    },
    away: 'no',
  });
  assert.equal(messy.timezone, 'Australia/Melbourne');
  assert.equal(messy.slotMinutes, 30);
  assert.equal(messy.noticeHours, 24);
  assert.deepEqual(messy.weekly.mon, []);
  assert.deepEqual(messy.weekly.tue, []);
  assert.deepEqual(messy.weekly.wed, [{ start: '10:00', end: '14:00' }], 'overlapping hours become one block');
  assert.deepEqual(messy.weekly.thu, []);
  assert.deepEqual(messy.away, []);

  // A made-up "__proto__" key changes nothing outside the object.
  A.normalizeAvailability(JSON.parse('{"__proto__": {"weekly": 1}, "weekly": {"__proto__": [1]}}'));
  assert.equal({}.weekly, undefined);

  // Time away: bad dates and backwards ranges are dropped, the rest sorted and capped.
  const ranges = [{ from: '2027-01-10', to: '2027-01-12' }, { from: '2026-12-24', to: '2026-12-26' }, { from: '2026-02-30', to: '2026-03-01' }, { from: '2026-12-10', to: '2026-12-01' }, { from: 5, to: 6 }, null];
  assert.deepEqual(A.normalizeAvailability({ away: ranges }).away.map((r) => r.from), ['2026-12-24', '2027-01-10']);
  const many = Array.from({ length: 100 }, (_, i) => ({ from: A.addDays('2026-12-01', i * 2), to: A.addDays('2026-12-01', i * 2) }));
  assert.equal(A.normalizeAvailability({ away: many }).away.length, A.MAX_AWAY_RANGES);

  // Saving drops time away that has already finished, and the result fits the database's size limit.
  const saved = A.serializeAvailability({ away: [{ from: '2026-01-01', to: '2026-01-05' }, { from: '2026-12-24', to: '2027-01-04' }] }, '2026-12-02');
  assert.deepEqual(saved.away, [{ from: '2026-12-24', to: '2027-01-04' }]);
  const fullest = A.serializeAvailability({
    weekly: Object.fromEntries(A.WEEK.map((d) => [d, [{ start: '06:00', end: '08:00' }, { start: '09:00', end: '12:00' }, { start: '13:00', end: '17:00' }]])),
    away: many,
  });
  const limit = Number(read('supabase-migrations/2026-12-02_availability.sql').match(/length\(availability::text\) <= (\d+)/)[1]);
  assert.ok(JSON.stringify(fullest).length < limit, 'the largest valid set of hours must fit the column limit');

  // A card only shows a next time for hours the practitioner chose themselves.
  assert.equal(A.hasSavedAvailability(null), false);
  assert.equal(A.hasSavedAvailability({}), true);
  assert.equal(A.describeNext(null, now), '');
  assert.equal(A.describeNext({ version: 1 }, now), 'Thu 3 Dec, 12:00 PM');
  assert.equal(A.nextAvailable({ weekly: {} }, now), null);
  assert.equal(A.describeNext({ weekly: {} }, now), '');
  assert.deepEqual(A.previewDays(null, now, 3).map((d) => d.day), ['Thu 3 Dec', 'Fri 4 Dec', 'Mon 7 Dec']);

  // Problems shown before saving: too-short hours stop the save, an empty week only warns.
  assert.deepEqual(A.checkAvailability({ slotMinutes: 60, weekly: { mon: [{ start: '09:00', end: '09:30' }] } }).map((p) => p.level), ['error', 'warning']);
  assert.deepEqual(A.checkAvailability({ weekly: {} }).map((p) => p.level), ['warning']);
  assert.deepEqual(A.checkAvailability(null), []);
});

test('the hours column and the verified protection each come with a rollback', () => {
  const dir = readdirSync(join(root, 'supabase-migrations'));
  for (const name of ['availability', 'protect_verified']) {
    assert.ok(dir.some((f) => new RegExp(`2026-12-02_${name}\\.sql$`).test(f)), `${name} migration`);
    assert.ok(dir.some((f) => new RegExp(`2026-12-02_${name}_rollback\\.sql$`).test(f)), `${name} rollback`);
  }
  const hours = read('supabase-migrations/2026-12-02_availability.sql');
  assert.match(hours, /add column if not exists availability jsonb/);
  assert.match(hours, /jsonb_typeof\(availability\) = 'object'/);
  assert.match(read('supabase-migrations/2026-12-02_availability_rollback.sql'), /drop column if exists availability/);

  // Browser requests must not be able to change who is verified, which the older
  // "revoke update (verified)" line did not actually stop.
  const guard = read('supabase-migrations/2026-12-02_protect_verified.sql');
  assert.match(guard, /current_user in \('authenticated', 'anon'\)/);
  for (const column of ['verified', 'registration_number', 'practitioner_type']) {
    assert.ok(guard.includes(`new.${column} := `), `the guard should hold ${column}`);
  }
  assert.match(guard, /before insert or update on public\.practitioners/);
  assert.match(read('supabase-migrations/2026-12-02_protect_verified_rollback.sql'), /drop trigger if exists protect_practitioner_fields/);
});

test('the booking screen offers the practitioner\'s own times, and a missing column cannot hide anyone', () => {
  const home = read('app/components/Home.jsx');
  assert.ok(!/TIME_SLOTS/.test(home), 'the fixed list of four times should be gone');
  assert.ok(!/localTomorrowISO/.test(home));
  for (const call of ['nextAvailable(hours, now)', 'slotsForDate(hours, date, now)', 'dayStatus(hours, date, now)', 'earliestDate(hours, now)']) {
    assert.ok(home.includes(call), `the booking screen should call ${call}`);
  }
  // Continue stays off until the date and time are both really on offer.
  assert.match(home, /const ready = Boolean\(slot && date && status === 'ok' && slots\.includes\(slot\)\);/);
  assert.match(home, /onClick=\{\(\) => onConfirm\(slot, date\)\}/);
  // It is still a request, and the time zone is stated.
  assert.match(home, /This is a preference only\./);
  assert.match(home, /Times are in \{timeZoneCity\(hours\)\} time\./);
  // The list of practitioners asks again without the new column if the first ask fails.
  assert.match(home, /if \(fetchError\) \{[\s\S]*?\.select\(PRACTITIONER_COLUMNS\)/);
  // The confirmation says whose clock the time is on.
  assert.match(home, /timeZoneCity\(practitioner\.availability\)/);
  // The card gets its "Next available" line only from hours the practitioner saved.
  assert.match(home, /next: describeNext\(p\.availability, rightNow\)/);
});

test('practitioners choose their hours on the Availability page', () => {
  const page = read('app/practitioner/availability/page.jsx');
  assert.match(page, /<AvailabilityEditor /);
  // A save that matched no row must not be reported as saved.
  assert.match(page, /\.update\(\{ availability: payload \}\)\.eq\('id', user\.id\)\.select\('id'\)/);
  assert.match(page, /data\.length === 0/);
  assert.match(page, /not bookings/);
  assert.match(page, /DEFAULT_HOURS_TEXT/);
  assert.match(read('app/components/PractitionerAccountNav.jsx'), /href: '\/practitioner\/availability'/);

  // The dashboard asks for it separately, so a missing column cannot break the dashboard.
  const dashboard = read('app/practitioner/dashboard/page.jsx');
  assert.match(dashboard, /select\('availability'\)/);
  assert.match(dashboard, /availabilityError \? \{\} :/);
  assert.match(dashboard, /filter\(\(item\) => profileChecklist\[item\.key\] !== undefined\)/);

  // The practitioner never writes the hours any other way than through the cleaned form.
  assert.match(page, /serializeAvailability\(draft/);
  const editor = read('app/components/AvailabilityEditor.jsx');
  assert.match(editor, /normalizeAvailability\(\{ \.\.\.value, \.\.\.changes \}\)/);
});

test('the picture reminder goes away after a save, and a missing email setting is logged', () => {
  const photo = read('app/components/PhotoUpload.jsx');
  assert.match(photo, /\}, \[savedTick\]\);/);
  assert.match(read('app/practitioner/profile/page.jsx'), /savedTick=\{savedTick\}/);
  assert.match(read('app/admin/page.jsx'), /savedTick=\{savedTick\}/);
  assert.match(read('lib/email.js'), /console\.warn\('sendEmail: RESEND_API_KEY or EMAIL_FROM is not set/);
});

test('the founding period end date is empty or a real YYYY-MM-DD date', () => {
  // A typo here would make the practitioner page quietly say nothing, so catch it before it ships.
  const m = read('lib/pricing.js').match(/export const FOUNDING_PERIOD_ENDS = (null|'([^']*)');/);
  assert.ok(m, 'lib/pricing.js should set FOUNDING_PERIOD_ENDS to null or a quoted date');
  if (m[1] === 'null') return;
  const value = m[2];
  assert.match(value, /^\d{4}-\d{2}-\d{2}$/, `${value} should look like 2026-12-11`);
  const date = new Date(`${value}T00:00:00Z`);
  assert.ok(!Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value, `${value} is not a real calendar date`);
});

function siteConst(name) {
  const m = read('lib/site.js').match(new RegExp(`export const ${name} =\\s*'((?:[^'\\\\]|\\\\.)*)'`));
  assert.ok(m, `lib/site.js should define ${name}`);
  return m[1];
}

function metaField(src, field) {
  const quoted = src.match(new RegExp(`${field}:\\s*'((?:[^'\\\\]|\\\\.)*)'`));
  if (quoted) return quoted[1].replace(/\\'/g, "'");
  const named = src.match(new RegExp(`${field}:\\s*([A-Z][A-Z_]+)\\b`));
  return named ? siteConst(named[1]) : null;
}

function publicPaths() {
  const block = read('app/sitemap.js').match(/const PUBLIC_PATHS = \[([\s\S]*?)\];/);
  assert.ok(block, 'app/sitemap.js should list PUBLIC_PATHS');
  return [...block[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
}

function pageSources(path) {
  const dir = path === '/' ? 'app' : `app${path}`;
  const files = [`${dir}/page.jsx`, `${dir}/layout.jsx`].filter((f) => existsSync(join(root, f)));
  assert.ok(files.some((f) => f.endsWith('page.jsx')), `${path} should have a page`);
  return files.map(read).join('\n');
}

test('every public page has its own title and a description of 155 characters or fewer', () => {
  const titles = new Map();
  for (const path of publicPaths()) {
    const src = pageSources(path);
    assert.match(src, /pageMeta\(/, `${path} should build its metadata with pageMeta`);
    const title = metaField(src, 'title');
    const description = metaField(src, 'description');
    assert.ok(title, `${path} needs a title`);
    assert.ok(description, `${path} needs a description`);
    assert.ok(description.length <= 155, `${path} description is ${description.length} characters`);
    const full = /absolute:\s*true/.test(src) ? title : `${title} | ${siteConst('SITE_NAME')}`;
    assert.ok(!titles.has(full), `${path} has the same title as ${titles.get(full)}`);
    titles.set(full, path);
  }
  assert.ok(siteConst('SITE_DESCRIPTION').length <= 150, 'the default description should be 150 characters or fewer');
});

test('private areas are marked noindex', () => {
  for (const dir of ['login', 'signup/client', 'signup/practitioner', 'account', 'practitioner', 'admin', 'reset-password', 'version']) {
    const files = [`app/${dir}/layout.jsx`, `app/${dir}/page.jsx`].filter((f) => existsSync(join(root, f)));
    assert.ok(files.some((f) => read(f).includes('privateMeta(')), `app/${dir} should use privateMeta`);
  }
});

test('the share image is a 1200 by 630 PNG', () => {
  const bytes = readFileSync(join(root, 'public/images/anteroom-share.png'));
  assert.equal(bytes.subarray(1, 4).toString('latin1'), 'PNG');
  assert.equal(bytes.readUInt32BE(16), 1200);
  assert.equal(bytes.readUInt32BE(20), 630);
});

test('security headers are set', async () => {
  const require = createRequire(import.meta.url);
  const config = require(join(root, 'next.config.js'));
  const rules = await config.headers();
  const headers = Object.fromEntries(rules[0].headers.map((h) => [h.key.toLowerCase(), h.value]));
  assert.equal(headers['x-content-type-options'], 'nosniff');
  assert.ok(headers['x-frame-options']);
  const csp = headers['content-security-policy'] || headers['content-security-policy-report-only'];
  assert.ok(csp && csp.includes("frame-ancestors 'none'"), 'a Content-Security-Policy should be present');
});

test('every environment variable the code reads is explained in .env.local.example', () => {
  const documented = read('.env.local.example');
  const names = new Set();
  for (const file of [...sourceFiles, ...walk('lib'), 'next.config.js']) {
    for (const m of read(file).matchAll(/process\.env\.([A-Z0-9_]+)/g)) names.add(m[1]);
  }
  names.delete('NODE_ENV');
  const missing = [...names].filter((n) => !documented.includes(n));
  assert.deepEqual(missing, [], `Add these to .env.local.example: ${missing.join(', ')}`);
});

test('the CI build has a placeholder for every key a route reads the moment its file loads', () => {
  // `next build` loads every API route once. A route that sets up a client at the
  // top of its file (not inside a function) throws if its key is missing, and
  // GitHub's build machine has no real keys. Every key read that way therefore
  // needs a placeholder in the env block of .github/workflows/ci.yml.
  const ci = read('.github/workflows/ci.yml');
  const missing = [];
  for (const file of [...sourceFiles.filter((f) => /\/route\.js$/.test(f)), ...walk('lib').filter((f) => f.endsWith('.js'))]) {
    const lines = read(file).split('\n');
    lines.forEach((line, i) => {
      if (!/^(const|let|var|export const) .*(createClient|new Anthropic)\(/.test(line)) return;
      let statement = '';
      let depth = 0;
      for (let j = i; j < lines.length; j++) {
        statement += `${lines[j]}\n`;
        depth += (lines[j].match(/\(/g) || []).length - (lines[j].match(/\)/g) || []).length;
        if (depth <= 0) break;
      }
      for (const m of statement.matchAll(/process\.env\.([A-Z0-9_]+)/g)) {
        if (!new RegExp(`^\\s+${m[1]}:`, 'm').test(ci)) missing.push(`${m[1]} (read at the top of ${file})`);
      }
    });
  }
  assert.deepEqual(missing, [], `Add a placeholder for each to the env block in .github/workflows/ci.yml: ${missing.join(', ')}`);
});

test('the invite-only sign-up migration comes with a rollback', () => {
  const dir = readdirSync(join(root, 'supabase-migrations'));
  assert.ok(dir.some((f) => /invite_only_signup\.sql$/.test(f)));
  assert.ok(dir.some((f) => /invite_only_signup_rollback\.sql$/.test(f)));
});

// ---------------------------------------------------------------------
// Part 2: a running copy of the site (only when SMOKE_URL is set)
// ---------------------------------------------------------------------

const base = (process.env.SMOKE_URL || '').replace(/\/$/, '');
const live = { skip: base ? false : 'set SMOKE_URL to check a running site' };

async function get(path, options) {
  const res = await fetch(`${base}${path}`, options);
  return { status: res.status, headers: res.headers, text: await res.text() };
}

function decode(html) {
  return html
    .replace(/&#x27;|&apos;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

const titleOf = (html) => decode((html.match(/<title[^>]*>([^<]*)<\/title>/) || [])[1] || '');

test('the homepage is real HTML before any script runs', live, async () => {
  const { status, headers, text } = await get('/');
  assert.equal(status, 200);
  assert.match(headers.get('content-type'), /text\/html/);
  const html = decode(text);
  assert.ok(html.includes('Find out where you stand'), 'the hero headline should be in the first response');
  assert.ok(html.includes('Start the free check'), 'the main button should be in the first response');
  assert.equal(titleOf(text), siteConst('HOME_TITLE'));
  assert.match(text, /rel="canonical"/);
  assert.match(text, /property="og:image"/);
  assert.match(text, /name="twitter:card"/);
  assert.match(text, /application\/ld\+json/);
  assert.match(text, /"@type":"Organization"/);
  assert.ok(!text.includes('ar-cookie'), 'there should be no cookie banner');
  assert.match(text, /data-build="v\d+"/);
});

test('the help page has every answer in the HTML', live, async () => {
  const source = read('app/help/faqs.js');
  const { FAQS } = await import(`data:text/javascript;charset=utf-8,${encodeURIComponent(source)}`);
  const { status, text } = await get('/help');
  assert.equal(status, 200);
  const html = decode(text);
  for (const { q, a } of FAQS) {
    assert.ok(html.includes(q), `missing question: ${q}`);
    assert.ok(html.includes(a), `missing answer to: ${q}`);
  }
  assert.match(text, /"@type":"FAQPage"/);
});

test('every public page answers with its own title', live, async () => {
  const seen = new Map();
  for (const path of publicPaths()) {
    const { status, text } = await get(path);
    assert.equal(status, 200, `${path} should answer 200`);
    const title = titleOf(text);
    assert.ok(title, `${path} should have a title`);
    assert.ok(!seen.has(title), `${path} repeats the title of ${seen.get(title)}`);
    seen.set(title, path);
    assert.ok(!/AnteRoom \| AnteRoom/.test(title), `${path} doubles the brand name in its title`);
  }
});

test('robots.txt and sitemap.xml are served', live, async () => {
  const robots = await get('/robots.txt');
  assert.equal(robots.status, 200);
  assert.match(robots.text, /Disallow: \/api\//);
  assert.match(robots.text, /Sitemap: /);
  const sitemap = await get('/sitemap.xml');
  assert.equal(sitemap.status, 200);
  for (const path of publicPaths()) {
    const loc = path === '/' ? '/</loc>' : `${path}</loc>`;
    assert.ok(sitemap.text.includes(loc), `sitemap should list ${path}`);
  }
});

test('the version page shows the build and asks not to be indexed', live, async () => {
  const { status, text } = await get('/version');
  assert.equal(status, 200);
  assert.ok(text.includes(read('lib/build.js').match(/BUILD_STAMP = '(v\d+)'/)[1]));
  assert.match(text, /name="robots" content="noindex/);
});

test('an unknown address returns a real 404', live, async () => {
  const { status } = await get('/this-page-does-not-exist');
  assert.equal(status, 404);
});

test('pages are served with the security headers', live, async () => {
  const { headers } = await get('/');
  assert.equal(headers.get('x-content-type-options'), 'nosniff');
  assert.ok(headers.get('x-frame-options'));
  assert.ok(headers.get('content-security-policy') || headers.get('content-security-policy-report-only'));
});

test('the contact route turns away an empty message', live, async () => {
  const { status } = await get('/api/contact', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind: 'contact', email: 'not-an-email', message: '' }),
  });
  assert.equal(status, 400);
});
