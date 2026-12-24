import createClient from 'openapi-fetch';
import { cache } from 'react';
import { lireSession } from '../session';
import type { components as catalog, paths as cheminsCatalog } from './types/catalog';
import type { paths as cheminsOrder, components as order } from './types/order';

export type Restaurant = catalog['schemas']['Restaurant'];
export type Plat = catalog['schemas']['Plat'];
export type Commande = order['schemas']['Commande'];
export type Statut = Commande['status'];
export type Adresse = Commande['deliveryAddress'];

/** Seul le serveur du site appelle l'API, à travers la passerelle comme tout le monde. */
export const API_URL = process.env.API_URL ?? 'http://localhost:8080/api';

const api = createClient<cheminsCatalog>({ baseUrl: API_URL, cache: 'no-store' });

/** Client de l'API avec le jeton de l'utilisateur connecté. */
export async function apiConnectee() {
  const session = await lireSession();
  return createClient<cheminsOrder>({
    baseUrl: API_URL,
    cache: 'no-store',
    headers: session ? { authorization: `Bearer ${session.jeton}` } : undefined,
  });
}

export async function listerRestaurants(query: { city?: string; page: number; pageSize: number }) {
  const { data, response } = await api.GET('/catalog/restaurants', { params: { query } });
  if (!data) throw new Error(`catalog a répondu ${response.status}`);
  return data;
}

/** Rend null si le restaurant n'existe pas. Gardé en mémoire le temps d'une page : le titre et le contenu en ont besoin. */
export const lireRestaurant = cache(async (id: string) => {
  const { data, response } = await api.GET('/catalog/restaurants/{id}', { params: { path: { id } } });
  if (response.status === 404) return null;
  if (!data) throw new Error(`catalog a répondu ${response.status}`);
  return data;
});

export async function listerCommandes(status?: Statut) {
  const { data, response } = await (await apiConnectee()).GET('/orders', { params: { query: { status } } });
  if (!data) throw new Error(`order a répondu ${response.status}`);
  return data;
}

/** Rend null si la commande n'existe pas ou appartient à quelqu'un d'autre. */
export async function lireCommande(id: string) {
  const { data, response } = await (await apiConnectee()).GET('/orders/{id}', { params: { path: { id } } });
  if (response.status === 404) return null;
  if (!data) throw new Error(`order a répondu ${response.status}`);
  return data;
}
