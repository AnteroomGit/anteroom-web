// Whether directors can connect Xero, MYOB or Manager.io from their account.
//
// It is off. Directors add their reports as files on their appointment page
// instead (see app/account/appointments/[id]/prepare/page.jsx), which works
// with every accounting package and needs nothing from Xero or MYOB.
//
// The connection code is kept, switched off at the front door: while this is
// off, the pages do not offer a connection and every connect and callback
// route refuses. That matters because those routes have known weaknesses (the
// link between a login and an OAuth return is not signed, and the saved
// tokens are not encrypted), so they must not be reachable until those are
// fixed. Set NEXT_PUBLIC_LIVE_CONNECTIONS=true in Vercel only after that.
export function liveConnectionsOn() {
  return process.env.NEXT_PUBLIC_LIVE_CONNECTIONS === 'true';
}

export const CONNECTIONS_OFF_MESSAGE = 'Connecting accounting software is not available yet.';
