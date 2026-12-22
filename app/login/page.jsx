'use client';

import { useEffect, useId, useState } from 'react';
import { useRouter } from 'next/navigation';
import Footer from '../components/Footer';
import Header from '../components/Header';
import PageHead from '../components/PageHead';
import PasswordField from '../components/PasswordField';
import { GoogleIcon, AppleIcon } from '../components/OAuthIcons';
import { supabase } from '../../lib/supabase';

// Apple sign-in is not set up yet, so its button stays hidden until it is.
// Set NEXT_PUBLIC_ENABLE_APPLE_SIGNIN=true in Vercel once Apple works.
const APPLE_ENABLED = process.env.NEXT_PUBLIC_ENABLE_APPLE_SIGNIN === 'true';

export default function Login() {
  const router = useRouter();
  const emailId = useId();
  const resetEmailId = useId();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [showReset, setShowReset] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);

  // The "this link has expired" page sends people here with ?reset=1 so
  // they land straight on the reset form.
  useEffect(() => {
    try {
      if (new URLSearchParams(window.location.search).get('reset') === '1') setShowReset(true);
    } catch {
      // No address to read; the normal login form is fine.
    }
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });

    setLoading(false);

    if (signInError) {
      setError(
        signInError.message === 'Email not confirmed'
          ? 'Please verify your email first. Check your inbox for the link we sent.'
          : signInError.message === 'Invalid login credentials'
          ? 'Wrong email or password.'
          : signInError.message
      );
      return;
    }

    // If they'd answered triage questions before hitting the login wall,
    // send them home so that flow can pick up and resume automatically,
    // rather than to their profile.
    let hasPending = false;
    try {
      hasPending = !!localStorage.getItem('anteroom_pending_booking');
    } catch {
      hasPending = false;
    }
    router.push(hasPending ? '/' : '/account/profile');
  }

  async function handleReset(e) {
    e.preventDefault();
    setResetLoading(true);
    setError(null);
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setResetLoading(false);
    if (resetError) setError(resetError.message);
    else setResetSent(true);
  }

  async function handleOAuth(provider) {
    setError(null);
    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: `${window.location.origin}/account/profile` },
    });
    if (oauthError) setError(oauthError.message);
  }

  return (
    <div className="ar-root">
      <Header tone="light" />
      <main>
        <PageHead align="center" overlap title={showReset ? 'Reset your password' : 'Log in'} />
        <div className="ar-form-page">
          <div className="ar-auth-card">
            {!showReset && (
              <>
                <button type="button" className="ar-oauth-btn" onClick={() => handleOAuth('google')} style={{ marginBottom: APPLE_ENABLED ? '0.6rem' : 0 }}>
                  <GoogleIcon /> Continue with Google
                </button>
                {APPLE_ENABLED && (
                  <button type="button" className="ar-oauth-btn" onClick={() => handleOAuth('apple')}>
                    <AppleIcon /> Continue with Apple
                  </button>
                )}

                <div className="ar-oauth-divider">or</div>
              </>
            )}

            {showReset ? (
              resetSent ? (
                <div role="status">
                  <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-soft)', lineHeight: 1.6 }}>
                    If an account exists for <strong>{email}</strong>, a reset link is on its way.
                    It can take a minute, and it&apos;s worth checking your junk folder.
                  </p>
                  <button type="button" className="ar-btn-ghost" style={{ width: '100%' }} onClick={() => { setShowReset(false); setResetSent(false); setError(null); }}>
                    Back to log in
                  </button>
                </div>
              ) : (
                <form onSubmit={handleReset}>
                  <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-soft)', lineHeight: 1.6, margin: '0 0 1rem' }}>
                    Enter your email and we&apos;ll send you a link to choose a new password.
                  </p>
                  <label className="ar-label" htmlFor={resetEmailId}>Email</label>
                  <input id={resetEmailId} required type="email" autoComplete="email" className="ar-input" value={email} onChange={(e) => setEmail(e.target.value)} style={{ marginBottom: '1rem' }} />
                  {error && <p role="alert" className="ar-error-text">{error}</p>}
                  <button type="submit" className="ar-btn-primary" style={{ width: '100%', marginBottom: '0.75rem' }} disabled={resetLoading}>
                    {resetLoading ? 'Sending...' : 'Send reset link'}
                  </button>
                  <button type="button" className="ar-btn-ghost" style={{ width: '100%' }} onClick={() => { setShowReset(false); setError(null); }}>
                    Back to log in
                  </button>
                </form>
              )
            ) : (
              <form onSubmit={handleSubmit}>
                <label className="ar-label" htmlFor={emailId}>Email</label>
                <input id={emailId} required type="email" autoComplete="email" className="ar-input" value={email} onChange={(e) => setEmail(e.target.value)} style={{ marginBottom: '1rem' }} />

                <div style={{ marginBottom: '1.25rem' }}>
                  <PasswordField
                    label="Password"
                    value={password}
                    onChange={setPassword}
                    autoComplete="current-password"
                    labelExtra={
                      <button type="button" className="ar-link-btn" onClick={() => { setShowReset(true); setError(null); }}>
                        Forgot password?
                      </button>
                    }
                  />
                </div>

                {error && <p role="alert" className="ar-error-text">{error}</p>}

                <button type="submit" className="ar-btn-primary" style={{ width: '100%' }} disabled={loading}>
                  {loading ? 'Logging in...' : 'Log in'}
                </button>
              </form>
            )}
          </div>

          <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-soft)', textAlign: 'center', marginTop: '1.5rem' }}>
            Don&apos;t have an account? <a href="/signup/client" style={{ color: 'var(--brand)' }}>Sign up</a>
          </p>
          <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-soft)', textAlign: 'center', marginTop: '0.5rem' }}>
            A registered liquidator? <a href="/for-practitioners" style={{ color: 'var(--brand)' }}>See how AnteRoom works for practitioners</a>
          </p>
        </div>
      </main>
      <Footer />
    </div>
  );
}
