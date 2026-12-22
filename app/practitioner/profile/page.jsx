'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Header from '../../components/Header';
import PageHead from '../../components/PageHead';
import Footer from '../../components/Footer';
import PractitionerAccountNav from '../../components/PractitionerAccountNav';
import AddressAutocomplete from '../../components/AddressAutocomplete';
import AutoTextarea from '../../components/AutoTextarea';
import PhotoUpload from '../../components/PhotoUpload';
import { supabase } from '../../../lib/supabase';
import { refreshAccount } from '../../../lib/account';
import { AVATAR_BUCKET, avatarPath, initialsOf } from '../../../lib/avatar';
import { PractitionerCard } from '../../components/Home';
import { SPECIALTIES } from '../../../lib/specialties';
import { describeNext } from '../../../lib/availability';

export default function PractitionerProfile() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState('');
  const [firm, setFirm] = useState('');
  const [bio, setBio] = useState('');
  const [address, setAddress] = useState('');
  const [lat, setLat] = useState(null);
  const [lng, setLng] = useState(null);
  const [tags, setTags] = useState([]);
  const [avatarUrl, setAvatarUrl] = useState('');
  const [phone, setPhone] = useState('');
  const [contactPreference, setContactPreference] = useState('either');
  const [verified, setVerified] = useState(false);
  // Read-only, shown but never editable here -- see the file comments in
  // the SQL migration and tonight's build notes for why: these are
  // exactly what gets checked against ASIC before verified is set true,
  // so a self-service edit with no re-check would quietly undermine
  // what the verified badge is supposed to mean.
  const [practitionerType, setPractitionerType] = useState('');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [saved, setSaved] = useState(false);
  // Raised on every successful save, so the picture box can drop its reminder.
  const [savedTick, setSavedTick] = useState(0);
  const [nextTime, setNextTime] = useState('');
  const [error, setError] = useState(null);

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        router.push('/login');
        return;
      }
      const { data: profile } = await supabase.from('practitioners').select('*').eq('id', user.id).maybeSingle();
      if (profile) {
        setName(profile.name || '');
        setFirm(profile.firm || '');
        setBio(profile.bio || '');
        setAddress(profile.suburb || '');
        setLat(profile.lat || null);
        setLng(profile.lng || null);
        // Until a profile has been saved once, show what was ticked at signup.
        setTags((profile.tags && profile.tags.length) ? profile.tags : (profile.specialties || []));
        setAvatarUrl(profile.avatar_url || '');
        setPhone(profile.phone || '');
        setContactPreference(profile.contact_preference || 'either');
        setVerified(!!profile.verified);
        setPractitionerType(profile.practitioner_type || '');
        setRegistrationNumber(profile.registration_number || '');
        setNextTime(describeNext(profile.availability, new Date()));
      }
      setLoading(false);
    }
    load();
  }, [router]);

  function toggleTag(tag) {
    setTags((t) => (t.includes(tag) ? t.filter((x) => x !== tag) : [...t, tag]));
  }

  // Stores the shrunk picture in the "avatars" bucket, in a folder named after
  // this account, and returns its public link. The page's Save button then
  // keeps that link on the profile.
  async function uploadAvatar(blob) {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Not signed in');
    const path = avatarPath(user.id);
    const { error: uploadError } = await supabase.storage.from(AVATAR_BUCKET).upload(path, blob, {
      contentType: 'image/jpeg',
      cacheControl: '31536000',
      upsert: false,
    });
    if (uploadError) throw uploadError;
    const { data } = supabase.storage.from(AVATAR_BUCKET).getPublicUrl(path);
    return data.publicUrl;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSaved(false);
    setError(null);

    const { data: { user } } = await supabase.auth.getUser();
    const { error: saveError } = await supabase.from('practitioners').upsert(
      { id: user.id, name, firm, bio, suburb: address, lat, lng, tags, avatar_url: avatarUrl, phone, contact_preference: contactPreference },
      { onConflict: 'id' }
    );

    if (saveError) {
      console.error('Practitioner profile save failed:', saveError);
      setError('We could not save your profile just now. Please try again.');
    } else {
      setSaved(true);
      setSavedTick((n) => n + 1);
      // The header shows your name, so tell it the name may have changed.
      refreshAccount();
    }
  }

  if (loading) {
    return (
      <div className="ar-root">
        <Header tone="dark" />
        <main>
          <PageHead eyebrow="Your practice" tone="dark" title="Your profile" />
          <div className="ar-account-layout">
            <PractitionerAccountNav active="profile" />
            <p style={{ color: 'var(--ink-soft)' }}>Loading...</p>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  // Fed to the exact same PractitionerCard directors actually see, so
  // this preview can never quietly drift out of sync with reality --
  // it's the real component, not a second copy of it.
  const previewPractitioner = {
    name: name || 'Your name', firm: firm || 'Your firm', title: practitionerType || 'Category not set',
    verified, suburb: address || 'Address not set', bio, tags,
    avatar_url: avatarUrl, initials: initialsOf(name), contact_preference: contactPreference,
    next: nextTime,
  };

  return (
    <div className="ar-root">
      <Header tone="dark" />
      <main>
        <PageHead eyebrow="Your practice" tone="dark" title="Your profile" lead="This is what directors see when your profile appears in search results." />
        <div className="ar-account-layout">
          <PractitionerAccountNav active="profile" />
          <div>
            <div className="ar-profile-grid">
              <div className="ar-card">
                <p className="ar-tag" style={{ color: verified ? 'var(--sage)' : 'var(--amber)', marginBottom: '0.5rem', display: 'inline-block' }}>
                  {verified ? 'Verified' : 'Awaiting verification'}
                </p>
                <div style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-soft)', marginBottom: '1.25rem', lineHeight: 1.6 }}>
                  <div><strong>Category on file:</strong> {practitionerType || 'Not set'}</div>
                  <div><strong>Registration number on file:</strong> {registrationNumber || 'Not set'}</div>
                  <div style={{ fontSize: 'var(--text-xs)', marginTop: '0.3rem' }}>
                    Need to correct either of these? Get in touch via <a href="/contact" style={{ color: 'var(--brand)' }}>Contact</a> rather than editing directly, since both are checked against ASIC before verification.
                  </div>
                </div>

                <form onSubmit={handleSubmit}>
                  <label className="ar-label">Name</label>
                  <input className="ar-input" value={name} onChange={(e) => setName(e.target.value)} style={{ marginBottom: '1rem' }} />

                  <label className="ar-label">Firm</label>
                  <input className="ar-input" value={firm} onChange={(e) => setFirm(e.target.value)} style={{ marginBottom: '1rem' }} />

                  <label className="ar-label">Short bio</label>
                  <AutoTextarea rows={4} value={bio} onChange={(e) => setBio(e.target.value)} style={{ marginBottom: '1rem' }} />

                  <label className="ar-label">Firm address</label>
                  <AddressAutocomplete
                    value={address}
                    onChange={({ address: a, lat: newLat, lng: newLng }) => { setAddress(a); if (newLat) setLat(newLat); if (newLng) setLng(newLng); }}
                  />
                  <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-soft)', margin: '0.35rem 0 1rem' }}>
                    Moved firms? Just search and select the new address here. It updates the moment you save.
                  </p>

                  <label className="ar-label">Phone</label>
                  <input className="ar-input" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} style={{ marginBottom: '1rem' }} placeholder="Needed if you'd rather directors call" />

                  <label className="ar-label">If a director wants to reach out, you'd prefer...</label>
                  <div style={{ display: 'flex', gap: '0.6rem', marginBottom: '1.25rem' }}>
                    {[
                      { value: 'email', label: 'Email' },
                      { value: 'call', label: 'A call' },
                      { value: 'either', label: 'Either' },
                    ].map((opt) => (
                      <label key={opt.value} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', margin: 0, flex: '1 1 auto', justifyContent: 'center', whiteSpace: 'nowrap', fontSize: 'var(--text-sm)', border: '1px solid var(--line)', borderRadius: 'var(--radius-md)', padding: '0.5rem 0.4rem', background: contactPreference === opt.value ? 'var(--brand-tint)' : 'transparent' }}>
                        <input type="radio" name="contactPreference" value={opt.value} checked={contactPreference === opt.value} onChange={() => setContactPreference(opt.value)} />
                        {opt.label}
                      </label>
                    ))}
                  </div>

                  <label className="ar-label">Specialties</label>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', marginBottom: '1rem' }}>
                    {SPECIALTIES.map((s) => (
                      <label key={s} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: 'var(--text-sm)' }}>
                        <input type="checkbox" checked={tags.includes(s)} onChange={() => toggleTag(s)} />
                        {s}
                      </label>
                    ))}
                  </div>

                  <PhotoUpload value={avatarUrl} name={name} upload={uploadAvatar} onChange={setAvatarUrl} savedTick={savedTick} />

                  {error && <p style={{ color: 'var(--clay)', fontSize: 'var(--text-sm)', marginBottom: '1rem' }}>{error}</p>}

                  <button type="submit" className="ar-btn-primary">Save profile</button>
                  {saved && <span style={{ marginLeft: '0.75rem', fontSize: 'var(--text-sm)', color: 'var(--sage)' }}>Saved</span>}
                </form>
              </div>

              <div className="ar-profile-preview">
                <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-soft)', fontWeight: 600, marginBottom: '0.5rem' }}>
                  Live preview
                </p>
                <PractitionerCard p={previewPractitioner} onBook={() => {}} />
              </div>
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
