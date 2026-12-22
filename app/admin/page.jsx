'use client';

import { useState, useEffect, useCallback } from 'react';
import Header from '../components/Header';
import PageHead from '../components/PageHead';
import Footer from '../components/Footer';
import AddressAutocomplete from '../components/AddressAutocomplete';
import AutoTextarea from '../components/AutoTextarea';
import PhotoUpload from '../components/PhotoUpload';
import PractitionerAvatar from '../components/PractitionerAvatar';
import { PractitionerCard } from '../components/Home';
import { supabase } from '../../lib/supabase';
import { SPECIALTIES } from '../../lib/specialties';
import { initialsOf } from '../../lib/avatar';

// The admin page: see every practitioner, edit any profile, upload a picture
// for them, and show or hide them on the site. It only does anything for a
// login listed in ADMIN_EMAILS. The page itself holds no secrets: every read and
// write goes through /api/admin/*, which checks the login again on the server.

function draftFrom(p) {
  return {
    name: p.name || '',
    firm: p.firm || '',
    bio: p.bio || '',
    suburb: p.suburb || '',
    lat: p.lat ?? null,
    lng: p.lng ?? null,
    // Same rule as the directors' list: the profile's own tags win, and the
    // specialties ticked at sign-up are the fallback.
    tags: (p.tags && p.tags.length) ? p.tags : (p.specialties || []),
    avatar_url: p.avatar_url || '',
    phone: p.phone || '',
    contact_preference: p.contact_preference || 'either',
    verified: !!p.verified,
  };
}

// The same card directors see, built from what is in the form right now.
function previewFor(p, d) {
  return {
    name: d.name || 'Name',
    firm: d.firm || 'Firm',
    title: p.practitioner_type || 'Category not set',
    verified: d.verified,
    suburb: d.suburb,
    bio: d.bio,
    tags: d.tags,
    avatar_url: d.avatar_url,
    initials: initialsOf(d.name),
    contact_preference: d.contact_preference,
  };
}

export default function AdminPage() {
  const [status, setStatus] = useState('loading'); // loading, signed-out, not-admin, error, ready
  const [loginEmail, setLoginEmail] = useState('');
  const [rows, setRows] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null); // { type: 'ok' | 'error', text }
  // Raised on every successful save, so the picture box can drop its reminder.
  const [savedTick, setSavedTick] = useState(0);

  // A fresh token for every call, so a long session does not use an expired one.
  const authHeaders = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    return session ? { Authorization: `Bearer ${session.access_token}` } : null;
  }, []);

  const load = useCallback(async () => {
    setStatus('loading');
    try {
      const headers = await authHeaders();
      if (!headers) { setStatus('signed-out'); return; }
      const res = await fetch('/api/admin/practitioners', { headers });
      if (res.status === 401) { setStatus('signed-out'); return; }
      if (res.status === 403) {
        const body = await res.json().catch(() => ({}));
        setLoginEmail(body.email || '');
        setStatus('not-admin');
        return;
      }
      if (!res.ok) { setStatus('error'); return; }
      const body = await res.json();
      setRows(body.practitioners || []);
      setStatus('ready');
    } catch {
      setStatus('error');
    }
  }, [authHeaders]);

  useEffect(() => { load(); }, [load]);

  const selected = rows.find((r) => r.id === selectedId) || null;

  function choose(p) {
    setSelectedId(p.id);
    setDraft(draftFrom(p));
    setMessage(null);
  }

  const set = (key, value) => setDraft((d) => ({ ...d, [key]: value }));
  const toggleTag = (tag) => setDraft((d) => ({
    ...d,
    tags: d.tags.includes(tag) ? d.tags.filter((t) => t !== tag) : [...d.tags, tag],
  }));

  // The server stores the file for whichever practitioner is open, then the
  // Save button puts the returned link on their profile.
  async function uploadPicture(blob) {
    const headers = await authHeaders();
    if (!headers) throw new Error('Not signed in');
    const form = new FormData();
    form.append('practitionerId', selectedId);
    form.append('file', blob, 'picture.jpg');
    const res = await fetch('/api/admin/avatar', { method: 'POST', headers, body: form });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || !body.url) throw new Error(body.error || 'Upload failed');
    return body.url;
  }

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      const headers = await authHeaders();
      if (!headers) { setStatus('signed-out'); return; }
      const res = await fetch('/api/admin/practitioners', {
        method: 'PATCH',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: selectedId, fields: draft }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage({ type: 'error', text: body.error || 'Could not save that.' });
        return;
      }
      setRows((list) => list.map((r) => (r.id === selectedId ? { ...r, ...body.practitioner } : r)));
      setDraft(draftFrom(body.practitioner));
      setMessage({ type: 'ok', text: 'Saved.' });
      setSavedTick((n) => n + 1);
    } catch {
      setMessage({ type: 'error', text: 'Could not save that. Check your connection and try again.' });
    } finally {
      setSaving(false);
    }
  }

  function shell(children, head = { title: 'Practitioners' }) {
    return (
      <div className="ar-root">
        <Header tone="dark" />
        <main>
          <PageHead eyebrow="Admin" tone="dark" title={head.title} lead={head.lead} />
          <div className="ar-section">{children}</div>
        </main>
        <Footer />
      </div>
    );
  }

  if (status === 'loading') return shell(<p style={{ color: 'var(--ink-soft)' }}>Loading...</p>);

  if (status === 'signed-out') {
    return shell(
      <div className="ar-card" style={{ maxWidth: 460 }}>
        <p className="ar-admin-note">Log in with your admin account to use this page.</p>
        <a href="/login" className="ar-btn-primary" style={{ display: 'inline-block', width: 'auto', textDecoration: 'none', textAlign: 'center' }}>Log in</a>
      </div>,
      { title: 'Admin' }
    );
  }

  if (status === 'not-admin') {
    return shell(
      <div className="ar-card" style={{ maxWidth: 520 }}>
        <p className="ar-admin-note">
          You are logged in as <strong>{loginEmail || 'an account without an email'}</strong>, which is not on the admin list.
          To allow it, add that address to <code>ADMIN_EMAILS</code> in Vercel (Settings, then Environment Variables),
          redeploy, and reload this page. Or log in with an account that is already on the list.
        </p>
      </div>,
      { title: 'This login is not an admin' }
    );
  }

  if (status === 'error') {
    return shell(
      <div className="ar-card" style={{ maxWidth: 460 }}>
        <p className="ar-admin-note">Something went wrong loading the practitioners.</p>
        <button type="button" className="ar-btn-primary" style={{ width: 'auto' }} onClick={load}>Try again</button>
      </div>,
      { title: 'Could not load' }
    );
  }

  return shell(
    <>
      <div className="ar-admin-grid">
        <div className="ar-admin-list" role="group" aria-label="Practitioners">
          {rows.length === 0 && <p className="ar-admin-note">No practitioners yet.</p>}
          {rows.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`ar-admin-row${p.id === selectedId ? ' active' : ''}`}
              onClick={() => choose(p)}
              aria-current={p.id === selectedId ? 'true' : undefined}
            >
              <PractitionerAvatar url={p.avatar_url} name={p.name} size={36} />
              <span className="ar-admin-row-text">
                <div className="ar-admin-row-name">{p.name || 'No name'}</div>
                <div className="ar-admin-row-sub">{p.firm || p.email || 'No firm'}</div>
              </span>
              <span className={`ar-admin-badge ${p.verified ? 'live' : 'hidden'}`}>{p.verified ? 'Shown' : 'Hidden'}</span>
            </button>
          ))}
        </div>

        <div>
          {!selected || !draft ? (
            <p className="ar-admin-note">Choose a practitioner on the left.</p>
          ) : (
            <div className="ar-admin-edit-grid">
              <form className="ar-card" onSubmit={handleSave} aria-label={`Edit ${selected.name || 'practitioner'}`}>
                <div className="ar-admin-note" style={{ lineHeight: 1.6, marginBottom: '0.5rem' }}>
                  <div><strong>Login email:</strong> {selected.email || 'Not found'}</div>
                  <div><strong>Category:</strong> {selected.practitioner_type || 'Not set'}</div>
                  <div><strong>Registration number:</strong> {selected.registration_number || 'Not set'}</div>
                </div>

                <label className="ar-label" htmlFor="admin-name">Name</label>
                <input id="admin-name" className="ar-input" value={draft.name} onChange={(e) => set('name', e.target.value)} style={{ marginBottom: '1rem' }} />

                <label className="ar-label" htmlFor="admin-firm">Firm</label>
                <input id="admin-firm" className="ar-input" value={draft.firm} onChange={(e) => set('firm', e.target.value)} style={{ marginBottom: '1rem' }} />

                <label className="ar-label" htmlFor="admin-bio">Short bio</label>
                <AutoTextarea id="admin-bio" rows={4} value={draft.bio} onChange={(e) => set('bio', e.target.value)} />
                <p className="ar-admin-note" style={{ fontSize: 'var(--text-xs)', margin: '0.3rem 0 1rem' }}>
                  {draft.bio.length} of 1200 characters. Directors see the first few lines on the card and can open the rest with Read full bio.
                </p>

                <span className="ar-label">Firm address</span>
                <AddressAutocomplete
                  value={draft.suburb}
                  onChange={({ address, lat, lng }) => {
                    setDraft((d) => ({ ...d, suburb: address, lat: lat || d.lat, lng: lng || d.lng }));
                  }}
                />
                <p className="ar-admin-note" style={{ fontSize: 'var(--text-xs)', margin: '0.3rem 0 1rem' }}>
                  Search, then click a result so the map pin is set.{' '}
                  {draft.lat && draft.lng ? 'A map pin is set.' : 'No map pin yet.'}
                </p>

                <label className="ar-label" htmlFor="admin-phone">Phone</label>
                <input id="admin-phone" className="ar-input" type="tel" value={draft.phone} onChange={(e) => set('phone', e.target.value)} style={{ marginBottom: '1rem' }} />

                <span className="ar-label">If a director wants to reach out, they prefer...</span>
                <div style={{ display: 'flex', gap: '0.6rem', marginBottom: '1.25rem' }}>
                  {[
                    { value: 'email', label: 'Email' },
                    { value: 'call', label: 'A call' },
                    { value: 'either', label: 'Either' },
                  ].map((opt) => (
                    <label key={opt.value} className="ar-checkbox-row" style={{ margin: 0, flex: '1 1 auto', justifyContent: 'center', alignItems: 'center', whiteSpace: 'nowrap', border: '1px solid var(--line)', borderRadius: 'var(--radius-md)', padding: '0.5rem 0.4rem', background: draft.contact_preference === opt.value ? 'var(--brand-tint)' : 'transparent' }}>
                      <input type="radio" name="admin-contact" value={opt.value} checked={draft.contact_preference === opt.value} onChange={() => set('contact_preference', opt.value)} />
                      {opt.label}
                    </label>
                  ))}
                </div>

                <span className="ar-label">Specialties</span>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', marginBottom: '1.25rem' }}>
                  {SPECIALTIES.map((s) => (
                    <label key={s} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: 'var(--text-sm)' }}>
                      <input type="checkbox" checked={draft.tags.includes(s)} onChange={() => toggleTag(s)} />
                      {s}
                    </label>
                  ))}
                </div>

                <PhotoUpload
                  key={selected.id}
                  value={draft.avatar_url}
                  name={draft.name}
                  upload={uploadPicture}
                  onChange={(url) => set('avatar_url', url)}
                  savedTick={savedTick}
                />

                <label className="ar-checkbox-row" style={{ marginBottom: '1.25rem' }}>
                  <input type="checkbox" checked={draft.verified} onChange={(e) => set('verified', e.target.checked)} style={{ marginTop: '0.15rem' }} />
                  <span>
                    <strong>Show this practitioner to directors.</strong> Untick to hide them from the site without deleting anything.
                  </span>
                </label>

                {message && (
                  <p role={message.type === 'error' ? 'alert' : 'status'} style={{ color: message.type === 'error' ? 'var(--clay)' : 'var(--sage)', fontSize: 'var(--text-sm)', margin: '0 0 1rem' }}>
                    {message.text}
                  </p>
                )}

                <div>
                  <button type="submit" className="ar-btn-primary" style={{ width: 'auto' }} disabled={saving}>
                    {saving ? 'Saving...' : 'Save changes'}
                  </button>
                </div>
              </form>

              <div className="ar-profile-preview">
                <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-soft)', fontWeight: 600, marginBottom: '0.5rem' }}>
                  Live preview
                </p>
                <PractitionerCard p={previewFor(selected, draft)} onBook={() => {}} />
              </div>
            </div>
          )}
        </div>
      </div>
    </>,
    { title: 'Practitioners', lead: `Edit any profile, upload their picture, or hide them from directors. ${rows.length} in total.` }
  );
}
