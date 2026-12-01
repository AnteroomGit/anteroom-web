'use client';

import { useState, useEffect } from 'react';
import { initialsOf } from '../../lib/avatar';

// The picture on a practitioner's card, or their initials when there is no
// picture or it fails to load. It used to hide a broken picture and show
// nothing at all, which is why a bad link looked like a missing avatar.
export default function PractitionerAvatar({ url, name, initials, size = 46 }) {
  const [failed, setFailed] = useState(false);

  // A new picture gets a fresh chance, even if the last one failed.
  useEffect(() => { setFailed(false); }, [url]);

  if (url && !failed) {
    return (
      <img
        src={url}
        alt=""
        width={size}
        height={size}
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
        style={{
          width: size, height: size, flexShrink: 0, objectFit: 'cover',
          borderRadius: 'var(--radius-md)', background: '#fff', border: '1px solid var(--line)',
        }}
      />
    );
  }

  const small = size < 46;
  return (
    <div
      className="ar-avatar"
      aria-hidden="true"
      style={size === 46 ? undefined : { width: size, height: size, fontSize: small ? 'var(--text-sm)' : 'var(--text-xl)' }}
    >
      {initials || initialsOf(name)}
    </div>
  );
}
