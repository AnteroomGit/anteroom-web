import Footer from '../components/Footer';
import Header from '../components/Header';
import PageHead from '../components/PageHead';
import { pageMeta } from '../../lib/meta';

export const metadata = pageMeta({
  title: 'Terms of Service',
  description: 'The terms for using AnteRoom: what the free triage is and is not, what practitioners agree to, acceptable use, liability and governing law.',
  path: '/terms',
});

export default function Terms() {
  return (
    <div className="ar-root">
      <Header tone="light" />
      <main>
        <PageHead eyebrow="Legal" title="Terms of Service" meta="Last updated: 22 December 2026" />
        <div className="ar-prose">
          <p>
            These terms form the agreement between you and AnteRoom for using our platform.
            Please read them before you use AnteRoom, book a consultation, or list your practice.
            If anything here doesn't make sense, get in touch via our{' '}
            <a href="/contact">Contact page</a> before proceeding.
          </p>

          <h2>1. What AnteRoom is</h2>
          <p>
            AnteRoom is a triage and connection service. We help you understand your situation
            and connect you with independent, verified insolvency, restructuring, accounting, or
            legal professionals (<strong>practitioners</strong>). AnteRoom is not a party to any
            engagement you enter into with a practitioner, and we do not provide legal, financial,
            or professional advice.
          </p>

          <h2>2. Account registration</h2>
          <p>
            To book a consultation or list your practice, you need to create an account. You must
            provide accurate information and keep it up to date, and you're responsible for
            keeping your password confidential and for all activity under your account. Tell us
            straight away if you believe your account's been accessed without your permission. One
            account per person, please; don't create an account on behalf of someone else without
            their authority to do so.
          </p>

          <h2>3. For directors and other users</h2>
          <p>
            Information provided through AnteRoom, including triage results and any AI-generated
            summary, is general in nature and provided to help you decide whether and who to
            speak with. It is not a substitute for advice from a qualified professional about your
            specific circumstances. You're responsible for the accuracy of the information you
            provide, including anything shared through the triage questions or an uploaded
            document.
          </p>

          <h2>4. Adding reports and documents</h2>
          <p>
            You can choose to add reports and documents (such as a profit and loss, a balance
            sheet, ATO account balances or ATO letters) ahead of a consultation. By adding a
            file you authorise AnteRoom to have it read by an AI service and to keep a short
            summary of the figures it shows, for the sole purpose of writing a briefing for a
            practitioner you have booked a consultation with. We do not keep the file itself. You
            can remove a file at any time from your appointment page, which deletes its summary
            and any briefing written using it; it doesn't retract anything a practitioner has
            already read. AnteRoom doesn't verify the accuracy of the files you add or of what
            the AI reads from them: the accuracy of your own books and records remains your
            responsibility, and the AI can make mistakes. Please only add files about a business
            you are entitled to share information about. Connecting accounting software directly
            (Xero, MYOB, or Manager.io) is not available at the moment.
          </p>

          <h2>5. For practitioners</h2>
          <p>
            By listing your practice on AnteRoom, you confirm the registration and professional
            details you provide are accurate and current, and you remain solely responsible for
            your own professional, regulatory, and independence obligations in any matter you
            accept through AnteRoom. AnteRoom does not direct, supervise, or take responsibility
            for the professional services you provide.
          </p>
          <p>
            AnteRoom charges practitioners a flat, recurring membership fee only. We do not charge
            per referral, per appointment, or any fee calculated on the value of a matter. Your
            fee does not affect your position in search results or whether you're shown to a
            director. Matching is based only on practitioner type, location, and the director's
            triage answers. See <a href="/how-we-work">How We Work</a> for the full detail, which
            you're welcome to cite directly in your own independence disclosure.
          </p>
          <p>
            AnteRoom's founder is employed by an Australian insolvency advisory firm. That firm is
            permanently excluded from AnteRoom's practitioner network, and will not be listed or
            receive referrals under any circumstances.
          </p>
          <p>
            Where a director has added reports ahead of your consultation and a financial briefing
            has been written from them, that briefing is AI-written background material only. It
            draws on files the director supplied, and the figures have not been checked against
            their books. It is not advice, does not diagnose insolvency or recommend a pathway,
            and does not substitute for your own review of the director's actual books before
            forming any professional opinion.
          </p>

          <h2>6. Fees for directors</h2>
          <p>
            The triage questions, matching, and booking a consultation are free for directors and
            other users. Any fee for the practitioner's own services is a matter between you and
            that practitioner, agreed separately and not through AnteRoom.
          </p>

          <h2>7. Acceptable use</h2>
          <p>
            Don't use AnteRoom to provide false information, impersonate someone else, attempt to
            access another user's information without permission, scrape or systematically
            extract data from the platform, or interfere with its normal operation.
          </p>

          <h2>8. Availability of the platform</h2>
          <p>
            We aim to keep AnteRoom available and working properly, but we don't guarantee
            uninterrupted or error-free access. We may suspend, restrict, or change any part of
            the platform, including a specific feature such as reading uploaded reports,
            at any time, including for maintenance or if a third-party provider we rely on changes
            or withdraws their own service.
          </p>

          <h2>9. Third-party and practitioner information</h2>
          <p>
            Practitioner registration status shown on AnteRoom reflects the relevant public
            register (such as ASIC's register of registered liquidators) at the time we last
            checked it, and may not reflect real-time changes. We encourage you to independently
            verify a practitioner's current registration before engaging them. AnteRoom is not
            responsible for the accuracy of information a practitioner or a third-party service
            provides.
          </p>

          <h2>10. Intellectual property</h2>
          <p>
            AnteRoom and its content, branding, and underlying software belong to us or our
            licensors. You retain ownership of the information you submit (such as your triage
            answers and the reports you add), and by submitting it you grant us a
            licence to use it for the purposes described in our{' '}
            <a href="/privacy">Privacy Policy</a>, including generating summaries and briefings
            and sharing them with a practitioner you've chosen to book with.
          </p>

          <h2>11. Suspension and termination</h2>
          <p>
            You can stop using AnteRoom and ask us to delete your account at any time. We may
            suspend or terminate an account that breaches these terms, provides materially false
            information, or is used in a way that risks harming AnteRoom, its users, or its
            practitioner network, and we'll generally try to tell you why if we do.
          </p>

          <h2>12. Liability and indemnity</h2>
          <p>
            AnteRoom is provided on an "as is" basis. To the extent permitted by law, we're not
            liable for decisions made based on triage results or an AI-generated summary or
            briefing, for the conduct or advice of any practitioner you connect with through the
            platform, or for the accuracy of the files you add or of what is read from them.
            Nothing in these terms excludes a right or remedy you have under the
            Australian Consumer Law that can't lawfully be excluded. To the extent permitted by
            law, you agree to indemnify AnteRoom against any loss arising from your breach of
            these terms or your misuse of the platform.
          </p>

          <h2>13. Changes</h2>
          <p>
            We may update these terms from time to time. Continuing to use AnteRoom after a
            change means you accept the updated terms. We'll update the "last updated" date above
            whenever we do.
          </p>

          <h2>14. Governing law</h2>
          <p>These terms are governed by the laws of Victoria, Australia.</p>

          <h2>15. Contact</h2>
          <p>
            Questions about these terms can be sent via our <a href="/contact">Contact page</a>.
          </p>
        </div>
      </main>
      <Footer />
    </div>
  );
}
