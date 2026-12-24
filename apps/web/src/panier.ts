'use client';

import { useSyncExternalStore } from 'react';

export interface LignePanier {
  dishId: string;
  name: string;
  /** Prix lu à l'ajout, pour l'affichage. Le montant à payer est calculé par le serveur. */
  priceCents: number;
  imageUrl?: string;
  quantity: number;
}

/** Un panier ne contient que les plats d'un seul restaurant. */
export interface Panier {
  restaurantId: string;
  restaurantName: string;
  lignes: LignePanier[];
}

const CLE = 'panier';
const MAX = 20;
const abonnes = new Set<() => void>();
let texte: string | null = null;
let panier: Panier | null = null;

function lire(): Panier | null {
  const actuel = localStorage.getItem(CLE);
  if (actuel !== texte) {
    texte = actuel;
    try {
      const lu = JSON.parse(actuel ?? 'null') as Panier | null;
      panier = lu?.lignes.length ? lu : null;
    } catch {
      panier = null;
    }
  }
  return panier;
}

function ecrire(nouveau: Panier | null) {
  if (nouveau?.lignes.length) localStorage.setItem(CLE, JSON.stringify(nouveau));
  else localStorage.removeItem(CLE);
  for (const prevenir of abonnes) prevenir();
}

function sabonner(prevenir: () => void) {
  abonnes.add(prevenir);
  // Changement fait dans un autre onglet.
  window.addEventListener('storage', prevenir);
  return () => {
    abonnes.delete(prevenir);
    window.removeEventListener('storage', prevenir);
  };
}

/** Rend null si le panier est vide, et toujours null pendant le rendu par le serveur. */
export const usePanier = () => useSyncExternalStore(sabonner, lire, () => null);

export const viderPanier = () => ecrire(null);

/** Ajoute un plat. Un panier d'un autre restaurant est remplacé : l'appelant demande confirmation avant. */
export function ajouter(restaurant: { id: string; name: string }, plat: Omit<LignePanier, 'quantity'>) {
  const actuel = lire();
  const lignes = actuel?.restaurantId === restaurant.id ? actuel.lignes : [];
  const deja = lignes.find(({ dishId }) => dishId === plat.dishId);
  ecrire({
    restaurantId: restaurant.id,
    restaurantName: restaurant.name,
    lignes: deja
      ? lignes.map((l) => (l === deja ? { ...l, quantity: Math.min(l.quantity + 1, MAX) } : l))
      : [...lignes, { ...plat, quantity: 1 }],
  });
}

/** Une quantité à zéro retire le plat. */
export function changerQuantite(dishId: string, quantity: number) {
  const actuel = lire();
  if (!actuel || quantity > MAX) return;
  const lignes = actuel.lignes.map((l) => (l.dishId === dishId ? { ...l, quantity } : l));
  ecrire({ ...actuel, lignes: lignes.filter((l) => l.quantity > 0) });
}

export const nombreDePlats = (p: Panier | null) => p?.lignes.reduce((n, l) => n + l.quantity, 0) ?? 0;
export const totalEstime = (p: Panier | null) =>
  p?.lignes.reduce((somme, l) => somme + l.quantity * l.priceCents, 0) ?? 0;
