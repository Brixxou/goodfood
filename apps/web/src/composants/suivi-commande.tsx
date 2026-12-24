'use client';

import { useEffect, useState } from 'react';
import { euros, LIBELLES, sansMarque } from '../affichage';
import type { Commande, Statut } from '../api/client';
import { Paiement } from './paiement';

const ETAPES: { statut: Statut; texte: string }[] = [
  { statut: 'PAID', texte: 'Le restaurant a reçu votre commande.' },
  { statut: 'PREPARING', texte: 'La cuisine prépare vos plats.' },
  { statut: 'READY', texte: 'Un livreur va passer la prendre.' },
  { statut: 'DELIVERING', texte: 'Le livreur arrive chez vous.' },
  { statut: 'DELIVERED', texte: 'Bon appétit !' },
];
const TITRES: Partial<Record<Statut, string>> = {
  PENDING_PAYMENT: 'Plus qu’à payer',
  PAYMENT_FAILED: 'Paiement refusé',
  PAID: 'Commande envoyée',
  READY: 'C’est prêt',
  DELIVERED: 'Bon appétit !',
  CANCELLED: 'Commande annulée',
};
const TERMINES: Statut[] = ['DELIVERED', 'CANCELLED'];

export function SuiviCommande({ initiale, cle }: { initiale: Commande; cle: string }) {
  const [commande, setCommande] = useState(initiale);
  const enDirect = useSuivi(commande, setCommande);
  const { status, items, totalCents, restaurantName, deliveryAddress: adresse } = commande;
  const aPayer = status === 'PENDING_PAYMENT' || status === 'PAYMENT_FAILED';
  const rang = ETAPES.findIndex(({ statut }) => statut === status);

  return (
    <div className="deux-colonnes">
      <section className="suivi">
        <h1 aria-live="polite">{TITRES[status] ?? LIBELLES[status]}</h1>
        {!enDirect && !TERMINES.includes(status) && (
          <p className="avertissement" role="status">
            Connexion perdue. Le suivi reprend dès qu'elle revient.
          </p>
        )}
        {aPayer && <Paiement commande={commande} cleInitiale={cle} onChange={setCommande} />}
        {rang >= 0 && (
          <ol className="etapes">
            {ETAPES.map(({ statut, texte }, i) => (
              <li
                key={statut}
                className={i < rang || status === 'DELIVERED' ? 'faite' : i === rang ? 'actuelle' : undefined}
                aria-current={i === rang ? 'step' : undefined}
              >
                <strong>{LIBELLES[statut]}</strong>
                {i === rang && <span>{texte}</span>}
              </li>
            ))}
          </ol>
        )}
        {status === 'CANCELLED' && <p>Vous n'avez pas été débité.</p>}
      </section>

      <aside className="panier visible" aria-label="Résumé de la commande">
        <h2>{sansMarque(restaurantName)}</h2>
        <ul className="lignes">
          {items.map(({ dishId, name, unitPriceCents, quantity }) => (
            <li key={dishId}>
              <span className="ligne-nom">
                {quantity} × {name}
              </span>
              <span className="ligne-prix">{euros(unitPriceCents * quantity)}</span>
            </li>
          ))}
        </ul>
        <p className="total">
          <span>Total</span>
          <span>{euros(totalCents)}</span>
        </p>
        <p className="livraison">
          <strong>Livraison</strong>
          {adresse.street}, {adresse.postalCode} {adresse.city}
          {adresse.instructions && <span>{adresse.instructions}</span>}
        </p>
      </aside>
    </div>
  );
}

/** Suit la commande en direct. Rend false tant que la connexion est coupée. */
function useSuivi({ id, status }: Commande, onChange: (commande: Commande) => void) {
  const [enDirect, setEnDirect] = useState(true);
  const termine = TERMINES.includes(status);

  useEffect(() => {
    if (termine) return;
    let source: EventSource;
    let reprise: ReturnType<typeof setTimeout>;
    const ouvrir = () => {
      source = new EventSource(`/commandes/${id}/flux`);
      // L'état complet arrive à chaque connexion : rien n'est perdu pendant une coupure.
      source.onmessage = ({ data }) => {
        setEnDirect(true);
        onChange(JSON.parse(data));
      };
      source.onerror = () => {
        setEnDirect(false);
        // Le navigateur se reconnecte seul après une coupure, mais abandonne sur une réponse d'erreur.
        if (source.readyState === EventSource.CLOSED) reprise = setTimeout(ouvrir, 3000);
      };
    };
    ouvrir();
    return () => {
      clearTimeout(reprise);
      source.close();
    };
  }, [id, termine, onChange]);

  return enDirect;
}
