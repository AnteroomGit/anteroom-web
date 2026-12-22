'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Header from '../../components/Header';
import PageHead from '../../components/PageHead';
import Footer from '../../components/Footer';
import AccountNav from '../../components/AccountNav';
import { supabase } from '../../../lib/supabase';
import { getQuestionText, getAnswerLabel } from '../../../lib/triageQuestions';

export default function Answers() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [answers, setAnswers] = useState(null);

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        router.push('/login');
        return;
      }

      // Same dual-source pattern as the profile page's "last result" --
      // prefer the always-current triage_sessions snapshot, fall back to
      // a past booking's answers for anyone who booked before that table
      // existed.
      const [{ data: session }, { data: appointments }] = await Promise.all([
        supabase.from('triage_sessions').select('answers').eq('client_id', user.id).maybeSingle(),
        supabase.from('appointments').select('triage_answers').eq('client_id', user.id)
          .order('created_at', { ascending: false }).limit(1),
      ]);

      const source = (session?.answers && Object.keys(session.answers).length > 0)
        ? session.answers
        : appointments?.[0]?.triage_answers;

      setAnswers(source || null);
      setLoading(false);
    }
    load();
  }, [router]);

  if (loading) {
    return (
      <div className="ar-root">
        <Header tone="light" />
        <main>
          <PageHead eyebrow="Your account" title="Your answers" lead="Exactly what you told us, question by question." />
          <div className="ar-account-layout">
            <AccountNav active="answers" />
            <p style={{ color: 'var(--ink-soft)' }}>Loading...</p>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const entries = answers ? Object.entries(answers).filter(([, v]) => v !== null && v !== undefined && v !== '') : [];

  return (
    <div className="ar-root">
      <Header tone="light" />
      <main>
        <PageHead eyebrow="Your account" title="Your answers" lead="Exactly what you told us, question by question." />
        <div className="ar-account-layout">
          <AccountNav active="answers" />
          <div>

            {entries.length === 0 ? (
              <div className="ar-card">
                <p style={{ margin: 0 }}>You haven't completed the check yet.</p>
                <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-soft)', marginTop: '0.3rem' }}>
                  <a href="/?start=1" style={{ color: 'var(--brand)' }}>Answer the questions</a> to see them here afterward.
                </p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {entries.map(([key, value]) => (
                  <div key={key} className="ar-card">
                    <div style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-soft)', marginBottom: '0.25rem' }}>
                      {getQuestionText(key)}
                    </div>
                    <div style={{ fontWeight: 600 }}>{getAnswerLabel(key, value)}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
