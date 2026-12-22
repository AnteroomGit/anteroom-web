// The band that opens a page: a small label, the page title in the big
// headline face, and an optional lead and note under it. Light is the version
// for directors and every page anyone can read. Dark is for practitioner pages.
//
//   eyebrow  small label above the title ("About", "Legal")
//   lead     one or two sentences under the title
//   meta     a small note under the lead ("Last updated ...")
//   tone     'light' (default) or 'dark'. Pass the same tone to <Header>.
//   align    'left' (default) or 'center' (forms)
//   overlap  true when the next block (a form card) hangs over the bottom edge,
//            or 'small' for a wide card that is only a few lines tall (a result)
export default function PageHead({ eyebrow, title, lead, meta, tone = 'light', align = 'left', overlap = false, children }) {
  const cls = ['ar-pagehead', `ar-tone-${tone}`, align === 'center' ? 'ar-pagehead-center' : '', overlap ? 'ar-pagehead-over' : '', overlap === 'small' ? 'ar-pagehead-over-sm' : '']
    .filter(Boolean)
    .join(' ');
  return (
    <section className={cls}>
      <div className="ar-wrap">
        {eyebrow && <p className="ar-eyebrow">{eyebrow}</p>}
        <h1 className="ar-pagehead-title">{title}</h1>
        {lead && <p className="ar-pagehead-lead">{lead}</p>}
        {meta && <p className="ar-hero-meta">{meta}</p>}
        {children}
      </div>
    </section>
  );
}
