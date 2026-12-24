'use client';

import { useRef } from 'react';
import { sansMarque } from '../affichage';
import type { Plat } from '../api/client';
import { ajouter, usePanier } from '../panier';

type Props = { restaurant: { id: string; name: string }; plat: Plat };

export function BoutonAjouter({ restaurant, plat }: Props) {
  const panier = usePanier();
  const dialogue = useRef<HTMLDialogElement>(null);
  const quantite =
    panier?.restaurantId === restaurant.id
      ? panier.lignes.find(({ dishId }) => dishId === plat.id)?.quantity
      : undefined;

  const { id: dishId, name, priceCents, imageUrl } = plat;
  const confirmer = () => ajouter(restaurant, { dishId, name, priceCents, imageUrl });

  function cliquer() {
    if (panier && panier.restaurantId !== restaurant.id) dialogue.current?.showModal();
    else confirmer();
  }

  return (
    <>
      <button type="button" className="ajouter" aria-label={`Ajouter ${name}`} onClick={cliquer}>
        {quantite ? `Ajouté (${quantite})` : 'Ajouter'}
      </button>
      <dialog ref={dialogue} aria-labelledby={`remplacer-${dishId}`}>
        <h2 id={`remplacer-${dishId}`}>Changer de restaurant ?</h2>
        <p>
          Votre panier contient des plats de {sansMarque(panier?.restaurantName ?? '')}. Une commande vient
          d'un seul restaurant : ce panier sera remplacé.
        </p>
        <form method="dialog" className="actions">
          <button type="submit" className="bouton" onClick={confirmer}>
            Remplacer le panier
          </button>
          <button type="submit" className="bouton clair">
            Garder mon panier
          </button>
        </form>
      </dialog>
    </>
  );
}
