import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';

export const COOKIE = 'jeton';

type Role = 'client' | 'restaurant' | 'livreur' | 'admin';

export interface Session {
  jeton: string;
  name: string;
  role: Role;
  /** Fin de validité, en secondes. */
  exp: number;
}

/**
 * Lit le contenu du jeton sans vérifier sa signature : il sert seulement à choisir quoi afficher.
 * Les données viennent des services, qui vérifient le jeton à chaque appel.
 */
export function decoder(jeton: string): Session | null {
  try {
    const contenu = JSON.parse(Buffer.from(jeton.split('.')[1] ?? '', 'base64url').toString());
    const { name, role, exp } = contenu;
    if (typeof name !== 'string' || typeof role !== 'string' || typeof exp !== 'number') return null;
    return exp * 1000 > Date.now() ? { jeton, name, role: role as Role, exp } : null;
  } catch {
    return null;
  }
}

export const lireSession = cache(async (): Promise<Session | null> => {
  const jeton = (await cookies()).get(COOKIE)?.value;
  return jeton ? decoder(jeton) : null;
});

/** Envoie vers la connexion si personne n'est connecté, puis revient à la page demandée. */
export async function exigerRole(role: Role, page: string): Promise<Session> {
  const session = await lireSession();
  if (!session) redirect(`/connexion?suite=${encodeURIComponent(page)}`);
  if (session.role !== role) redirect(accueilDe(session.role));
  return session;
}

export function accueilDe(role: Role) {
  return role === 'restaurant' ? '/cuisine' : '/';
}
