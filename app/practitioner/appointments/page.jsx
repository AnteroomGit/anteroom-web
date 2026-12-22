'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronDown, ChevronUp, FileDown } from 'lucide-react';
import Header from '../../components/Header';
import PageHead from '../../components/PageHead';
import Footer from '../../components/Footer';
import AutoTextarea from '../../components/AutoTextarea';
import PractitionerAccountNav from '../../components/PractitionerAccountNav';
import PractitionerBriefing from '../../components/PractitionerBriefing';
import { supabase } from '../../../lib/supabase';
import { isUsable } from '../../../lib/documents';

const STATUSES = ['New', 'Consulted', 'Engaged: SBR', 'Engaged: VA', 'Engaged: Liquidation', 'Engaged: Other', 'No further action'];

export default function PractitionerAppointments() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [appointments, setAppointments] = useState([]);
  const [expanded, setExpanded] = useState(null);
  const [generatingId, setGeneratingId] = useState(null);
  const [genError, setGenError] = useState(null);
  // The files each director has added, grouped by appointment.
  const [docsByAppt, setDocsByAppt] = useState({});
  const [notes, setNotes] = useState({}); // { [appointmentId]: noteText }
  const [savingNoteId, setSavingNoteId] = useState(null);

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        router.push('/login');
        return;
      }

      const { data } = await supabase
        .from('appointments')
        .select('*, clients(first_name, last_name)')
        .eq('practitioner_id', user.id)
        // Soonest upcoming first, since this now reads as an actual
        // calendar rather than a list of when each was booked.
        .order('appointment_date', { ascending: true, nullsFirst: false });

      setAppointments(data || []);

      // The files the director has added. If the table is not there yet, the
      // page carries on without them.
      const ids = (data || []).map((a) => a.id);
      if (ids.length) {
        const { data: docRows } = await supabase
          .from('appointment_documents')
          .select('id, appointment_id, created_at, status, detected_type, item_key, file_name, entity_name, period_start, period_end, as_at, note, issues')
          .in('appointment_id', ids);
        const grouped = {};
        (docRows || []).forEach((d) => {
          if (!grouped[d.appointment_id]) grouped[d.appointment_id] = [];
          grouped[d.appointment_id].push(d);
        });
        setDocsByAppt(grouped);
      }

      // Own table, own RLS -- see the schema comment on appointment_notes
      // for why this isn't just a column on appointments itself.
      const { data: noteRows } = await supabase.from('appointment_notes').select('appointment_id, note');
      const noteMap = {};
      (noteRows || []).forEach((n) => { noteMap[n.appointment_id] = n.note || ''; });
      setNotes(noteMap);

      setLoading(false);
    }
    load();
  }, [router]);

  async function handleSaveNote(appointmentId) {
    setSavingNoteId(appointmentId);
    const { data: { user } } = await supabase.auth.getUser();
    await supabase.from('appointment_notes').upsert(
      { appointment_id: appointmentId, practitioner_id: user.id, note: notes[appointmentId] || '', updated_at: new Date().toISOString() },
      { onConflict: 'appointment_id' }
    );
    setSavingNoteId(null);
  }

  async function updateStatus(id, status) {
    setAppointments((prev) => prev.map((a) => (a.id === id ? { ...a, status } : a)));
    await supabase.from('appointments').update({ status }).eq('id', id);
  }

  async function handleGeneratePdf(appointmentId) {
    setGeneratingId(appointmentId);
    setGenError(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch('/api/generate-summary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ appointmentId, accessToken: session?.access_token }),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Failed to generate summary');
      }

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `anteroom-summary-${appointmentId}.pdf`;
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setGenError(err.message);
    } finally {
      setGeneratingId(null);
    }
  }

  // A briefing was just written (or refreshed): show it straight away without
  // reloading the list.
  function handleBuilt(appointmentId, report, builtAt) {
    setAppointments((prev) => prev.map((a) => (
      a.id === appointmentId ? { ...a, financial_report: report, financial_report_generated_at: builtAt } : a
    )));
  }

  if (loading) {
    return (
      <div className="ar-root">
        <Header tone="dark" />
        <main>
          <PageHead eyebrow="Your practice" tone="dark" title="Your appointments" />
          <div className="ar-account-layout">
            <PractitionerAccountNav active="appointments" />
            <p style={{ color: 'var(--ink-soft)' }}>Loading...</p>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  // Groups appointments into date-headed sections, soonest first --
  // reads like an actual calendar rather than a flat list. Legacy rows
  // booked before appointment_date existed have no real date to place,
  // so they get their own honestly-labelled group rather than being
  // silently dropped or mis-sorted.
  const groups = [];
  const byDate = {};
  appointments.forEach((a) => {
    const key = a.appointment_date || 'undated';
    if (!byDate[key]) byDate[key] = [];
    byDate[key].push(a);
  });
  Object.keys(byDate).filter((k) => k !== 'undated').sort().forEach((key) => {
    const d = new Date(key + 'T00:00:00');
    groups.push({
      key,
      label: d.toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long' }),
      items: byDate[key],
    });
  });
  if (byDate.undated) {
    groups.push({ key: 'undated', label: 'No date on file (booked before dates were tracked)', items: byDate.undated });
  }

  return (
    <div className="ar-root">
      <Header tone="dark" />
      <main>
        <PageHead eyebrow="Your practice" tone="dark" title="Your appointments" lead="Keeping this updated means our monthly check-in is quick, not a guessing game." />
        <div className="ar-account-layout">
          <PractitionerAccountNav active="appointments" />
          <div style={{ maxWidth: 720 }}>
          {appointments.length === 0 && (
            <p style={{ color: 'var(--ink-soft)', fontSize: 'var(--text-base)' }}>No referrals yet.</p>
          )}

          {genError && (
            <p style={{ color: 'var(--clay)', fontSize: 'var(--text-sm)', marginBottom: '1rem' }}>{genError}</p>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            {groups.map((group) => (
              <div key={group.key}>
                <p style={{ fontWeight: 700, fontSize: 'var(--text-base)', color: 'var(--brand)', marginBottom: '0.6rem' }}>
                  {group.label}
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  {group.items.map((a) => {
              const name = a.clients ? `${a.clients.first_name || ''} ${a.clients.last_name || ''}`.trim() : 'Client';
              const isOpen = expanded === a.id;
              return (
                <div key={a.id} className="ar-card">
                  <div
                    style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem', cursor: 'pointer' }}
                    onClick={() => setExpanded(isOpen ? null : a.id)}
                  >
                    <div>
                      <div style={{ fontWeight: 600 }}>{name || 'Client'}</div>
                      <div style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-soft)' }}>
                        {a.triage_summary || 'No summary recorded'}, {a.slot_time}
                      </div>
                      {a.financial_report ? (
                        <span className="ar-tag" style={{ display: 'inline-block', marginTop: '0.3rem' }}>Briefing ready</span>
                      ) : (docsByAppt[a.id] || []).some(isUsable) ? (
                        <span className="ar-tag" style={{ display: 'inline-block', marginTop: '0.3rem', background: 'var(--amber-tint)', color: 'var(--amber)' }}>Files in, no briefing yet</span>
                      ) : null}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                      <select
                        className="ar-select" style={{ width: 'auto', minWidth: 160 }}
                        value={a.status} onClick={(e) => e.stopPropagation()}
                        onChange={(e) => updateStatus(a.id, e.target.value)}
                      >
                        {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                      </select>
                      {isOpen ? <ChevronUp size={19} /> : <ChevronDown size={19} />}
                    </div>
                  </div>

                  {isOpen && (
                    <div style={{ marginTop: '1rem', paddingTop: '1rem', borderTop: '1px solid var(--line)', fontSize: 'var(--text-sm)' }}>
                      {a.notice_type && <p><strong>Notice:</strong> {a.notice_type}{a.notice_date ? ` (dated ${a.notice_date})` : ''}</p>}
                      {a.notes && <p><strong>Notes from client:</strong> {a.notes}</p>}

                      <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', marginTop: '0.75rem', marginBottom: '1rem' }}>
                        <button
                          className="ar-btn-primary"
                          style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
                          onClick={(e) => { e.stopPropagation(); handleGeneratePdf(a.id); }}
                          disabled={generatingId === a.id}
                        >
                          <FileDown size={19} />
                          {generatingId === a.id ? 'Generating summary...' : 'Download case summary (PDF)'}
                        </button>
                      </div>

                      <PractitionerBriefing appointment={a} docs={docsByAppt[a.id] || []} onBuilt={handleBuilt} />

                      <div style={{ marginBottom: '1rem' }}>
                        <p style={{ fontWeight: 600, marginBottom: '0.3rem' }}>Your private notes</p>
                        <p style={{ fontSize: 'var(--text-xs)', color: 'var(--ink-soft)', marginBottom: '0.4rem' }}>
                          Only you can see this. Never shown to the client.
                        </p>
                        <AutoTextarea
                          rows={3}
                          value={notes[a.id] || ''}
                          onChange={(e) => setNotes((prev) => ({ ...prev, [a.id]: e.target.value }))}
                          onClick={(e) => e.stopPropagation()}
                          placeholder="Your own read on this case, for next time..."
                          style={{ marginBottom: '0.5rem' }}
                        />
                        <button
                          className="ar-btn-ghost" style={{ width: 'auto' }}
                          onClick={(e) => { e.stopPropagation(); handleSaveNote(a.id); }}
                          disabled={savingNoteId === a.id}
                        >
                          {savingNoteId === a.id ? 'Saving...' : 'Save note'}
                        </button>
                      </div>

                      <p style={{ fontWeight: 600, marginTop: '0.75rem', marginBottom: '0.4rem' }}>Full triage answers</p>
                      <pre style={{
                        background: 'var(--paper)', padding: '0.75rem', borderRadius: 'var(--radius-md)',
                        fontSize: 'var(--text-xs)', overflowX: 'auto', whiteSpace: 'pre-wrap',
                      }}>
                        {JSON.stringify(a.triage_answers, null, 2)}
                      </pre>
                    </div>
                  )}
                </div>
              );
            })}
                </div>
              </div>
            ))}
          </div>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
