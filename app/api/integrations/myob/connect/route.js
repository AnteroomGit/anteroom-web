import { getMyobAuthUrl } from '../../../../../lib/integrations/myob';
import { liveConnectionsOn, CONNECTIONS_OFF_MESSAGE } from '../../../../../lib/connections';

// Same pattern as the Xero connect route -- see that file's comments for
// why the client id travels as the OAuth 'state' param.
export async function GET(request) {
  if (!liveConnectionsOn()) return Response.json({ error: CONNECTIONS_OFF_MESSAGE }, { status: 404 });
  const { searchParams } = new URL(request.url);
  const clientId = searchParams.get('client_id');
  if (!clientId) {
    return Response.json({ error: 'Missing client_id' }, { status: 400 });
  }
  const state = Buffer.from(JSON.stringify({ clientId })).toString('base64url');
  return Response.redirect(getMyobAuthUrl(state));
}
