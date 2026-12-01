'use client';

import { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import Header from '../../components/Header';
import Footer from '../../components/Footer';
import PractitionerAccountNav from '../../components/PractitionerAccountNav';
import AvailabilityEditor from '../../components/AvailabilityEditor';
import { supabase } from '../../../lib/supabase';
import {
  DEFAULT_HOURS_TEXT,
  MAX_DAYS_AHEAD,
  normalizeAvailability,
  serializeAvailability,
  hasSavedAvailability,
  checkAvailability,
  previewDays,
  nextAvailable,
  formatDayLong,
  timeZoneCity,
  localParts,
} from '../../../lib/availability';

// Where a practitioner chooses when directors can ask to speak with them.
// What they choose here is what the booking screen offers: see
// lib/availability.js for how the hours become times.
export default function PractitionerAvailability() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [draft, setDraft] = useState(() => normalizeAvailability(null));
  // True once this practitioner has saved hours of their own. Until then
  // directors see the default hours, and the page says so.
  const [hasSaved, setHasSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);
  const [now] = useState(() => new Date());

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        router.push('/login');
        return;
      }
      const { data, error } = await supabase.from('practitioners').select('id, availability').eq('id', user.id).maybeSingle();
      if (error) {
        // Most likely the availability column has not been added yet.
        console.error('Could not load availability:', error);
        setLoadError('We could not load your availability just now. Please try again in a moment.');
      } else if (!data) {
        setLoadError('We could not find a practitioner profile for this login.');
      } else {
        setDraft(normalizeAvailability(data.availability));
        setHasSaved(hasSavedAvailability(data.availability));
      }
      setLoading(false);
    }
    load();
  }, [router]);

  const problems = useMemo(() => checkAvailability(draft), [draft]);
  const days = useMemo(() => previewDays(draft, now, 5), [draft, now]);
  const next = useMemo(() => nextAvailable(draft, now), [draft, now]);

  function handleChange(updated) {
    setDraft(updated);
    setMessage(null);
  }

  async function handleSave(e) {
    e.preventDefault();
    setMessage(null);
    if (problems.some((p) => p.level === 'error')) {
      setMessage({ type: 'error', text: 'Please fix the problem above before saving.' });
      return;
    }
    setSaving(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        router.push('/login');
        return;
      }
      const payload = serializeAvailability(draft, localParts(new Date(), draft.timezone).dateISO);
      // select() so a save that changed no row (nothing matched) is not
      // reported as a success.
      const { data, error } = await supabase.from('practitioners').update({ availability: payload }).eq('id', user.id).select('id');
      if (error || !data || data.length === 0) {
        console.error('Availability save failed:', error);
        setMessage({ type: 'error', text: 'We could not save your availability just now. Please try again.' });
        return;
      }
      setDraft(normalizeAvailability(payload));
      setHasSaved(true);
      setMessage({ type: 'ok', text: 'Saved. Directors see these times from now on.' });
    } finally {
      setSaving(false);
    }
  }

  const shell = (inner) => (
    <div className="ar-root">
      <Header />
      <div className="ar-account-layout">
        <PractitionerAccountNav active="availability" />
        {inner}
      </div>
      <Footer />
    </div>
  );

  if (loading) return shell(<p style={{ color: 'var(--ink-soft)' }}>Loading...</p>);

  if (loadError) {
    return shell(
      <div>
        <h2 className="ar-h2" style={{ marginTop: 0 }}>Your availability</h2>
        <p role="alert" className="ar-error-text">{loadError}</p>
        <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-soft)' }}>
          If this keeps happening, get in touch via <a href="/contact" style={{ color: 'var(--brand)' }}>Contact</a>.
        </p>
      </div>
    );
  }

  return shell(
    <div>
      <h2 className="ar-h2" style={{ marginTop: 0 }}>Your availability</h2>
      <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-soft)', marginTop: '-0.5rem', marginBottom: '1.25rem', lineHeight: 1.55 }}>
        Choose when directors can ask to speak with you. These are requests, not bookings: you always
        confirm a time with the director yourself.
      </p>

      {!hasSaved && (
        <div className="ar-card" style={{ marginBottom: '1.25rem', borderLeft: '3px solid var(--amber)' }}>
          <p style={{ margin: 0, fontSize: 'var(--text-sm)' }}>
            You have not set your hours yet. Until you save, directors see {DEFAULT_HOURS_TEXT}.
          </p>
        </div>
      )}

      <div className="ar-profile-grid">
        <form className="ar-card" onSubmit={handleSave} noValidate>
          <AvailabilityEditor value={draft} onChange={handleChange} disabled={saving} />

          {problems.length > 0 && (
            <ul className="ar-avail-problems">
              {problems.map((p) => (
                <li key={p.text} role={p.level === 'error' ? 'alert' : undefined} className={p.level}>{p.text}</li>
              ))}
            </ul>
          )}

          {message && (
            <p role={message.type === 'error' ? 'alert' : 'status'} style={{ color: message.type === 'error' ? 'var(--clay)' : 'var(--sage)', fontSize: 'var(--text-sm)', margin: '0 0 1rem' }}>
              {message.text}
            </p>
          )}

          <button type="submit" className="ar-btn-primary" style={{ width: 'auto' }} disabled={saving}>
            {saving ? 'Saving...' : 'Save availability'}
          </button>
        </form>

        <div className="ar-profile-preview">
          <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-soft)', fontWeight: 600, marginBottom: '0.5rem' }}>
            What directors can ask for
          </p>
          <div className="ar-card">
            {next ? (
              <>
                <p className="ar-avail-next">Next available: {formatDayLong(next.dateISO)} at {next.label}</p>
                <ul className="ar-avail-preview-list">
                  {days.map((d) => (
                    <li key={d.dateISO}><strong>{d.day}</strong><span>{d.first} to {d.last}</span></li>
                  ))}
                </ul>
              </>
            ) : (
              <p style={{ margin: 0, fontSize: 'var(--text-sm)' }}>
                Nothing is open in the next {MAX_DAYS_AHEAD} days, so directors cannot ask for a time.
              </p>
            )}
            <p className="ar-avail-hint">
              Times are in {timeZoneCity(draft)} time. This is a preview of your changes until you save.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
