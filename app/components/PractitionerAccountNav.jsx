'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '../../lib/supabase';

function PractitionerAccountNav({ active }) {
  const router = useRouter();
  const menu = useRef(null);
  // Only the items that genuinely apply on this side -- no "Accounting
  // software" (that's a client connecting their own books, not
  // something a practitioner has) and no "Your answers" (that's a
  // client-only concept). Profile, Availability, Appointments, and
  // Security are the real parity items.
  const items = [
    { id: 'dashboard', label: 'Dashboard', href: '/practitioner/dashboard' },
    { id: 'profile', label: 'Profile', href: '/practitioner/profile' },
    { id: 'availability', label: 'Availability', href: '/practitioner/availability' },
    { id: 'appointments', label: 'Appointments', href: '/practitioner/appointments' },
    { id: 'security', label: 'Security', href: '/practitioner/security' },
  ];

  // On a phone the menu is a row that scrolls sideways, and the current page's
  // tab can sit past the edge. Slide it into view (only that row moves, never the page).
  useEffect(() => {
    const box = menu.current;
    const tab = box && box.querySelector('a.active');
    if (!box || !tab) return;
    const b = box.getBoundingClientRect();
    const t = tab.getBoundingClientRect();
    if (t.right > b.right) box.scrollLeft += t.right - b.right + 8;
    else if (t.left < b.left) box.scrollLeft -= b.left - t.left + 8;
  }, [active]);

  async function handleLogout() {
    await supabase.auth.signOut();
    router.push('/');
  }

  return (
    <nav className="ar-account-nav" ref={menu}>
      {items.map((i) => (
        <a key={i.id} href={i.href} className={active === i.id ? 'active' : ''}>{i.label}</a>
      ))}
      <button onClick={handleLogout} className="logout">Log out</button>
    </nav>
  );
}

export default PractitionerAccountNav;
