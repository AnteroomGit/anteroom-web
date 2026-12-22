'use client';

import Header from '../../components/Header';
import PageHead from '../../components/PageHead';
import Footer from '../../components/Footer';
import PractitionerAccountNav from '../../components/PractitionerAccountNav';
import ChangePasswordForm from '../../components/ChangePasswordForm';
import DeleteAccount from '../../components/DeleteAccount';

export default function PractitionerSecurity() {
  return (
    <div className="ar-root">
      <Header tone="dark" />
      <main>
        <PageHead eyebrow="Your practice" tone="dark" title="Security" />
        <div className="ar-account-layout">
          <PractitionerAccountNav active="security" />
          <div>
            <ChangePasswordForm />

            <DeleteAccount
              cardText="Permanently deletes your login and profile. Past appointments stay on record for any client you saw, just no longer linked to your account. There's no undo."
              dialogText="This permanently deletes your login and profile. This can't be undone."
            />
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
