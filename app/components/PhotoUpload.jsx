'use client';

import { useState, useEffect, useRef } from 'react';
import PractitionerAvatar from './PractitionerAvatar';
import {
  AVATAR_SIZE,
  AVATAR_MAX_PICK_BYTES,
  AVATAR_MAX_UPLOAD_BYTES,
  AVATAR_PICK_TYPES,
  squareLayout,
} from '../../lib/avatar';

// Reads a picture file in the browser. createImageBitmap is the fast path;
// an <img> element is the fallback for older browsers.
async function decode(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file);
    } catch {
      // fall through to the <img> route
    }
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('unreadable')); };
    img.src = url;
  });
}

// Redraws the picture on a square white canvas and returns it as a small JPEG.
// 'fit' keeps the whole picture (logos), 'fill' fills the square (head shots).
async function toSquareJpeg(file, mode) {
  const source = await decode(file);
  try {
    const width = source.naturalWidth || source.width;
    const height = source.naturalHeight || source.height;
    const layout = squareLayout(width, height, AVATAR_SIZE, mode);
    if (!layout) throw new Error('unreadable');

    const canvas = document.createElement('canvas');
    canvas.width = AVATAR_SIZE;
    canvas.height = AVATAR_SIZE;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, AVATAR_SIZE, AVATAR_SIZE);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, layout.dx, layout.dy, layout.dw, layout.dh);

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
    if (!blob || blob.size > AVATAR_MAX_UPLOAD_BYTES) throw new Error('unreadable');
    return blob;
  } finally {
    if (typeof source.close === 'function') source.close();
  }
}

// Pick a picture, see it as a square, choose whole picture or fill, then use it.
//
//   value     the current picture's link ('' for none)
//   name      the person's name, for the initials shown when there is no picture
//   upload    async (blob) => the link of the stored picture. The caller decides
//             where it goes, so the profile page and the admin page can share this.
//   onChange  called with the new link, or '' when the picture is removed
//   savedTick a number the page raises each time its own Save works, which clears
//             the "click Save to keep it" reminder (it has been kept by then)
//
// Nothing is saved to the profile here. The page's own Save button does that.
export default function PhotoUpload({ value, name, upload, onChange, savedTick }) {
  const [mode, setMode] = useState('fit');
  const [file, setFile] = useState(null);
  const [blob, setBlob] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [ready, setReady] = useState(false);
  const inputRef = useRef(null);

  // Once the page has saved, the picture is kept, so stop asking for a save.
  useEffect(() => {
    setReady(false);
  }, [savedTick]);

  // Redraw whenever a new file is chosen or the mode is switched.
  useEffect(() => {
    if (!file) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const out = await toSquareJpeg(file, mode);
        if (cancelled) return;
        setBlob(out);
        setPreviewUrl(URL.createObjectURL(out));
        setError(null);
      } catch {
        if (cancelled) return;
        setBlob(null);
        setPreviewUrl('');
        setError('We could not read that picture. Please try a JPG, PNG or WebP file.');
      }
    })();
    return () => { cancelled = true; };
  }, [file, mode]);

  // Let go of the old preview whenever it changes, and when the page closes.
  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

  function handlePick(e) {
    const picked = e.target.files && e.target.files[0];
    e.target.value = ''; // so choosing the same file again still counts
    setReady(false);
    if (!picked) return;
    if (!AVATAR_PICK_TYPES.includes(picked.type)) {
      setError('Please choose a JPG, PNG or WebP picture.');
      return;
    }
    if (picked.size > AVATAR_MAX_PICK_BYTES) {
      setError('That file is too big. Please choose one under 10 MB.');
      return;
    }
    setError(null);
    setBlob(null);
    setPreviewUrl('');
    setFile(picked);
  }

  function handleCancel() {
    setFile(null);
    setBlob(null);
    setPreviewUrl('');
    setError(null);
  }

  async function handleUse() {
    if (!blob) return;
    setBusy(true);
    setError(null);
    try {
      const link = await upload(blob);
      onChange(link);
      handleCancel();
      setReady(true);
    } catch (err) {
      console.error('Picture upload failed:', err);
      setError('We could not upload that picture just now. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  const choosing = Boolean(file);

  return (
    <div className="ar-photo">
      <span className="ar-label" id="photo-label">Photo or logo</span>
      <div className="ar-photo-row">
        <PractitionerAvatar url={previewUrl || value} name={name} size={72} />
        <div className="ar-photo-controls">
          {!choosing ? (
            <div className="ar-photo-buttons">
              <button type="button" className="ar-btn-ghost" style={{ width: 'auto' }} onClick={() => inputRef.current && inputRef.current.click()}>
                {value ? 'Change picture' : 'Choose a picture'}
              </button>
              {value && (
                <button type="button" className="ar-btn-ghost" style={{ width: 'auto' }} onClick={() => { setReady(false); onChange(''); }}>
                  Remove
                </button>
              )}
            </div>
          ) : (
            <>
              <div role="radiogroup" aria-label="How to fit the picture" className="ar-photo-modes">
                <label className={mode === 'fit' ? 'on' : ''}>
                  <input type="radio" name="photo-mode" checked={mode === 'fit'} onChange={() => setMode('fit')} />
                  Whole picture <span>best for logos</span>
                </label>
                <label className={mode === 'fill' ? 'on' : ''}>
                  <input type="radio" name="photo-mode" checked={mode === 'fill'} onChange={() => setMode('fill')} />
                  Fill the square <span>best for photos</span>
                </label>
              </div>
              <div className="ar-photo-buttons">
                <button type="button" className="ar-btn-primary" style={{ width: 'auto' }} onClick={handleUse} disabled={busy || !blob}>
                  {busy ? 'Uploading...' : 'Use this picture'}
                </button>
                <button type="button" className="ar-btn-ghost" style={{ width: 'auto' }} onClick={handleCancel} disabled={busy}>
                  Cancel
                </button>
              </div>
            </>
          )}
          <input
            ref={inputRef}
            type="file"
            accept={AVATAR_PICK_TYPES.join(',')}
            onChange={handlePick}
            hidden
            aria-labelledby="photo-label"
            data-testid="photo-input"
          />
        </div>
      </div>
      <p className="ar-photo-hint">
        A square picture works best. JPG, PNG or WebP, any size. We shrink it for you.
      </p>
      {error && <p role="alert" className="ar-photo-error">{error}</p>}
      {ready && <p className="ar-photo-ready">Picture ready. Click Save to keep it.</p>}
    </div>
  );
}
