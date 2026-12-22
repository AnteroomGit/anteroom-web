'use client';

import { useState, useEffect, useId } from 'react';
import { useRouter } from 'next/navigation';
import Header from '../../components/Header';
import PageHead from '../../components/PageHead';
import Footer from '../../components/Footer';
import AccountNav from '../../components/AccountNav';
import { REASONS } from '../../constants';
import { supabase } from '../../../lib/supabase';
import { ensureClientRow } from '../../../lib/ensureClient';
import { refreshAccount } from '../../../lib/account';

// Friendlier labels than the raw pathway keys stored on the appointment
// row (sbr, va, cvl, mvl, simple-close) -- keep in sync with PATHWAY_INFO
// in app/components/Home.jsx if a pathway is ever renamed there.
const PATHWAY_LABELS = {
  sbr: 'Small Business Restructuring',
  va: 'Voluntary Administration',
  cvl: 'Creditors Voluntary Liquidation',
  mvl: 'Members Voluntary Liquidation',
  'simple-close': 'Simple close',
};

export default function Profile() {
  const router = useRouter();
  const firstNameId = useId();
  const lastNameId = useId();
  const emailId = useId();
  const mobileId = useId();
  const reasonsLabelId = useId();
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [mobile, setMobile] = useState('');
  const [reasons, setReasons] = useState([]);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState(null);
  const [latestAppointment, setLatestAppointment] = useState(null);

  useEffect(() => {
    async function loadProfile() {
      const { data: { user } } = await supabase.auth.getUser();

      // Not logged in: send them to log in rather than showing an
      // empty or fake profile.
      if (!user) {
        router.push('/login');
        return;
      }

      setEmail(user.email);

      // Someone who signed in with Google or Apple can arrive with no client
      // row. Make one first (names seeded from their Google profile) so the
      // form below opens filled in rather than blank. If it was just made,
      // the header's cached name needs refreshing too.
      const ensured = await ensureClientRow(supabase, user);
      if (ensured.created) refreshAccount();

      const [{ data: profile }, { data: appointments }, { data: session }] = await Promise.all([
        // maybeSingle, not single -- a genuinely valid login with no
        // matching clients row (like an account created before the
        // signup trigger was fixed earlier tonight) should load a blank,
        // fillable profile, not throw a 406 and break the page.
        supabase.from('clients').select('*').eq('id', user.id).maybeSingle(),
        supabase.from('appointments').select('triage_summary, pathway, notice_type, notice_date, created_at')
          .eq('client_id', user.id).order('created_at', { ascending: false }).limit(1),
        // Falls back here when someone's completed the check but never
        // booked anyone -- previously this page had nothing to show in
        // that case at all.
        supabase.from('triage_sessions').select('answers, summary, pathway, updated_at').eq('client_id', user.id).maybeSingle(),
      ]);

      if (profile) {
        setFirstName(profile.first_name || '');
        setLastName(profile.last_name || '');
        setMobile(profile.mobile || '');
        setReasons(profile.reasons || []);
      }
      if (appointments?.[0]) {
        setLatestAppointment(appointments[0]);
      } else if (session?.summary) {
        setLatestAppointment({ triage_summary: session.summary, pathway: session.pathway });
      }
      setLoading(false);
    }
    loadProfile();
  }, [router]);

  function toggleReason(id) {
    setReasons((r) => (r.includes(id) ? r.filter((x) => x !== id) : [...r, id]));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSaved(false);
    setError(null);

    const { data: { user } } = await supabase.auth.getUser();
    // upsert, not update -- for an account with no clients row yet (see
    // the maybeSingle comment above), a plain update() would silently
    // match zero rows and do nothing. This creates the row on first
    // save instead of requiring a support request to fix it manually.
    const { error: updateError } = await supabase
      .from('clients')
      .upsert({ id: user.id, first_name: firstName, last_name: lastName, mobile, reasons }, { onConflict: 'id' });

    if (updateError) {
      console.error('Profile save failed:', updateError);
      setError('We could not save your changes just now. Please try again.');
    } else {
      setSaved(true);
      // The header shows your first name, so tell it the name may have changed.
      refreshAccount();
    }
  }

  if (loading) {
    return (
      <div className="ar-root">
        <Header tone="light" />
        <main>
          <PageHead eyebrow="Your account" title="Profile" />
          <div className="ar-account-layout">
            <AccountNav active="profile" />
            <p style={{ color: 'var(--ink-soft)' }}>Loading...</p>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="ar-root">
      <Header tone="light" />
      <main>
        <PageHead eyebrow="Your account" title="Profile" />
        <div className="ar-account-layout">
          <AccountNav active="profile" />
          <div>

            {/* What was previously missing entirely: this account had no
                way to see the answers or result you'd actually come here
                for. Pulled from your most recent appointment, since that's
                the only point triage answers are durably saved. */}
            {latestAppointment ? (
              <div className="ar-result-banner" style={{ marginBottom: '1.75rem' }}>
                <span className="ar-result-label" style={{ color: 'var(--brand)' }}>Your last result</span>
                <p className="ar-result-title">{latestAppointment.triage_summary || 'Check completed'}</p>
                {latestAppointment.pathway && (
                  <p className="ar-result-text">
                    Suggested pathway: {PATHWAY_LABELS[latestAppointment.pathway] || latestAppointment.pathway}
                  </p>
                )}
                {latestAppointment.notice_type && (
                  <p className="ar-result-text">
                    Notice: {latestAppointment.notice_type}{latestAppointment.notice_date ? ` (dated ${latestAppointment.notice_date})` : ''}
                  </p>
                )}
                <p style={{ fontSize: 'var(--text-sm)', marginTop: '0.6rem' }}>
                  <a href="/account/appointments" style={{ color: 'var(--brand)' }}>View your appointments</a>
                  {' · '}
                  <a href="/?start=1" style={{ color: 'var(--brand)' }}>Run the check again</a>
                </p>
              </div>
            ) : (
              <div className="ar-card" style={{ marginBottom: '1.75rem' }}>
                <p style={{ margin: '0 0 0.9rem' }}>
                  You haven't completed the check yet. Two minutes of questions gets you a clear
                  answer on what your situation actually means.
                </p>
                <a href="/?start=1" className="ar-btn-primary" style={{ display: 'inline-block', width: 'auto', textDecoration: 'none' }}>
                  Answer the questions
                </a>
              </div>
            )}

            <form onSubmit={handleSubmit} style={{ maxWidth: 380 }}>
              <label className="ar-label" htmlFor={firstNameId}>First name</label>
              <input id={firstNameId} autoComplete="given-name" className="ar-input" value={firstName} onChange={(e) => setFirstName(e.target.value)} style={{ marginBottom: '1rem' }} />

              <label className="ar-label" htmlFor={lastNameId}>Last name</label>
              <input id={lastNameId} autoComplete="family-name" className="ar-input" value={lastName} onChange={(e) => setLastName(e.target.value)} style={{ marginBottom: '1rem' }} />

              <label className="ar-label" htmlFor={emailId}>Email</label>
              <input id={emailId} className="ar-input" value={email} disabled style={{ marginBottom: '0.4rem', opacity: 0.7, cursor: 'not-allowed' }} />
              <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-soft)', marginTop: 0, marginBottom: '1rem' }}>
                Your email is fixed on your account. Contact us if it needs to change.
              </p>

              <label className="ar-label" htmlFor={mobileId}>Mobile</label>
              <input id={mobileId} type="tel" autoComplete="tel" className="ar-input" value={mobile} onChange={(e) => setMobile(e.target.value)} style={{ marginBottom: '1.25rem' }} />

              <p className="ar-label" id={reasonsLabelId}>What brings you here?</p>
              <div role="group" aria-labelledby={reasonsLabelId} style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '1.25rem' }}>
                {REASONS.map((r) => (
                  <label key={r.id} className="ar-checkbox-row" style={{ margin: 0 }}>
                    <input type="checkbox" checked={reasons.includes(r.id)} onChange={() => toggleReason(r.id)} style={{ marginTop: '0.15rem' }} />
                    <span style={{ color: 'var(--ink)' }}>{r.label}</span>
                  </label>
                ))}
              </div>

              {error && <p role="alert" className="ar-error-text">{error}</p>}

              <button type="submit" className="ar-btn-primary">Save changes</button>
              <span role="status" style={{ marginLeft: '0.75rem', fontSize: 'var(--text-sm)', color: 'var(--sage)' }}>{saved ? 'Saved' : ''}</span>
            </form>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
