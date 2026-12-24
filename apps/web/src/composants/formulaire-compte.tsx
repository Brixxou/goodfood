'use client';

import Link from 'next/link';
import { type FormEvent, useState, useTransition } from 'react';
import { ouvrirSession } from '../actions';

/** Connexion, ou inscription si `inscription` est vrai. */
export function FormulaireCompte({ inscription, suite }: { inscription?: boolean; suite?: string }) {
  const [erreur, setErreur] = useState('');
  const [enCours, demarrer] = useTransition();

  function envoyer(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault();
    const champs = Object.fromEntries(new FormData(evenement.currentTarget));
    demarrer(async () => {
      setErreur('');
      // Appel direct depuis le navigateur : auth limite les essais par adresse IP,
      // et en passant par le serveur du site tout le monde partagerait la même.
      const reponse = await fetch(`/api/auth/${inscription ? 'register' : 'login'}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(champs),
      }).catch(() => null);
      const corps = await reponse?.json().catch(() => null);
      if (reponse?.ok) await ouvrirSession(corps.accessToken, suite);
      else setErreur(corps?.message ?? 'Le service ne répond pas. Réessayez dans un instant.');
    });
  }

  const autre = inscription ? '/connexion' : '/inscription';
  return (
    <form className="formulaire etroit" onSubmit={envoyer}>
      <h1>{inscription ? 'Créer un compte' : 'Se connecter'}</h1>
      {inscription && (
        <label>
          Nom
          <input name="name" required maxLength={100} autoComplete="name" />
        </label>
      )}
      <label>
        Adresse e-mail
        <input name="email" type="email" required maxLength={254} autoComplete="email" />
      </label>
      <label>
        Mot de passe
        <input
          name="password"
          type="password"
          required
          minLength={inscription ? 12 : undefined}
          maxLength={128}
          autoComplete={inscription ? 'new-password' : 'current-password'}
          aria-describedby={inscription ? 'aide-mot-de-passe' : undefined}
        />
        {inscription && <small id="aide-mot-de-passe">12 caractères au minimum.</small>}
      </label>
      {erreur && (
        <p className="erreur" role="alert">
          {erreur}
        </p>
      )}
      <button type="submit" className="bouton" disabled={enCours}>
        {inscription ? 'Créer mon compte' : 'Se connecter'}
      </button>
      <p>
        {inscription ? 'Déjà un compte ? ' : 'Pas encore de compte ? '}
        <Link href={suite ? `${autre}?suite=${encodeURIComponent(suite)}` : autre}>
          {inscription ? 'Se connecter' : 'Créer un compte'}
        </Link>
      </p>
    </form>
  );
}
