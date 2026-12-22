# AnteRoom design notes

This describes what is built, not a wish list. If the code and this file
disagree, one of them is wrong and worth fixing. `app/globals.css` is the
source of truth for every value below.

## Who it is for

Two people. A company director who has just opened a letter from the ATO and
is worried, and a registered liquidator deciding whether to join. Every
choice gets checked against them, not against what looks modern. Calm,
plain, and obviously run by a real person.

## The look in one paragraph

One design for the whole site, in two tones. Big headlines in Karst, pill
shaped buttons and labels, round corners, white cards on pale grey-green
paper, and a coloured band at the top of every page. Directors see the light
tone: a pale teal band with dark teal text. Practitioners see the dark tone:
a dark teal band with white text. The layout is the same in both. It is flat
apart from one soft shadow under an example window. There are no gradients,
no glow, no stock photos and no icons used as decoration.

## Two tones

- Light is the default. Use it on every page a director or a visitor reads
  (homepage, guides, About, How We Work, Help, Contact, Privacy, Terms, log
  in, sign up, the director's account pages, and the error pages).
- Dark is for practitioners. Use it on the practitioner page
  (`/for-practitioners`), every page in the signed in practitioner area, and
  the admin page.
- A page picks its tone twice and the two must match: `<Header tone="...">`
  and the band under it (`<PageHead tone="...">`, or `ar-tone-dark` on a
  hero). The header then takes the colour of the band, so there is no seam.
  A test checks which pages are dark.
- The practitioner page has a white "For directors" button in its header
  (`<Header directorsLink />`). It is a button, not a link that hides on
  phones, so a director who lands there by mistake can always get back.

## Layout

- One wide content column: up to 1760px, with side padding that grows with
  the screen (`--page-max` and `--page-pad`). `.ar-wrap` holds it. The logo
  sits at the left edge and the menu at the right edge. The header, every
  section, the guide pages, the account pages and the footer all use the
  same edges so nothing looks inset. Text blocks keep their own narrow
  widths so lines stay easy to read.
- Every page opens on a band. A landing page uses `.ar-hero` (headline, lead,
  buttons, and an example window that hangs over the bottom edge). Every
  other page uses `PageHead` (`app/components/PageHead.jsx`): a small label,
  the title, and an optional lead and note. Form pages pass `overlap` so the
  card hangs over the band the way the example window does.
- The parts a page is built from: `.ar-facts-band` (four facts in a row),
  `.ar-steps` (numbered steps), `.ar-cards` with `.ar-feature` (cards that
  explain something), `.ar-guide-cards`, `.ar-faq` (questions that open),
  `.ar-cta-panel` (the closing panel, with `.ar-cta-slim` for a smaller one)
  and `.ar-window` (an example of the product).
- `.ar-card` is for a thing a person acts on (a practitioner, a form panel).
  It is a flex column so a button can sit at the bottom with
  `.ar-card-action`.
- A practitioner on the results page is a wide row card, one under the other
  (`.ar-prac-list`, `.ar-prac`, `PractitionerCard` in `Home.jsx`), not a grid
  of narrow tiles: there are only a handful of them, each has a long bio, and
  a director is comparing a few people. The card follows the width of the
  space it is in, not the screen (a container query on `.ar-prac`). Narrow
  (a phone, or the 300px preview on the profile and admin pages): everything
  stacks and the button is last. 44rem and up: who they are and their bio on
  the left, next available time and the button in a column on the right.
  80rem and up: who they are | bio and services | time and button.
- A bio shows its first four lines. When it is longer than that, a "Read full
  bio" button opens the rest in place and becomes "Show less"
  (`PractitionerBio` in `Home.jsx`). The button is there only when the text is
  really cut off, which is measured, because a "Read more" that reveals
  nothing is a control that does nothing. The line count in `BIO_PREVIEW_LINES`
  and `-webkit-line-clamp` in `.ar-card-bio` must match, and paragraphs in a
  bio stay paragraphs (`white-space: pre-line`).
- Reading pages use `.ar-prose`: a column about 42rem wide, lined up with the
  left edge of the page head above it.
- Guides use `GuideLayout`: page head, then the article on the left and a
  free check box with the list of other guides on the right.
- Account and practitioner pages put the menu (`.ar-account-nav`) on the left
  and the page on the right, under a `PageHead`.
- The check itself (the questions, the result, picking a time, the details
  and the "Request sent" screen, all in `Home.jsx`) is built the same way.
  A question is the page title on a centred band, with a "Back" button where
  the small label goes (`.ar-back`) and the answers in a card that hangs over
  the band (`.ar-form-page`, `.ar-auth-card`, `.ar-options`). The result uses
  a smaller overlap (`overlap="small"`) because its first card is only a few
  lines tall.
- On a phone the account menu wraps onto a few short rows of small buttons.
  It never scrolls sideways, so nothing hides off the edge.
- The header keeps one height with or without the menu pill in it (a
  `min-height` on `.ar-header`). The menu fills in after the page loads and a
  signed in menu has no pill, so without this the page jumped a little and
  signed in pages sat higher than the rest.

## Type

- Public Sans for body text and controls: 400 body, 500 labels, 600 buttons,
  700 emphasis.
- Karst (only the 300 and 800 files exist) is for headlines, page and
  section titles, big numbers and the wordmark. Never for body text, and never
  fake a weight. Turn ligatures off wherever it is used for words
  (`font-variant-ligatures: none`), or "Verified" reads as "Verlfied".
- `html { font-size: 120% }` on purpose, so 1rem is 19.2px and the text is
  comfortable to read. Do not change it without checking every page.
- Eleven sizes only: `--text-xs`, `--text-sm`, `--text-base`, `--text-md`,
  `--text-lg`, `--text-xl`, `--text-2xl`, `--text-hero`, `--text-display`
  (the landing page headline), `--text-title` (page and section titles) and
  `--text-stat` (big numbers). Use a token rather than writing a new size.

## Colour

Defined once on `.ar-root`.

- Surfaces: `--paper` (page), `--paper-raised` (panels, inputs).
- Text: `--ink`, `--ink-soft`. Lines: `--line`, `--line-strong`.
- Brand: `--brand`, `--brand-dark`, `--brand-tint`, `--on-dark` (text on a
  dark band), and `--brand-mid` for the second line of a headline on a light
  band. `--brand-mid` is for large text only, because it is below 4.5:1 on
  the pale band.
- Meaning colours, never decoration: `--clay` is an error or something
  destructive, `--amber` is waiting or an example label, `--sage` is success
  or verified. Each has a `-tint` for backgrounds.

## Spacing and corners

- `--space-1` (5px at base) to `--space-10`. Use a token, not a hand-picked
  number. Related things sit within `--space-5`; a new section starts at
  `--space-7` or more (`--gap` between big sections).
- One corner system: `--radius-sm` 10px for fields, `--radius-md` 14px for
  tiles and banners, `--radius-lg` 22px for cards, windows and dialogs,
  `--radius-xl` 32px for the big closing panel, and `--radius-pill` for
  buttons and small labels. Not a different radius on every element.
- Two shadows: `--shadow-pop` for dropdowns and dialogs, and
  `--shadow-window` for an example window hanging over a band. Nothing else
  has a shadow.

## Components

All plain CSS classes in `globals.css`: buttons (`.ar-btn-primary`,
`.ar-btn-ghost`, `.ar-btn-light` for a dark band, `.ar-btn-lg`), form parts
(`.ar-input`, `.ar-label`, `.ar-checkbox-row`), `.ar-tag` and `.ar-pill`,
`.ar-result-banner`, `.ar-callout`, `.ar-sources`, `.ar-founder`, and the
account and practitioner layouts. The practitioner area has a thin teal bar
down the left edge (`.ar-practitioner-rail`) and a small "Practitioner"
badge in the header so a practitioner always knows where they are.

The pictures inside the example windows and cards (`.ar-pp-*`) are made from
plain markup with made-up people and figures. Every one of them is labelled
as an example where it appears.

Boxes for writing (the contact message, bios, notes) are `AutoTextarea`, never
a bare `<textarea>`. The box is always as tall as its text, with `rows` as the
least it shows, so nothing is hidden behind a small scrollbar and there is no
drag handle to fiddle with. The contact form also gets a wider card
(`.ar-form-page-wide`) because it is the one form that is mostly a message.

The "Get ready for your call" page uses the `.ar-prep-*` classes: a plain
checklist with a round tick per row (the only icon on the page, because it
shows a state), one dashed drop area, and calm amber or clay text for a file
that is old or unusable. Nothing on it is decoration, and a file we cannot
use says why in one sentence and what to do instead.

## Motion

Almost none. The results screen fades in once, quiz steps slide in, and the
plus sign on a question turns into a cross when it opens. All of these switch
off for people who ask their device for reduced motion. Do not add page-load
animation.

## Things we do not do

- Purple or blue gradients, glass effects, glows, bento grids, stock photos
  of people shaking hands.
- Fake social proof: no logos, testimonials or user counts we cannot back
  up. Every example (a result, a practitioner, an appointment list) is
  labelled as made up, and nothing says "trusted by".
- Only real facts in the numbers: the free membership end date and the price
  come from `lib/pricing.js`, and the status words in the example are the real
  ones from the Appointments page.
- Controls that do nothing. A switch, a toggle or a "coming soon" setting
  that saves nothing is worse than no setting. The notifications page used
  to have these and now just says what actually happens.
- Facts we have not checked. Every guide lists its sources and the date it
  was last checked, and the dates, dollar amounts and deadlines come from
  the ATO, ASIC, the Federal Court or legislation. Update the date when you
  re-check, not before.
- Em dashes and en dashes anywhere in the copy or code. Use a comma, colon,
  full stop or the word "to". `npm test` fails if one appears, including as
  a `\u` escape or an HTML entity.
- Naming or implying a firm that has not agreed to be involved, or that is
  excluded from the network.

## Before you ship a change

1. Look at it. Render the page at desktop and phone width. Code that
   compiles is not the same as a page that looks right.
2. Run `npm test`.
3. Bump `BUILD_STAMP` in `lib/build.js` so the live page shows which version
   is running.
