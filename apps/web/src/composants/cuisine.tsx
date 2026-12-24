'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, useTransition } from 'react';
import { avancer } from '../actions';

/** Relit les commandes toutes les 4 secondes, sauf si l'onglet est caché. */
export function Actualiser() {
  const router = useRouter();
  useEffect(() => {
    const minuteur = setInterval(() => document.hidden || router.refresh(), 4000);
    return () => clearInterval(minuteur);
  }, [router]);
  return null;
}

export function BoutonEtape(props: { id: string; suivant: 'PREPARING' | 'READY'; texte: string }) {
  const [erreur, setErreur] = useState<string>();
  const [enCours, demarrer] = useTransition();
  return (
    <>
      <button
        type="button"
        className="bouton"
        disabled={enCours}
        onClick={() => demarrer(async () => setErreur(await avancer(props.id, props.suivant)))}
      >
        {props.texte}
      </button>
      {erreur && (
        <p className="erreur" role="alert">
          {erreur}
        </p>
      )}
    </>
  );
}
