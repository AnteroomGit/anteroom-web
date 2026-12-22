'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { Check } from 'lucide-react';
import Header from '../../../../components/Header';
import PageHead from '../../../../components/PageHead';
import Footer from '../../../../components/Footer';
import AccountNav from '../../../../components/AccountNav';
import { supabase } from '../../../../../lib/supabase';
import {
  MAX_FILE_BYTES, TYPE_LABELS, checklistState, checklistItem, coverageText, formatBytes, briefingIsStale, lowerFirst,
} from '../../../../../lib/documents';

// A big phone photo is shrunk in the browser before it is sent, so it stays
// under the size limit and uploads quickly. The AI cannot use more detail
// than this anyway.
const LONGEST_EDGE = 2000;

async function shrinkImage(file) {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size < 1500000) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, LONGEST_EDGE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
    if (blob && blob.size < file.size) {
      return new File([blob], `${file.name.replace(/\.[^.]+$/, '')}.jpg`, { type: 'image/jpeg' });
    }
  } catch {
    // If the browser cannot shrink it, send it as it is. The server has the final say on size.
  }
  return file;
}

function whenText(appointment) {
  if (!appointment || !appointment.appointment_date) return '';
  const day = new Date(`${appointment.appointment_date}T00:00:00`).toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long' });
  return appointment.slot_time ? `${day}, ${appointment.slot_time}` : day;
}

function Row({ item, busy, removingId, onAdd, onRemove }) {
  const have = [...item.received, ...item.outdated];
  const outdatedOnly = !item.done && item.outdated.length > 0;
  const coverage = item.multi && item.received.length > 0 ? coverageText(item.received) : '';
  const status = item.done ? 'added' : outdatedOnly ? 'added, but out of date' : 'not added yet';
  return (
    <li className="ar-prep-row">
      <span className={`ar-prep-tick${item.done ? ' done' : outdatedOnly ? ' old' : ''}`} aria-hidden="true">
        {item.done && <Check size={15} />}
      </span>
      <div style={{ minWidth: 0 }}>
        <div className="ar-prep-label">
          {item.label}
          <span className="ar-sr-only"> ({status})</span>
        </div>
        <div className="ar-prep-detail">{item.detail}{coverage ? `. Covers ${coverage}.` : ''}</div>

        {have.map((d) => (
          <div key={d.id} className="ar-prep-file">
            <div className="ar-prep-file-line">
              <span>{d.note || TYPE_LABELS[d.detected_type]}</span>
              <button
                type="button" className="ar-prep-remove"
                onClick={() => onRemove(d.id)} disabled={removingId === d.id}
                aria-label={`Remove ${d.file_name || 'this file'}`}
              >
                {removingId === d.id ? 'Removing' : 'Remove'}
              </button>
            </div>
            {(d.issues || []).map((text, i) => <div key={i} className="ar-prep-issue">{text}</div>)}
          </div>
        ))}

        {!item.done && (
          <details className="ar-prep-how">
            <summary>How to get this</summary>
            <p>{item.how}</p>
            <p>{item.why}</p>
          </details>
        )}
      </div>
      <div className="ar-prep-action">
        <button type="button" className="ar-btn-ghost" style={{ width: 'auto', whiteSpace: 'nowrap' }} onClick={() => onAdd(item.key)} disabled={busy}>
          {have.length ? 'Add another' : 'Add a file'}
        </button>
      </div>
    </li>
  );
}

export default function Prepare() {
  const router = useRouter();
  const params = useParams();
  const appointmentId = Array.isArray(params && params.id) ? params.id[0] : params && params.id;

  const [loading, setLoading] = useState(true);
  const [appointment, setAppointment] = useState(null);
  const [docs, setDocs] = useState([]);
  const [entries, setEntries] = useState([]);
  const [busy, setBusy] = useState(false);
  const [removingId, setRemovingId] = useState(null);
  const [dragOver, setDragOver] = useState(false);
  // idle (no briefing yet), building, ready, failed
  const [briefing, setBriefing] = useState('idle');
  const [builtAt, setBuiltAt] = useState(null);
  const [message, setMessage] = useState(null);
  const inputRef = useRef(null);
  const hintRef = useRef(null);

  const loadDocs = useCallback(async () => {
    const { data, error } = await supabase
      .from('appointment_documents')
      .select('id, created_at, status, detected_type, item_key, file_name, entity_name, period_start, period_end, as_at, note, issues')
      .eq('appointment_id', appointmentId)
      .order('created_at', { ascending: true });
    if (error) throw error;
    setDocs(data || []);
    return data || [];
  }, [appointmentId]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        router.push('/login');
        return;
      }
      const { data: appt } = await supabase
        .from('appointments')
        .select('id, appointment_date, slot_time, financial_report_generated_at, practitioners(name, firm)')
        .eq('id', appointmentId)
        .eq('client_id', user.id)
        .maybeSingle();
      if (cancelled) return;
      if (!appt) {
        setLoading(false);
        return;
      }
      setAppointment(appt);
      if (appt.financial_report_generated_at) {
        setBriefing('ready');
        setBuiltAt(appt.financial_report_generated_at);
      }
      try {
        await loadDocs();
      } catch (err) {
        console.error('Could not load the files:', err);
        setMessage('We could not load your files just now. Please refresh the page.');
      }
      if (!cancelled) setLoading(false);
    }
    load();
    return () => { cancelled = true; };
  }, [appointmentId, router, loadDocs]);

  async function accessToken() {
    const { data: { session } } = await supabase.auth.getSession();
    return session && session.access_token;
  }

  function patchEntry(id, change) {
    setEntries((prev) => prev.map((e) => (e.id === id ? { ...e, ...change } : e)));
  }

  async function buildBriefing() {
    setBriefing('building');
    setMessage(null);
    try {
      const res = await fetch('/api/documents/briefing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await accessToken()}` },
        body: JSON.stringify({ appointmentId }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'We could not write the briefing just now.');
      setBriefing('ready');
      setBuiltAt(body.built_at || new Date().toISOString());
    } catch (err) {
      setBriefing('failed');
      setMessage(err.message);
    }
  }

  // Sends one file and says what happened to it, in words for the director.
  async function sendFile(original, hint) {
    const file = await shrinkImage(original);
    if (file.size > MAX_FILE_BYTES) {
      throw new Error(`That file is ${formatBytes(file.size)}. The limit is ${formatBytes(MAX_FILE_BYTES)}. Try exporting just the report, or take a screenshot instead.`);
    }
    const form = new FormData();
    form.set('appointmentId', appointmentId);
    form.set('file', file, file.name);
    if (hint) form.set('hint', hint);
    const res = await fetch('/api/documents/upload', {
      method: 'POST',
      headers: { Authorization: `Bearer ${await accessToken()}` },
      body: form,
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || 'That file could not be added.');

    const doc = body.document;
    if (body.duplicate) return { entry: { state: 'note', text: 'You have already added this one.' }, usable: false };
    if (doc.status === 'needs_attention') return { entry: { state: 'failed', text: doc.note }, usable: false };
    const item = checklistItem(doc.item_key);
    const label = item ? item.label : TYPE_LABELS[doc.detected_type];
    if (doc.status === 'outdated') return { entry: { state: 'warn', text: `Read as ${lowerFirst(label)}, but it looks out of date.` }, usable: true };
    return { entry: { state: 'done', text: `Counted as ${lowerFirst(label)}.` }, usable: true };
  }

  async function addFiles(fileList, hint = null) {
    const files = Array.from(fileList || []);
    if (!files.length || busy) return;
    setBusy(true);
    setMessage(null);
    const batch = files.map((f, i) => ({ id: `${Date.now()}-${i}`, name: f.name, state: 'waiting', text: 'Waiting' }));
    setEntries(batch);

    let addedUsable = false;
    for (let i = 0; i < files.length; i += 1) {
      patchEntry(batch[i].id, { state: 'reading', text: 'Reading' });
      try {
        const outcome = await sendFile(files[i], hint);
        patchEntry(batch[i].id, outcome.entry);
        if (outcome.usable) addedUsable = true;
      } catch (err) {
        patchEntry(batch[i].id, { state: 'failed', text: err.message || 'That file could not be added.' });
      }
    }

    let fresh = null;
    try {
      fresh = await loadDocs();
    } catch (err) {
      console.error('Could not reload the files:', err);
    }
    setBusy(false);
    // Every must have is in: ask for the briefing without making them press anything.
    if (addedUsable && fresh && checklistState(fresh).complete) await buildBriefing();
  }

  async function removeDoc(documentId) {
    setRemovingId(documentId);
    setMessage(null);
    try {
      const res = await fetch('/api/documents/remove', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await accessToken()}` },
        body: JSON.stringify({ documentId }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'We could not remove that file just now.');
      const fresh = await loadDocs();
      if (body.briefingRemoved) {
        setBriefing('idle');
        setBuiltAt(null);
        // If what is left still covers every must have, write a fresh one.
        if (checklistState(fresh).complete) await buildBriefing();
      }
    } catch (err) {
      setMessage(err.message);
    } finally {
      setRemovingId(null);
    }
  }

  function openPicker(hint) {
    hintRef.current = hint || null;
    if (inputRef.current) inputRef.current.click();
  }

  function onPicked(e) {
    const hint = hintRef.current;
    hintRef.current = null;
    const files = e.target.files;
    addFiles(files, hint).finally(() => {
      // Lets the same file be chosen again later.
      if (inputRef.current) inputRef.current.value = '';
    });
  }

  function onDrop(e) {
    e.preventDefault();
    setDragOver(false);
    addFiles(e.dataTransfer && e.dataTransfer.files, null);
  }

  if (loading) {
    return (
      <div className="ar-root">
        <Header tone="light" />
        <main>
          <PageHead eyebrow={<a href="/account/appointments">Appointments</a>} title="Get ready for your call" />
          <div className="ar-account-layout">
            <AccountNav active="appointments" />
            <p style={{ color: 'var(--ink-soft)' }}>Loading...</p>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  if (!appointment) {
    return (
      <div className="ar-root">
        <Header tone="light" />
        <main>
          <PageHead eyebrow={<a href="/account/appointments">Appointments</a>} title="Get ready for your call" />
          <div className="ar-account-layout">
            <AccountNav active="appointments" />
            <div className="ar-card">
              <p style={{ margin: 0 }}>We could not find that appointment.</p>
              <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-soft)', margin: '0.3rem 0 0' }}>
                <a href="/account/appointments" style={{ color: 'var(--brand)' }}>Back to your appointments</a>
              </p>
            </div>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const state = checklistState(docs);
  const musts = state.items.filter((i) => i.required);
  const extras = state.items.filter((i) => !i.required);
  const who = (appointment.practitioners && appointment.practitioners.name) || 'your practitioner';
  const stale = briefingIsStale({ built_at: builtAt }, docs);
  const canWriteNow = state.usable.length > 0 && !state.complete && briefing !== 'building' && (briefing !== 'ready' || stale);

  return (
    <div className="ar-root">
      <Header tone="light" />
      <main>
        <PageHead
          eyebrow={<a href="/account/appointments">Appointments</a>}
          title="Get ready for your call"
          lead={
            <>
              With {who}{appointment.practitioners && appointment.practitioners.firm ? `, ${appointment.practitioners.firm}` : ''}
              {whenText(appointment) ? `. ${whenText(appointment)}.` : '.'}
            </>
          }
        />
        <div className="ar-account-layout">
          <AccountNav active="appointments" />
          <div style={{ maxWidth: 760 }}>
            <div className="ar-callout">
              <p>
                Add your latest reports and we will write {who} a short briefing, so the call starts with your numbers
                instead of twenty minutes of questions.
              </p>
            </div>
            <ul className="ar-prep-points">
              <li>Free, and optional. Skip anything you do not have.</li>
              <li>It goes to {who} only, not to any other practitioner. You can remove a file whenever you like.</li>
              <li>An AI service reads each file to pick out the figures. We keep a short summary of them, not the file itself.</li>
            </ul>

            <input
              ref={inputRef} type="file" multiple hidden
              accept=".pdf,.png,.jpg,.jpeg,.webp,.csv,application/pdf,image/png,image/jpeg,image/webp,text/csv"
              onChange={onPicked}
            />
            <div
              className={`ar-prep-drop${dragOver ? ' over' : ''}`}
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={onDrop}
            >
              <div style={{ fontWeight: 600 }}>Drop your files here</div>
              <button type="button" className="ar-btn-primary" style={{ width: 'auto' }} onClick={() => openPicker(null)} disabled={busy}>
                {busy ? 'Reading your files...' : 'Choose files'}
              </button>
              <div className="ar-prep-small">
                PDF, screenshot (PNG or JPG) or CSV, up to {formatBytes(MAX_FILE_BYTES)} each. Using Excel? Save the report as a PDF or CSV first.
              </div>
            </div>

            <div aria-live="polite">
              {entries.length > 0 && (
                <ul className="ar-prep-results">
                  {entries.map((e) => (
                    <li key={e.id} className={`ar-prep-result ${e.state}`}>
                      <span className="ar-prep-result-name">{e.name}</span>
                      <span>{e.text}{e.state === 'reading' ? '...' : ''}</span>
                    </li>
                  ))}
                </ul>
              )}
              {message && <p className="ar-error-text" role="alert" style={{ marginTop: '0.75rem' }}>{message}</p>}
            </div>

            <div style={{ marginTop: '1.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
                <h3 className="ar-h3" style={{ margin: 0 }}>What your practitioner will want</h3>
                <span className="ar-prep-small">{state.requiredDone} of {state.requiredTotal} added</span>
              </div>
              <ul className="ar-prep-list">
                {musts.map((item) => (
                  <Row key={item.key} item={item} busy={busy} removingId={removingId} onAdd={openPicker} onRemove={removeDoc} />
                ))}
              </ul>
            </div>

            <div style={{ marginTop: '1.5rem' }}>
              <h3 className="ar-h3" style={{ margin: 0 }}>If you have them</h3>
              <ul className="ar-prep-list">
                {extras.map((item) => (
                  <Row key={item.key} item={item} busy={busy} removingId={removingId} onAdd={openPicker} onRemove={removeDoc} />
                ))}
              </ul>
            </div>

            {state.attention.length > 0 && (
              <div className="ar-card" style={{ marginTop: '1.5rem', borderColor: 'var(--clay)' }}>
                <div style={{ fontWeight: 600 }}>Files we could not use</div>
                {state.attention.map((d) => (
                  <div key={d.id} className="ar-prep-file" style={{ marginTop: '0.4rem' }}>
                    <div className="ar-prep-file-line">
                      <span><strong>{d.file_name || 'File'}</strong>: {d.note}</span>
                      <button
                        type="button" className="ar-prep-remove"
                        onClick={() => removeDoc(d.id)} disabled={removingId === d.id}
                        aria-label={`Remove ${d.file_name || 'this file'}`}
                      >
                        {removingId === d.id ? 'Removing' : 'Remove'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div style={{ marginTop: '1.75rem' }} aria-live="polite">
              {briefing === 'building' && (
                <div className="ar-callout"><p>Writing {who}&apos;s briefing...</p></div>
              )}
              {briefing === 'ready' && !stale && (
                <div className="ar-callout" style={{ borderLeftColor: 'var(--sage)', background: 'var(--sage-tint)' }}>
                  <p>
                    <strong>{state.complete ? 'All set.' : 'Done.'}</strong> {who} will have a briefing ready for your call.
                    You can keep adding files and we will update it.
                  </p>
                </div>
              )}
              {briefing === 'failed' && state.usable.length > 0 && (
                <div>
                  <button type="button" className="ar-btn-primary" style={{ width: 'auto' }} onClick={buildBriefing}>Try writing the briefing again</button>
                </div>
              )}
              {canWriteNow && briefing !== 'failed' && (
                <div>
                  <button type="button" className="ar-btn-primary" style={{ width: 'auto' }} onClick={buildBriefing}>
                    {briefing === 'ready' ? 'Update the briefing with my new files' : 'That is everything I can find'}
                  </button>
                  <p className="ar-prep-small" style={{ marginTop: '0.5rem' }}>
                    We will write {who} a briefing from what you have added so far. You can add more later.
                  </p>
                </div>
              )}
              {state.usable.length === 0 && docs.length === 0 && briefing === 'idle' && (
                <p className="ar-prep-small">
                  Nothing added yet. Even one report helps, and you can add the rest later.
                </p>
              )}
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
