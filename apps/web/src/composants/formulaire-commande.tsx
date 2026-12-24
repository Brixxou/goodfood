'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type FormEvent, useState, useTransition } from 'react';
import { passerCommande } from '../actions';
import { usePanier, viderPanier } from '../panier';
import { DetailPanier } from './panier';

export function FormulaireCommande() {
  const panier = usePanier();
  const router = useRouter();
  const [erreur, setErreur] = useState('');
  const [enCours, demarrer] = useTransition();

  function envoyer(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault();
    if (!panier) return;
    const champs = new FormData(evenement.currentTarget);
    const champ = (nom: string) => String(champs.get(nom) ?? '').trim();
    demarrer(async () => {
      setErreur('');
      const { commande, erreur } = await passerCommande({
        restaurantId: panier.restaurantId,
        items: panier.lignes.map(({ dishId, quantity }) => ({ dishId, quantity })),
        deliveryAddress: {
          street: champ('street'),
          postalCode: champ('postalCode'),
          city: champ('city'),
          ...(champ('instructions') && { instructions: champ('instructions') }),
        },
      });
      if (!commande) return setErreur(erreur);
      router.push(`/commandes/${commande.id}`);
      viderPanier();
    });
  }

  return (
    <div className="deux-colonnes">
      <form className="formulaire" onSubmit={envoyer}>
        <h1>Où livrer ?</h1>
        <label>
          Numéro et rue
          <input name="street" required minLength={3} maxLength={200} autoComplete="address-line1" />
        </label>
        <div className="champs">
          <label>
            Code postal
            <input
              name="postalCode"
              required
              pattern="\d{5}"
              title="5 chiffres"
              inputMode="numeric"
              maxLength={5}
              autoComplete="postal-code"
            />
          </label>
          <label>
            Ville
            <input name="city" required maxLength={100} autoComplete="address-level2" />
          </label>
        </div>
        <label>
          Précisions pour le livreur (facultatif)
          <input name="instructions" maxLength={300} placeholder="Code, étage, bâtiment" />
        </label>
        {erreur && (
          <p className="erreur" role="alert">
            {erreur}
          </p>
        )}
        <button type="submit" className="bouton" disabled={!panier || enCours}>
          Continuer vers le paiement
        </button>
      </form>
      <aside className="panier visible" aria-label="Panier">
        <h2>Votre panier</h2>
        <DetailPanier />
        <Link href={panier ? `/restaurants/${panier.restaurantId}` : '/#restaurants'}>
          {panier ? 'Ajouter un plat' : 'Choisir un restaurant'}
        </Link>
      </aside>
    </div>
  );
}
