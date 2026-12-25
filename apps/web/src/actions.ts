'use server';

import { randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { type Adresse, apiConnectee, type Commande } from './api/client';
import { accueilDe, COOKIE, decoder } from './session';

type Resultat = { commande: Commande; erreur?: undefined } | { commande?: undefined; erreur: string };

const PANNE = 'Le service ne répond pas. Réessayez dans un instant.';

/** Garde le jeton dans un cookie que le JavaScript de la page ne peut pas lire. */
export async function ouvrirSession(jeton: string, suite?: string) {
  const session = decoder(jeton);
  if (!session) return;
  (await cookies()).set(COOKIE, jeton, {
    httpOnly: true,
    sameSite: 'lax',
    // En local, le site est en HTTP.
    secure: (await headers()).get('x-forwarded-proto') === 'https',
    expires: new Date(session.exp * 1000),
  });
  redirect(session.role === 'client' && pageDuSite(suite) ? suite : accueilDe(session.role));
}

export async function fermerSession() {
  (await cookies()).delete(COOKIE);
  redirect('/');
}

export async function passerCommande(demande: {
  restaurantId: string;
  items: { dishId: string; quantity: number }[];
  deliveryAddress: Adresse;
}): Promise<Resultat> {
  return tenter((await apiConnectee()).POST('/orders', { body: demande }));
}

/**
 * La clé identifie l'essai : un double clic ou une coupure réseau la rejoue sans débiter deux fois.
 * Après un refus, une nouvelle clé est rendue pour l'essai suivant.
 */
export async function payer(id: string, cle: string, card: 'test-ok' | 'test-refusee') {
  let refuse = false;
  const resultat = await tenter(
    (await apiConnectee())
      .POST('/orders/{id}/payment', {
        params: { path: { id }, header: { 'Idempotency-Key': cle } },
        body: { card },
      })
      .then((reponse) => {
        refuse = reponse.response.status === 402;
        return reponse;
      }),
  );
  return { ...resultat, cle: refuse ? randomUUID() : cle };
}

export async function annuler(id: string): Promise<Resultat> {
  return tenter((await apiConnectee()).POST('/orders/{id}/cancel', { params: { path: { id } } }));
}

export async function avancer(id: string, status: 'PREPARING' | 'READY'): Promise<string | undefined> {
  const { erreur } = await tenter(
    (await apiConnectee()).POST('/orders/{id}/preparation', { params: { path: { id } }, body: { status } }),
  );
  revalidatePath('/cuisine');
  return erreur;
}

/** Rend le message d'erreur du service, prévu pour être affiché. */
async function tenter(appel: Promise<{ data?: Commande; error?: { message?: string } }>): Promise<Resultat> {
  try {
    const { data, error } = await appel;
    return data ? { commande: data } : { erreur: error?.message ?? PANNE };
  } catch {
    return { erreur: PANNE };
  }
}

/** Refuse les adresses d'autres sites, comme //exemple.com. */
function pageDuSite(suite?: string): suite is string {
  return !!suite && new URL(suite, 'https://site').origin === 'https://site' && suite.startsWith('/');
}
