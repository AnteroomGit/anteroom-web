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
  const select = home.match(/\.select\('([^']*verified)'\)\s*\.eq\('verified', true\)/);
  assert.ok(select, 'the directors list query should be findable');
  for (const column of ['lat', 'lng', 'avatar_url', 'bio']) {
    assert.ok(select[1].split(/,\s*/).includes(column), `the directors list should ask for ${column}`);
  }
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
