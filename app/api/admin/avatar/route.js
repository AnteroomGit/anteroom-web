import { db, requireAdmin, isUuid } from '../../../../lib/adminAuth';
import { AVATAR_BUCKET, AVATAR_MAX_UPLOAD_BYTES, avatarPath } from '../../../../lib/avatar';

// Stores a picture for any practitioner. The admin page has already shrunk it
// to a small JPEG, and this route checks that is what it really is before
// saving it, because the service role is not held to the bucket's rules.
// It returns the picture's public link. The admin page's Save button is what
// puts that link on the profile.

export async function POST(request) {
  const gate = await requireAdmin(request);
  if (gate.response) return gate.response;

  let form;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ error: 'That upload could not be read.' }, { status: 400 });
  }

  const practitionerId = String(form.get('practitionerId') || '');
  const file = form.get('file');
  if (!isUuid(practitionerId)) {
    return Response.json({ error: 'Missing practitioner id.' }, { status: 400 });
  }
  if (!file || typeof file === 'string' || typeof file.arrayBuffer !== 'function') {
    return Response.json({ error: 'No picture was sent.' }, { status: 400 });
  }
  if (file.size > AVATAR_MAX_UPLOAD_BYTES) {
    return Response.json({ error: 'That picture is too big.' }, { status: 413 });
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  const isJpeg = bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (file.type !== 'image/jpeg' || !isJpeg) {
    return Response.json({ error: 'The picture has to come from the upload button.' }, { status: 415 });
  }

  const { data: row, error: lookupError } = await db()
    .from('practitioners')
    .select('id')
    .eq('id', practitionerId)
    .maybeSingle();
  if (lookupError) {
    console.error('Admin: could not check the practitioner:', lookupError);
    return Response.json({ error: 'Could not upload that.' }, { status: 500 });
  }
  if (!row) return Response.json({ error: 'No practitioner with that id.' }, { status: 404 });

  const path = avatarPath(practitionerId);
  const { error: uploadError } = await db().storage.from(AVATAR_BUCKET).upload(path, bytes, {
    contentType: 'image/jpeg',
    cacheControl: '31536000',
    upsert: false,
  });
  if (uploadError) {
    console.error('Admin: picture upload failed:', uploadError);
    return Response.json({ error: 'Could not upload that.' }, { status: 500 });
  }

  const { data } = db().storage.from(AVATAR_BUCKET).getPublicUrl(path);
  return Response.json({ url: data.publicUrl });
}
