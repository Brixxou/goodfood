import createClient from 'openapi-fetch';
import { adresseApi } from './adresse';
import type { paths as Auth, components as ComposantsAuth } from './types/auth';
import type { components, paths as Delivery } from './types/delivery';

export type Course = components['schemas']['Course'];
export type Itineraire = components['schemas']['Itineraire'];
export type Session = ComposantsAuth['schemas']['Session'];

/** Une réponse prévue par le contrat, avec un message à montrer tel quel. */
export class Refus extends Error {
  constructor(
    readonly statut: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** Pas de réponse utilisable : téléphone sans réseau, passerelle injoignable ou service arrêté. */
export class Coupure extends Error {
  constructor() {
    super('Pas de connexion. Réessayez dans un instant.');
  }
}

/** Sans limite, un réseau très faible laisserait l'écran attendre sans rien dire. */
async function chercher(requete: Request): Promise<Response> {
  const arret = new AbortController();
  const minuterie = setTimeout(() => arret.abort(), 10_000);
  try {
    return await fetch(requete, { signal: arret.signal });
  } finally {
    clearTimeout(minuterie);
  }
}

const options = { baseUrl: adresseApi, fetch: chercher };
const auth = createClient<Auth>(options);
const delivery = createClient<Delivery>(options);

type Reponse<T> = Promise<{ data?: T; error?: unknown; response: Response }>;

async function lire<T>(envoi: Reponse<T>): Promise<T> {
  const { data, error, response } = await envoi.catch(() => {
    throw new Coupure();
  });
  if (data !== undefined) return data;
  const { code, message } = (error ?? {}) as { code?: string; message?: string };
  if (response.status >= 500 || !code || !message) throw new Coupure();
  throw new Refus(response.status, code, message);
}

export async function connecter(email: string, password: string): Promise<Session> {
  const session = await lire(auth.POST('/auth/login', { body: { email, password } }));
  if (session.user.role !== 'livreur') {
    throw new Refus(403, 'INTERDIT', 'Cette application est réservée aux livreurs.');
  }
  return session;
}

export function api(jeton: string) {
  const headers = { authorization: `Bearer ${jeton}` };
  const pour = (id: string) => ({ headers, params: { path: { id } } });
  return {
    disponibles: () => lire(delivery.GET('/deliveries/available', { headers })),
    enCours: () => lire(delivery.GET('/deliveries/mine', { headers })),
    itineraire: (id: string) => lire(delivery.GET('/deliveries/{id}/route', pour(id))),
    accepter: (id: string) => lire(delivery.POST('/deliveries/{id}/accept', pour(id))),
    recuperer: (id: string) => lire(delivery.POST('/deliveries/{id}/pickup', pour(id))),
    deposer: (id: string) => lire(delivery.POST('/deliveries/{id}/complete', pour(id))),
  };
}
