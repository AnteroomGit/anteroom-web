// The services a practitioner can say they offer. One list, used by the sign-up
// form, the profile page and the admin page, so they can never drift apart.
// It lived inside the sign-up page before, which made every page that wanted
// it load the whole sign-up form too.
export const SPECIALTIES = [
  'Liquidation',
  'Voluntary Administration',
  'Small Business Restructuring',
  'Turnaround / Safe Harbour advice',
  'Members Voluntary Liquidation',
];
