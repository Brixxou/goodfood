import { useMemo } from 'react';
import type { Itineraire } from '../api/client';
import { pageCarte } from './page';

/** Version navigateur, pour les tests : la même page, dans un cadre. */
export function Carte({ itineraire }: { itineraire: Itineraire }) {
  const page = useMemo(() => pageCarte(itineraire), [itineraire]);
  return <iframe title="Carte du trajet" srcDoc={page} style={{ flex: 1, border: 0 }} />;
}
