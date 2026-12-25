import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { api, type Course, type Itineraire, Refus } from './api/client';

const CLE = 'course';
const PERIODE = 5_000;
const NOUVEL_ESSAI_TRAJET = 30_000;

export type Trajet = { itineraire: Itineraire } | { probleme: string };
type Enregistre = { course: Course; trajet?: Trajet };

export const oublierCourse = () => AsyncStorage.removeItem(CLE);

/**
 * L'état de la livraison. Le serveur décide de tout : l'application relit ses courses toutes les 5 secondes.
 * La course en cours et son trajet restent sur le téléphone, pour s'afficher sans réseau, même après un redémarrage.
 */
export function useLivraison(jeton: string, sessionExpiree: () => void) {
  const serveur = useMemo(() => api(jeton), [jeton]);
  const [pret, setPret] = useState(false);
  const [disponibles, setDisponibles] = useState<Course[]>();
  const [enCours, setEnCours] = useState<Enregistre>();
  const [coupure, setCoupure] = useState(false);
  const [avis, setAvis] = useState<{ texte: string; erreur: boolean }>();
  const [occupe, setOccupe] = useState(false);
  // Une lecture partie avant une action rendrait un état dépassé : on ignore sa réponse.
  const actions = useRef(0);
  const dernierTrajet = useRef({ course: '', quand: 0 });

  useEffect(() => {
    AsyncStorage.getItem(CLE)
      .then((texte) => texte && setEnCours(JSON.parse(texte)))
      .catch(() => {})
      .finally(() => setPret(true));
  }, []);

  useEffect(() => {
    if (!pret) return;
    if (enCours) AsyncStorage.setItem(CLE, JSON.stringify(enCours)).catch(() => {});
    else oublierCourse().catch(() => {});
  }, [pret, enCours]);

  const placer = useCallback((course?: Course) => {
    setEnCours(
      (avant) => course && { course, trajet: avant?.course.id === course.id ? avant.trajet : undefined },
    );
  }, []);

  const echec = useCallback(
    (erreur: unknown) => {
      if (!(erreur instanceof Refus)) setCoupure(true);
      else if (erreur.statut === 401) sessionExpiree();
      else setAvis({ texte: erreur.message, erreur: true });
    },
    [sessionExpiree],
  );

  const actualiser = useCallback(async () => {
    const debut = actions.current;
    try {
      // Une seule course à la fois : la plus ancienne d'abord.
      const [mienne] = await serveur.enCours();
      const autres = mienne ? undefined : await serveur.disponibles();
      if (debut !== actions.current) return;
      placer(mienne);
      setDisponibles(autres);
      setCoupure(false);
    } catch (erreur) {
      if (debut === actions.current) echec(erreur);
    }
  }, [serveur, placer, echec]);

  useEffect(() => {
    if (!pret) return;
    void actualiser();
    const minuterie = setInterval(() => AppState.currentState === 'active' && actualiser(), PERIODE);
    const retour = AppState.addEventListener('change', (etat) => etat === 'active' && actualiser());
    return () => {
      clearInterval(minuterie);
      retour.remove();
    };
  }, [pret, actualiser]);

  // Le trajet est demandé une fois, puis redemandé de temps en temps tant que ce n'est pas le vrai.
  const id = enCours?.course.id;
  const trajet = enCours?.trajet;
  const definitif = trajet && 'itineraire' in trajet && trajet.itineraire.source === 'fournisseur';
  useEffect(() => {
    if (!id || definitif) return;
    const demander = async () => {
      const { course, quand } = dernierTrajet.current;
      if (course === id && Date.now() - quand < NOUVEL_ESSAI_TRAJET) return;
      dernierTrajet.current = { course: id, quand: Date.now() };
      let recu: Trajet;
      try {
        recu = { itineraire: await serveur.itineraire(id) };
      } catch (erreur) {
        const probleme =
          erreur instanceof Refus
            ? erreur.message
            : "Le trajet n'a pas pu être calculé. Nouvel essai en cours.";
        recu = { probleme };
      }
      setEnCours((avant) => {
        if (avant?.course.id !== id) return avant;
        // Une ligne droite vaut mieux que rien.
        const garder = 'probleme' in recu && avant.trajet && 'itineraire' in avant.trajet;
        return garder ? avant : { ...avant, trajet: recu };
      });
    };
    void demander();
    const minuterie = setInterval(demander, PERIODE);
    return () => clearInterval(minuterie);
  }, [id, definitif, serveur]);

  const agir = useCallback(
    async (action: (id: string) => Promise<Course>, course: Course) => {
      actions.current++;
      setOccupe(true);
      setAvis(undefined);
      try {
        const suite = await action(course.id);
        setCoupure(false);
        if (suite.status === 'DELIVERED') {
          placer(undefined);
          setAvis({ texte: `Commande remise à ${suite.customerName}. Bravo !`, erreur: false });
        } else placer(suite);
      } catch (erreur) {
        echec(erreur);
      } finally {
        actions.current++;
        setOccupe(false);
      }
      await actualiser();
    },
    [placer, echec, actualiser],
  );

  return {
    pret,
    disponibles,
    enCours,
    coupure,
    avis,
    occupe,
    accepter: (course: Course) => agir(serveur.accepter, course),
    recuperer: (course: Course) => agir(serveur.recuperer, course),
    deposer: (course: Course) => agir(serveur.deposer, course),
  };
}
