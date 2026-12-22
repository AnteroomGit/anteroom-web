import Header from '../components/Header';
import Footer from '../components/Footer';
import { pageMeta } from '../../lib/meta';
import { MONTHLY_PRICE_LABEL, foundingEndLabel } from '../../lib/pricing';

export const metadata = pageMeta({
  title: 'For registered liquidators',
  description: 'AnteRoom introduces company directors to verified registered liquidators for a flat membership fee. No per-referral fees and no paying for position.',
  path: '/for-practitioners',
});

// This page says when the founding period ends and stops saying it once that
// day has passed (see lib/pricing.js). A page like this is built once and then
// reused, so ask Next to rebuild it at most once an hour. Without this the old
// sentence could stay up long after the date.
export const revalidate = 3600;

const REQUEST_INVITATION = '/contact?topic=practitioner';

// The statuses a practitioner can set on an enquiry. This is the same list as
// the Appointments page, and a test checks the two stay the same.
const STATUSES = ['New', 'Consulted', 'Engaged: SBR', 'Engaged: VA', 'Engaged: Liquidation', 'Engaged: Other', 'No further action'];

// Everything below is made up, and the page says so wherever it appears. No
// real director, business, practitioner or figure is used. The names, dates
// and amounts live in this one block so the example stays consistent and is
// easy to refresh when the dates start to look old.
const EXAMPLE = {
  director: 'Dana Example',
  business: 'Example Pty Ltd',
  asked: '20 Dec 2026',
  revenue: '$1,420,000',
  period: '12 months to 30 Nov 2026',
  netLoss: '$86,000',
  ato: '$212,400',
  atoAsAt: '15 Dec 2026',
  creditors: '$341,900',
  overdue: '$122,000',
  balanceSheetCreditors: '$329,500',
};

const REQUESTS = [
  { name: EXAMPLE.director, business: EXAMPLE.business, day: '20 Dec', on: true, chips: [['New', 'white'], ['Briefing ready', 'sage']] },
  { name: 'Sam Sample', business: 'Sample Trading Pty Ltd', day: '19 Dec', chips: [['New', 'tint'], ['Files in, no briefing yet', 'amber']] },
  { name: 'Pat Placeholder', business: 'Placeholder Services Pty Ltd', day: '15 Dec', chips: [['Consulted', 'tint']] },
];

// The membership cell in the facts band. It says only what has been decided:
// a date, a price, both, or neither.
function membershipFact(endLabel, price) {
  if (endLabel && price) return ['Free', `Membership until ${endLabel}, then ${price}`];
  if (endLabel) return ['Free', `Membership until ${endLabel}`];
  if (price) return [price, 'Membership, the same for every member'];
  return ['Flat fee', 'Membership, the same for every member'];
}

// The first answer in the questions list, built from the same two decisions.
function costAnswer(endLabel, price) {
  let membership = 'Membership is a flat fee, the same for every member.';
  if (endLabel && price) membership = `Your membership is free until ${endLabel}, then ${price}, the same for every member.`;
  else if (endLabel) membership = `Your membership is free until ${endLabel}. After that it is a flat fee, the same for every member.`;
  else if (price) membership = `Membership is ${price}, the same for every member.`;
  return `Directors pay nothing. ${membership} It is unconnected to how many directors you meet or what work results. There are no referral fees and no success fees.`;
}

function Chip({ tone = 'tint', children }) {
  return <span className={`ar-pp-chip ar-pp-chip-${tone}`}>{children}</span>;
}

// The page a practitioner lands on from "For practitioners" or "List your
// practice". Everything here describes what the product does today. The
// founding period end date and the monthly price are decisions for Jack and
// live in lib/pricing.js; they only appear on this page once they are set.
export default function ForPractitioners() {
  const endLabel = foundingEndLabel();
  const [membershipValue, membershipLabel] = membershipFact(endLabel, MONTHLY_PRICE_LABEL);

  const faq = [
    ['What does it cost?', costAnswer(endLabel, MONTHLY_PRICE_LABEL)],
    ['Can a practitioner pay to appear higher?', 'No. Where you appear in the list is never affected by what anyone pays.'],
    [
      'Is the briefing advice?',
      "No. It is written by AI from the files the director added. The figures are as read from those files and have not been checked against the director's books, and the briefing does not say whether the business is solvent or suggest a pathway. It is background reading, not a substitute for your own review.",
    ],
    ['What if a director does not add any reports?', 'You still get their answers and the notice they received. Adding reports is optional for the director.'],
    ['How is my registration checked?', "By phone, and against ASIC's register of registered liquidators, before your profile is shown to directors."],
    [
      'Is there a conflict of interest?',
      <>
        AnteRoom&apos;s founder works inside an Australian insolvency advisory firm. That firm is
        permanently excluded from the network, so the relationship can never influence who a director
        is shown. The detail is in the conflict of interest policy on <a href="/how-we-work">How We Work</a>.
      </>,
    ],
  ];

  return (
    <div className="ar-root">
      <Header tone="dark" />

      <main className="ar-pp">
        <section className="ar-pp-hero ar-dark">
          <div className="ar-wrap">
            <p className="ar-pp-eyebrow">For registered liquidators, including SBR practitioners</p>
            <h1 className="ar-pp-h1">
              Meet directors earlier, <span>with their situation already summarised.</span>
            </h1>
            <p className="ar-pp-lead">
              AnteRoom is a free triage tool for Australian company directors facing ATO debt,
              Director Penalty Notices and statutory demands. When a director asks to speak with you,
              you see their answers first, and a short briefing from any reports they choose to add.
            </p>
            <div className="ar-pp-actions">
              <a href={REQUEST_INVITATION} className="ar-pp-btn">Request an invitation</a>
              <a href="/how-we-work" className="ar-pp-link-light">How verification and fees work</a>
            </div>
            <p className="ar-pp-meta">AnteRoom is invitation only while it launches.</p>

            <div
              className="ar-pp-window"
              role="img"
              aria-label="Example of what a practitioner sees: a list of requests from directors and, beside it, a short briefing written from the reports one director added. The names, businesses and figures are made up."
            >
              <div className="ar-pp-window-bar">
                <span><strong>Appointments</strong> <span className="ar-pp-soft">&middot; requests from directors</span></span>
                <Chip tone="amber">Example, made-up directors and figures</Chip>
              </div>
              <div className="ar-pp-window-body">
                <div className="ar-pp-list">
                  {REQUESTS.map((r) => (
                    <div key={r.name} className={r.on ? 'ar-pp-row ar-pp-row-on' : 'ar-pp-row'}>
                      <div className="ar-pp-row-top"><strong>{r.name}</strong><span className="ar-pp-soft">{r.day}</span></div>
                      <div className="ar-pp-row-co">{r.business}</div>
                      <div className="ar-pp-chips">
                        {r.chips.map(([label, tone]) => <Chip key={label} tone={tone}>{label}</Chip>)}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="ar-pp-pane">
                  <div className="ar-pp-pane-head">
                    <span className="ar-pp-pane-title">{EXAMPLE.business}</span>
                    <Chip tone="sage">Briefing ready</Chip>
                  </div>
                  <p className="ar-pp-pane-sub">
                    {EXAMPLE.director} asked for a consultation on {EXAMPLE.asked}. Notice reported: Director Penalty Notice.
                  </p>
                  <div className="ar-pp-brief">
                    <p className="ar-pp-brief-note">
                      Written by AI from 4 files the director added. The figures are as read from those
                      files and have not been checked against their books.
                    </p>
                    <p className="ar-pp-brief-h">At a glance</p>
                    <ul>
                      <li>Revenue {EXAMPLE.revenue} for the {EXAMPLE.period}, net loss {EXAMPLE.netLoss}.</li>
                      <li>ATO account: {EXAMPLE.ato} owing as at {EXAMPLE.atoAsAt}.</li>
                      <li>Trade creditors {EXAMPLE.creditors}, of which {EXAMPLE.overdue} is more than 60 days overdue.</li>
                    </ul>
                    <p className="ar-pp-brief-h">Gaps and things to confirm</p>
                    <ul>
                      <li>
                        The balance sheet shows trade creditors of {EXAMPLE.balanceSheetCreditors}. The aged
                        payables list totals {EXAMPLE.creditors}.
                      </li>
                    </ul>
                    <p className="ar-pp-brief-foot">
                      Also not provided: Aged receivables; ATO letters and notices; Latest BAS and super; Bank statements.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="ar-pp-after-window" aria-label="At a glance">
          <div className="ar-wrap">
            <dl className="ar-pp-facts">
              <div className="ar-pp-fact"><dt>What directors pay</dt><dd>$0</dd></div>
              <div className="ar-pp-fact"><dt>Referral fees and success fees</dt><dd>$0</dd></div>
              <div className="ar-pp-fact"><dt>{membershipLabel}</dt><dd className={membershipValue.length > 9 ? 'ar-pp-fact-long' : undefined}>{membershipValue}</dd></div>
              <div className="ar-pp-fact"><dt>Paid placement in results</dt><dd>No</dd></div>
            </dl>
          </div>
        </section>

        <section className="ar-pp-section">
          <div className="ar-wrap">
            <h2 className="ar-pp-title">What you get</h2>
            <p className="ar-pp-sub">The tools are small on purpose. The point is a better first conversation.</p>
            <div className="ar-pp-cards">
              <article className="ar-pp-card">
                <p className="ar-pp-card-n">01</p>
                <h3>A verified profile</h3>
                <p className="ar-pp-card-text">
                  Your name, firm, suburb, specialties and a short bio, with a verified badge once your
                  registration has been checked.
                </p>
                <div className="ar-pp-preview">
                  <div className="ar-pp-tile">
                    <div className="ar-pp-profile">
                      <span className="ar-pp-avatar" aria-hidden="true">AE</span>
                      <div>
                        <div className="ar-pp-profile-name"><strong>Alex Example</strong> <Chip tone="sage">Verified</Chip></div>
                        <div className="ar-pp-soft">Example Advisory, Melbourne VIC</div>
                      </div>
                    </div>
                    <div className="ar-pp-chips ar-pp-chips-top">
                      <Chip>Liquidation</Chip>
                      <Chip>Voluntary Administration</Chip>
                      <Chip>Small Business Restructuring</Chip>
                    </div>
                  </div>
                  <p className="ar-pp-note">Example only, not a real practitioner.</p>
                </div>
              </article>

              <article className="ar-pp-card">
                <p className="ar-pp-card-n">02</p>
                <h3>Their answers first</h3>
                <p className="ar-pp-card-text">
                  You see the answers they gave, the notice they received and anything they chose to add,
                  with a short case summary you can download as a PDF. It is marked as self-reported
                  background, not advice.
                </p>
                <div className="ar-pp-preview">
                  <div className="ar-pp-tile">
                    <strong>Short case summary (PDF)</strong>
                    <div className="ar-pp-soft">Self-reported background from the director, not advice.</div>
                  </div>
                  <p className="ar-pp-note">One for each enquiry.</p>
                </div>
              </article>

              <article className="ar-pp-card">
                <p className="ar-pp-card-n">03</p>
                <h3>Their numbers, summarised</h3>
                <p className="ar-pp-card-text">
                  If a director adds their latest reports, AnteRoom reads them and writes you a short
                  briefing before the call. It says it is AI-written, says which files it was built from
                  and lists what is missing.
                </p>
                <div className="ar-pp-preview">
                  <div className="ar-pp-stats">
                    <div className="ar-pp-stat"><span>Revenue, {EXAMPLE.period}</span><strong>{EXAMPLE.revenue}</strong></div>
                    <div className="ar-pp-stat"><span>ATO owing, as at {EXAMPLE.atoAsAt}</span><strong>{EXAMPLE.ato}</strong></div>
                    <div className="ar-pp-stat"><span>Trade creditors over 60 days</span><strong>{EXAMPLE.overdue}</strong></div>
                  </div>
                  <p className="ar-pp-note">Example, made-up figures.</p>
                </div>
              </article>

              <article className="ar-pp-card">
                <p className="ar-pp-card-n">04</p>
                <h3>Simple tracking</h3>
                <p className="ar-pp-card-text">
                  Set a status on each enquiry and keep private notes that the director never sees.
                  Requests appear in your AnteRoom dashboard.
                </p>
                <div className="ar-pp-preview">
                  <div className="ar-pp-tile">
                    <div className="ar-pp-chips">
                      {STATUSES.map((s, i) => <Chip key={s} tone={i === 0 ? 'on' : 'plain'}>{s}</Chip>)}
                    </div>
                    <div className="ar-pp-private">
                      <strong>Private note</strong> <span className="ar-pp-soft">(only you see this)</span>
                      <br />
                      Wants to wait for the ATO reply before deciding.
                    </div>
                  </div>
                  <p className="ar-pp-note">Example note, made up.</p>
                </div>
              </article>
            </div>
          </div>
        </section>

        <section className="ar-pp-section">
          <div className="ar-wrap">
            <h2 className="ar-pp-title">How you join</h2>
            <ol className="ar-pp-steps">
              <li>
                <h3>Ask for an invitation</h3>
                <p>Send a short message with your name, firm and ASIC registered liquidator number.</p>
              </li>
              <li>
                <h3>We check your registration</h3>
                <p>
                  We confirm who you are by phone and check your registration against
                  ASIC&apos;s register of registered liquidators.
                </p>
              </li>
              <li>
                <h3>Set up your login</h3>
                <p>
                  You get a personal link. Your name and registration number are filled in from
                  our call, and you add your firm details and what you do.
                </p>
              </li>
              <li>
                <h3>Directors can find you</h3>
                <p>
                  Once you are verified, your profile appears in the list of practitioners directors
                  see after the check. Where you appear is never affected by what anyone pays.
                </p>
              </li>
            </ol>
          </div>
        </section>

        <section className="ar-pp-section">
          <div className="ar-wrap ar-pp-faq-layout">
            <div>
              <h2 className="ar-pp-title">Questions</h2>
              <p className="ar-pp-sub">
                The short answers. The long ones are on <a href="/how-we-work">How We Work</a>,
                including what you can say about AnteRoom in your own DIRRI.
              </p>
            </div>
            <div className="ar-pp-faq">
              {faq.map(([question, answer]) => (
                <details key={question}>
                  <summary>{question}</summary>
                  <p>{answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="ar-pp-section ar-pp-section-last">
          <div className="ar-wrap">
            <div className="ar-pp-cta ar-dark">
              <div>
                <h2>Registered liquidator? <span>Ask for an invitation.</span></h2>
                <p>AnteRoom is invitation only while it launches.</p>
              </div>
              <a href={REQUEST_INVITATION} className="ar-pp-btn">Request an invitation</a>
            </div>
            <p className="ar-pp-footnote">
              Already invited? Use the personal link we sent you. Already a member? <a href="/login">Log in</a>.
            </p>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
