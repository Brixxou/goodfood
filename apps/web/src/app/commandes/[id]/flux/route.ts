import { API_URL } from '../../../../api/client';
import { lireSession } from '../../../../session';

/** Relaie le suivi en direct de order : le navigateur n'a pas le jeton, qui reste dans le cookie. */
export async function GET(requete: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await lireSession();
  if (!session) return new Response(null, { status: 401 });
  try {
    const flux = await fetch(`${API_URL}/orders/${encodeURIComponent(id)}/events`, {
      headers: { authorization: `Bearer ${session.jeton}` },
      cache: 'no-store',
      signal: requete.signal,
    });
    if (!flux.ok) return new Response(null, { status: flux.status });
    return new Response(flux.body, {
      headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-store' },
    });
  } catch {
    return new Response(null, { status: 503 });
  }
}
