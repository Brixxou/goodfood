import createClient from 'openapi-fetch';
import { cache } from 'react';
import type { components, paths } from './catalog';

export type Restaurant = components['schemas']['Restaurant'];
export type Plat = components['schemas']['Plat'];

/** Les pages sont rendues par le serveur, qui passe lui aussi par la passerelle. */
const api = createClient<paths>({
  baseUrl: process.env.API_URL ?? 'http://localhost:8080/api',
  cache: 'no-store',
});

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
