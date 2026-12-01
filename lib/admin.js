// Rules for the admin page and the routes behind it. No imports on purpose,
// so the tests can load this file on its own.

// ADMIN_EMAILS is a comma separated list of the logins allowed into /admin.
// Matching ignores capitals and stray spaces.
export function adminEmails(raw) {
  return String(raw || '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
}

// An empty or missing list means nobody is an admin, never everybody.
export function isAdminEmail(email, raw) {
  const wanted = String(email || '').trim().toLowerCase();
  return wanted !== '' && adminEmails(raw).includes(wanted);
}

// A link to a picture we host ourselves: the public "avatars" storage bucket,
// in a folder named after the practitioner. Anything else is refused, so a
// pasted link to somewhere else can never end up on a card.
export function isHostedAvatarUrl(url) {
  return typeof url === 'string'
    && url.length <= 400
    && /^https:\/\/[a-z0-9-]+\.supabase\.co\/storage\/v1\/object\/public\/avatars\/[0-9a-f-]{36}\/[A-Za-z0-9._-]+\.(jpg|jpeg|png|webp)$/i.test(url);
}

export const PROFILE_LIMITS = { name: 120, firm: 160, bio: 1200, suburb: 200, phone: 40 };
export const CONTACT_CHOICES = ['email', 'call', 'either'];

const LABELS = { name: 'Name', firm: 'Firm', bio: 'Bio', suburb: 'Address', phone: 'Phone' };
const MAX_TAGS = 12;
const MAX_TAG_LENGTH = 60;

function numberOrNull(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string' && value.trim() === '') return null;
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : undefined;
}

// Takes whatever the admin page sent and returns only the profile fields an
// admin may change, cleaned up, plus a list of problems in plain English.
// Anything not named here (the id, the registration number, the category,
// who the account belongs to) is ignored, so this route can never be used to
// change them.
export function cleanProfileFields(input) {
  const src = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const fields = {};
  const problems = [];

  for (const key of Object.keys(PROFILE_LIMITS)) {
    if (!(key in src)) continue;
    const raw = src[key];
    if (raw !== null && raw !== undefined && typeof raw !== 'string') {
      problems.push(`${LABELS[key]} must be text.`);
      continue;
    }
    const text = String(raw || '').replace(/\r\n/g, '\n').trim();
    if (text.length > PROFILE_LIMITS[key]) {
      problems.push(`${LABELS[key]} is too long (${PROFILE_LIMITS[key]} characters at most).`);
      continue;
    }
    if (text === '' && key === 'name') {
      problems.push('Name cannot be empty.');
      continue;
    }
    fields[key] = text === '' ? null : text;
  }

  if ('lat' in src || 'lng' in src) {
    const lat = numberOrNull(src.lat);
    const lng = numberOrNull(src.lng);
    if (lat === undefined || lng === undefined) {
      problems.push('The map position is not a number.');
    } else if ((lat === null) !== (lng === null)) {
      problems.push('Latitude and longitude go together.');
    } else if (lat !== null && (lat < -90 || lat > 90 || lng < -180 || lng > 180)) {
      problems.push('The map position is out of range.');
    } else {
      fields.lat = lat;
      fields.lng = lng;
    }
  }

  if ('tags' in src) {
    let ok = Array.isArray(src.tags) && src.tags.every((t) => typeof t === 'string');
    const tags = [];
    if (ok) {
      for (const t of src.tags) {
        const clean = t.trim();
        if (clean && !tags.includes(clean)) tags.push(clean);
      }
      ok = tags.length <= MAX_TAGS && tags.every((t) => t.length <= MAX_TAG_LENGTH);
    }
    if (ok) fields.tags = tags;
    else problems.push(`Specialties must be a short list (${MAX_TAGS} at most, each up to ${MAX_TAG_LENGTH} characters).`);
  }

  if ('avatar_url' in src) {
    const url = src.avatar_url;
    if (url === null || url === undefined || url === '') fields.avatar_url = null;
    else if (isHostedAvatarUrl(url)) fields.avatar_url = url;
    else problems.push('The picture has to be uploaded here, not linked from somewhere else.');
  }

  if ('contact_preference' in src) {
    if (CONTACT_CHOICES.includes(src.contact_preference)) fields.contact_preference = src.contact_preference;
    else problems.push('Contact preference must be email, call or either.');
  }

  if ('verified' in src) {
    if (typeof src.verified === 'boolean') fields.verified = src.verified;
    else problems.push('Shown on the site must be yes or no.');
  }

  return { fields, problems };
}
