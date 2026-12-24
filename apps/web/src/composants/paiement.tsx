'use client';

import { type FormEvent, useState, useTransition } from 'react';
import { annuler, payer } from '../actions';
import { euros } from '../affichage';
import type { Commande } from '../api/client';

type Props = { commande: Commande; cleInitiale: string; onChange: (commande: Commande) => void };

export function Paiement({ commande: { id, totalCents }, cleInitiale, onChange }: Props) {
  const [cle, setCle] = useState(cleInitiale);
  const [erreur, setErreur] = useState('');
  const [enCours, demarrer] = useTransition();

  function envoyer(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault();
    const carte = new FormData(evenement.currentTarget).get('carte') as 'test-ok' | 'test-refusee';
    demarrer(async () => {
      setErreur('');
      const resultat = await payer(id, cle, carte);
      setCle(resultat.cle);
      if (resultat.commande) onChange(resultat.commande);
      else setErreur(resultat.erreur);
    });
  }

  function abandonner() {
    demarrer(async () => {
      const { commande, erreur } = await annuler(id);
      if (commande) onChange(commande);
      else setErreur(erreur);
    });
  }

  return (
    <form className="formulaire" onSubmit={envoyer}>
      <fieldset>
        <legend>Carte de test</legend>
        <label className="choix">
          <input type="radio" name="carte" value="test-ok" defaultChecked />
          <span>
            <strong>Carte acceptée</strong>
            Le paiement passe.
          </span>
        </label>
        <label className="choix">
          <input type="radio" name="carte" value="test-refusee" />
          <span>
            <strong>Carte refusée</strong>
            La banque refuse, pour voir ce qui se passe.
          </span>
        </label>
      </fieldset>
      <p className="note">Paiement simulé : aucune vraie carte n'est demandée.</p>
      {erreur && (
        <p className="erreur" role="alert">
          {erreur}
        </p>
      )}
      <div className="actions">
        <button type="submit" className="bouton" disabled={enCours}>
          Payer {euros(totalCents)}
        </button>
        <button type="button" className="lien" disabled={enCours} onClick={abandonner}>
          Annuler la commande
        </button>
      </div>
    </form>
  );
}
