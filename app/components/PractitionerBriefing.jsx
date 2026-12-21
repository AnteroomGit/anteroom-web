'use client';

import { useState } from 'react';
import { supabase } from '../../lib/supabase';
import { TYPE_LABELS, checklistState, briefingIsStale, periodText, lowerFirst } from '../../lib/documents';

// The financial briefing on one appointment, as the practitioner sees it:
// what the director has added so far, a button to write (or refresh) the
// briefing from it, and the briefing itself.
//
// `docs` are the director's files for this appointment. They arrive without
// the figures the AI read (only the briefing route sees those), which is why
// "out of date" here is worked out from times, not contents.
export default function PractitionerBriefing({ appointment, docs, onBuilt }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const state = checklistState(docs);
  const report = appointment.financial_report;
  const fromFiles = !!(report && report.source === 'upload');
  const stale = fromFiles && briefingIsStale(report, docs);

  async function build() {
    setBusy(true);
    setError(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch('/api/documents/briefing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session && session.access_token}` },
        // A practitioner who presses the button wants a fresh one, not the saved copy.
        body: JSON.stringify({ appointmentId: appointment.id, force: true }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'We could not build the briefing just now.');
      onBuilt(appointment.id, { text: body.text, source: 'upload', built_at: body.built_at, partial: body.partial }, body.built_at);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const buttonText = busy
    ? 'Writing the briefing...'
    : !report ? 'Write the briefing from what is here'
      : stale ? 'Update the briefing (new files since)' : 'Write it again';

  return (
    <div style={{ marginBottom: '1rem' }}>
      <p style={{ fontWeight: 600, marginBottom: '0.3rem' }}>Financial briefing</p>

      {docs.length === 0 && !report && (
        <p style={{ color: 'var(--ink-soft)', fontSize: 'var(--text-sm)', margin: '0 0 0.6rem' }}>
          The director has not added any files yet. They are invited to add their latest reports before the call,
          and you will see them here as they arrive.
        </p>
      )}

      {docs.length > 0 && (
        <div style={{ marginBottom: '0.6rem' }}>
          <p style={{ color: 'var(--ink-soft)', fontSize: 'var(--text-sm)', margin: '0 0 0.3rem' }}>
            {state.requiredDone} of {state.requiredTotal} key reports received
            {state.missingRequired.length > 0 ? `. Still to come: ${state.missingRequired.map(lowerFirst).join(', ')}.` : '.'}
          </p>
          {state.usable.length > 0 && (
            <ul style={{ margin: 0, paddingLeft: '1.1rem', fontSize: 'var(--text-sm)' }}>
              {state.usable.map((d) => (
                <li key={d.id}>
                  {TYPE_LABELS[d.detected_type] || 'Document'}
                  {periodText(d) ? `, ${periodText(d)}` : ''}
                  {d.status === 'outdated' && <span style={{ color: 'var(--amber)' }}> (older than usual)</span>}
                  {(d.issues || []).length > 0 && <span style={{ color: 'var(--ink-soft)' }}>. {d.issues[0]}</span>}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {state.usable.length > 0 && (
        <button
          type="button" className="ar-btn-ghost"
          style={{ marginBottom: '0.75rem' }}
          onClick={(e) => { e.stopPropagation(); build(); }}
          disabled={busy}
        >
          {buttonText}
        </button>
      )}

      {error && <p style={{ color: 'var(--clay)', fontSize: 'var(--text-sm)', marginBottom: '0.75rem' }}>{error}</p>}

      {report && (
        <div style={{ padding: '0.9rem', background: 'var(--paper)', borderRadius: 'var(--radius-md)' }}>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-soft)', marginBottom: '0.5rem' }}>
            {fromFiles ? (
              <>
                Written by AI from {Array.isArray(report.doc_ids) ? report.doc_ids.length : 'the'} file{Array.isArray(report.doc_ids) && report.doc_ids.length === 1 ? '' : 's'} the director added
                {report.built_at ? `, on ${new Date(report.built_at).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' })}` : ''}.
                The figures are as read from those files and have not been checked against their books.
                {report.partial ? ' Some key reports were still missing when it was written.' : ''}
                {' '}Background reading only, not a substitute for your own review.
                {stale ? ' The director has added files since, so it is worth updating.' : ''}
              </>
            ) : (
              <>
                Financial briefing, from their connected {report.provider === 'xero' ? 'Xero' : report.provider === 'myob' ? 'MYOB' : 'Manager.io'} account.
                Background reading only, not a substitute for your own review of the full books.
              </>
            )}
          </div>
          <div style={{ fontSize: 'var(--text-sm)', whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>{report.text}</div>
        </div>
      )}
    </div>
  );
}
