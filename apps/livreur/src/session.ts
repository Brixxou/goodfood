import { useCallback, useEffect, useState } from 'react';
import { connecter, type Session } from './api/client';
import { coffre } from './coffre';

/** `undefined` pendant la lecture du trousseau, `null` si personne n'est connecté. */
export function useSession() {
  const [session, setSession] = useState<Session | null>();
  const [avis, setAvis] = useState('');

  useEffect(() => {
    coffre
      .lire()
      .then((texte) => setSession(texte ? JSON.parse(texte) : null))
      // Trousseau illisible, après un changement de téléphone par exemple : il suffit de se reconnecter.
      .catch(() => setSession(null));
  }, []);

  const ouvrir = useCallback(async (email: string, motDePasse: string) => {
    const nouvelle = await connecter(email, motDePasse);
    await coffre.ecrire(JSON.stringify(nouvelle));
    setAvis('');
    setSession(nouvelle);
  }, []);

  const fermer = useCallback(async (raison = '') => {
    // Coffre du téléphone en panne : on sort quand même, le jeton expire de lui-même.
    await coffre.vider().catch(() => undefined);
    setAvis(raison);
    setSession(null);
  }, []);

  return { session, avis, ouvrir, fermer };
}
