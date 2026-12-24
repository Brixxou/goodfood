'use client';

import Link from 'next/link';
import { euros, sansMarque } from '../affichage';
import { changerQuantite, nombreDePlats, totalEstime, usePanier } from '../panier';

/** Le contenu du panier, avec les quantités modifiables. */
export function DetailPanier() {
  const panier = usePanier();
  if (!panier) {
    return <p className="panier-vide">Votre panier est vide. Ajoutez un plat pour commencer.</p>;
  }
  return (
    <>
      <p className="panier-restaurant">{sansMarque(panier.restaurantName)}</p>
      <ul className="lignes">
        {panier.lignes.map(({ dishId, name, priceCents, quantity }) => (
          <li key={dishId}>
            <span className="ligne-nom">{name}</span>
            <span className="ligne-prix">{euros(priceCents * quantity)}</span>
            <span className="quantite">
              <button
                type="button"
                aria-label={quantity === 1 ? `Retirer ${name}` : `Un de moins : ${name}`}
                onClick={() => changerQuantite(dishId, quantity - 1)}
              >
                −
              </button>
              <output aria-label={`Quantité : ${name}`}>{quantity}</output>
              <button
                type="button"
                aria-label={`Un de plus : ${name}`}
                disabled={quantity >= 20}
                onClick={() => changerQuantite(dishId, quantity + 1)}
              >
                +
              </button>
            </span>
          </li>
        ))}
      </ul>
      <p className="total">
        <span>Total</span>
        <span>{euros(totalEstime(panier))}</span>
      </p>
    </>
  );
}

/** À côté du menu sur grand écran, barre en bas sur téléphone. */
export function PanierLateral() {
  const panier = usePanier();
  const nombre = nombreDePlats(panier);
  return (
    <>
      <aside className="panier" aria-label="Panier">
        <h2>Votre panier</h2>
        <DetailPanier />
        {panier && (
          <Link className="bouton" href="/commande">
            Commander
          </Link>
        )}
      </aside>
      {panier && (
        <Link className="bouton barre-panier" href="/commande">
          <span>Voir le panier ({nombre})</span>
          <span>{euros(totalEstime(panier))}</span>
        </Link>
      )}
    </>
  );
}

export function LienPanier() {
  const nombre = nombreDePlats(usePanier());
  return <Link href="/commande">Panier{nombre > 0 && ` (${nombre})`}</Link>;
}
