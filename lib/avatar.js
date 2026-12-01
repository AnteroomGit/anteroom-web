// Shared by the profile page, the admin page and the routes behind them.
// No imports on purpose, so the tests can load it on its own.

export const AVATAR_BUCKET = 'avatars';

// Every picture is redrawn on a square canvas this many pixels wide before it
// is uploaded. Cards show it at 46 pixels, so this stays sharp on any screen
// and a typical file ends up around 20 to 60 KB.
export const AVATAR_SIZE = 320;

// The biggest file a person may pick. It is only ever read in the browser and
// shrunk, never uploaded as it is.
export const AVATAR_MAX_PICK_BYTES = 10 * 1024 * 1024;

// The biggest file the storage bucket accepts. Matches the migration.
export const AVATAR_MAX_UPLOAD_BYTES = 512 * 1024;

// What a person may pick. HEIC (iPhone) and SVG are not read by every browser.
export const AVATAR_PICK_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

// Where an uploaded picture lives: a folder named after the practitioner, and
// a new file name each time, so a changed picture is never held back by an
// old copy a browser or CDN has remembered.
export function avatarPath(practitionerId, now = Date.now()) {
  return `${practitionerId}/${now}.jpg`;
}

// How a picture is placed on a square canvas.
//   fit   shows the whole picture with blank space around it. Right for logos.
//   fill  fills the square and trims the edges. Right for head shots.
// Returns where to draw it, or null if the size is not usable.
export function squareLayout(width, height, size, mode) {
  if (!(width > 0) || !(height > 0) || !(size > 0)) return null;
  const scale = mode === 'fill'
    ? Math.max(size / width, size / height)
    : Math.min(size / width, size / height);
  const dw = Math.round(width * scale);
  const dh = Math.round(height * scale);
  return { dx: Math.round((size - dw) / 2), dy: Math.round((size - dh) / 2), dw, dh };
}

// Up to two capital letters from a name, shown when there is no picture.
export function initialsOf(name) {
  return String(name || '').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';
}
