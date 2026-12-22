'use client';

import Header from '../../components/Header';
import PageHead from '../../components/PageHead';
import Footer from '../../components/Footer';
import AccountNav from '../../components/AccountNav';
import ChangePasswordForm from '../../components/ChangePasswordForm';
import DeleteAccount from '../../components/DeleteAccount';

export default function Security() {
  return (
    <div className="ar-root">
      <Header tone="light" />
      <main>
        <PageHead eyebrow="Your account" title="Security" />
        <div className="ar-account-layout">
          <AccountNav active="security" />
          <div>

            <ChangePasswordForm />

            <div className="ar-card" style={{ maxWidth: 480, marginBottom: '1.5rem' }}>
              <p style={{ fontWeight: 600, margin: 0 }}>Your data</p>
              <p style={{ fontSize: 'var(--text-sm)', color: 'var(--ink-soft)', lineHeight: 1.6 }}>
                You can request a copy of the information we hold about you at any time through our{' '}
                <a href="/contact" style={{ color: 'var(--brand)' }}>Contact page</a>.
              </p>
            </div>

            <DeleteAccount
              cardText="Permanently deletes your login, profile, appointment history, and any connected accounting data. There's no undo."
              dialogText="This permanently deletes your login, profile, appointment history, and any connected accounting data. This can't be undone."
            />
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
