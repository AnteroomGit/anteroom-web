'use client';

import { useEffect } from 'react';
import { CONTACT_EMAIL } from '../lib/site';

// The last line of defence: this replaces the whole page, including the
// layout, when the layout itself fails. Because the stylesheet may be part
// of what failed, it styles itself inline and uses nothing from the app.
export default function GlobalError({ error, reset }) {
  useEffect(() => {
    console.error('Site error:', error);
  }, [error]);

  return (
    <html lang="en-AU">
      <body style={{ margin: 0, fontFamily: 'system-ui, sans-serif', color: '#172120', background: '#E2EEEE' }}>
        <div style={{ maxWidth: 480, margin: '4rem auto', padding: '0 1.5rem', textAlign: 'center' }}>
          <h1 style={{ fontSize: '2rem', fontWeight: 800, lineHeight: 1.1, margin: '0 0 0.75rem' }}>Something went wrong on our side</h1>
          <p style={{ fontSize: '1.1rem', lineHeight: 1.6, margin: '0 0 1.5rem', color: '#4A5654' }}>
            Please try again. If it keeps happening, email {CONTACT_EMAIL} and tell us what you were doing.
          </p>
          <button
            type="button"
            onClick={() => reset()}
            style={{ background: '#0E4A4D', color: '#fff', border: 'none', borderRadius: 999, padding: '0.85rem 1.8rem', fontSize: '1.05rem', fontWeight: 700, cursor: 'pointer' }}
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
