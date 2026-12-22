'use client';

import { useState, useEffect } from 'react';
import Header from '../../components/Header';
import PageHead from '../../components/PageHead';
import Footer from '../../components/Footer';
import AccountNav from '../../components/AccountNav';
import { supabase } from '../../../lib/supabase';
import { checklistState } from '../../../lib/documents';

export default function Appointments() {
  const [loading, setLoading] = useState(true);
  const [appointments, setAppointments] = useState([]);
  // The files each appointment has so far, grouped by appointment, so every
  // upcoming one can say how far along "get ready for your call" is. Asking
  // for reports is deliberately here, after someone has asked to speak with a
  // practitioner, and not during the triage questions: a worried person should
  // not be asked for their books before there is a real person to give them to.
  const [docsByAppt, setDocsByAppt] = useState({});

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data: appts } = await supabase.from('appointments')
        .select('id, slot_time, appointment_date, status, practitioners(name, firm)')
        .eq('client_id', user.id)
        .order('appointment_date', { ascending: false, nullsFirst: false });

      // If the files table is not there yet, or cannot be read, the list still
      // works: it just shows no progress.
      const grouped = {};
      const ids = (appts || []).map((a) => a.id);
      if (ids.length) {
        const { data: rows } = await supabase
          .from('appointment_documents')
          .select('appointment_id, status, item_key')
          .in('appointment_id', ids);
        (rows || []).forEach((r) => {
          if (!grouped[r.appointment_id]) grouped[r.appointment_id] = [];
          grouped[r.appointment_id].push(r);
        });
      }

      setAppointments(appts || []);
      setDocsByAppt(grouped);
      setLoading(false);
    }
    load();
  }, []);

  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="ar-root">
      <Header tone="light" />
      <main>
        <PageHead eyebrow="Your account" title="Appointments" />
        <div className="ar-account-layout">
          <AccountNav active="appointments" />
          <div>

            {loading ? (
              <p style={{ color: 'var(--ink-soft)' }}>Loading...</p>
            ) : appointments.length === 0 ? (
              <div className="ar-card">
                <p style={{ margin: 0 }}>No appointments yet.</p>
                <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-soft)', marginTop: '0.3rem' }}>
                  <a href="/?start=1" style={{ color: 'var(--brand)' }}>Answer the questions</a> to get matched with a practitioner and book one.
                </p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {appointments.map((a) => {
                  const isPast = a.appointment_date && a.appointment_date < today;
                  const state = checklistState(docsByAppt[a.id] || []);
                  const progress = state.complete
                    ? 'All the key reports are in. Your practitioner will have a briefing before you speak.'
                    : state.usable.length > 0
                      ? `${state.requiredDone} of ${state.requiredTotal} key reports added so far.`
                      : 'Add your latest reports and your practitioner gets a short briefing before you speak. Optional.';
                  return (
                    <div key={a.id} className="ar-card">
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.6rem 1rem', flexWrap: 'wrap' }}>
                        <div style={{ flex: '1 1 14rem', minWidth: 0 }}>
                          <div style={{ fontWeight: 600 }}>
                            {a.practitioners?.name || 'Practitioner'}{a.practitioners?.firm ? `, ${a.practitioners.firm}` : ''}
                          </div>
                          <div style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-soft)' }}>
                            {a.appointment_date
                              ? new Date(a.appointment_date + 'T00:00:00').toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' })
                              : 'Date not on file'}{a.slot_time ? `, ${a.slot_time}` : ''}
                          </div>
                        </div>
                        <span className="ar-tag" style={{ color: isPast ? 'var(--ink-soft)' : 'var(--brand)' }}>{isPast ? 'Past' : 'Upcoming'}</span>
                      </div>

                      {!isPast && (
                        <div className="ar-prep-strip">
                          <div>
                            <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>Get ready for your call</div>
                            <div className="ar-prep-small">{progress}</div>
                          </div>
                          <a
                            href={`/account/appointments/${a.id}/prepare`}
                            className={state.usable.length > 0 ? 'ar-btn-ghost' : 'ar-btn-primary'}
                            style={{ width: 'auto', whiteSpace: 'nowrap', textDecoration: 'none', textAlign: 'center' }}
                          >
                            {state.usable.length > 0 ? 'Add or review files' : 'Add your reports'}
                          </a>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
