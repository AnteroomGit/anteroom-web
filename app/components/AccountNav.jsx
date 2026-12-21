'use client';

import { useRouter } from 'next/navigation';
import { supabase } from '../../lib/supabase';
import { liveConnectionsOn } from '../../lib/connections';

function AccountNav({ active }) {
  const router = useRouter();
  const items = [
    { id: 'profile', label: 'Profile', href: '/account/profile' },
    { id: 'answers', label: 'Your answers', href: '/account/answers' },
    { id: 'appointments', label: 'Appointments', href: '/account/appointments' },
    { id: 'integrations', label: 'Accounting software', href: '/account/integrations' },
    { id: 'security', label: 'Security', href: '/account/security' },
    { id: 'notifications', label: 'Notifications', href: '/account/notifications' },
  // Connecting Xero or MYOB is switched off for now (see lib/connections.js),
  // so the menu does not offer it. Reports are added on the appointment page.
  ].filter((i) => i.id !== 'integrations' || liveConnectionsOn());

  async function handleLogout() {
    await supabase.auth.signOut();
    router.push('/');
  }

  return (
    <nav className="ar-account-nav">
      {items.map((i) => (
        <a key={i.id} href={i.href} className={active === i.id ? 'active' : ''}>{i.label}</a>
      ))}
      <button onClick={handleLogout} className="logout">Log out</button>
    </nav>
  );
}

export default AccountNav;
