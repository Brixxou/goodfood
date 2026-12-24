import type { Metadata } from 'next';
import { date, sansMarque } from '../../affichage';
import { type Commande, listerCommandes } from '../../api/client';
import { Actualiser, BoutonEtape } from '../../composants/cuisine';
import { exigerRole } from '../../session';

export const metadata: Metadata = { title: 'Cuisine' };

const COLONNES = [
  { statut: 'PAID', titre: 'À préparer', suivant: 'PREPARING', action: 'Commencer' },
  { statut: 'PREPARING', titre: 'En préparation', suivant: 'READY', action: 'C’est prêt' },
  { statut: 'READY', titre: 'Prêtes' },
] as const;

export default async function PageCuisine() {
  const { name } = await exigerRole('restaurant', '/cuisine');
  const listes = await Promise.all(COLONNES.map(({ statut }) => listerCommandes(statut)));
  return (
    <section className="page">
      <h1>{sansMarque(name)}</h1>
      <div className="colonnes">
        {COLONNES.map((colonne, i) => (
          <section key={colonne.statut} aria-label={colonne.titre}>
            <h2>
              {colonne.titre} <span>{listes[i]?.length}</span>
            </h2>
            <ul>
              {/* La plus ancienne d'abord : c'est la prochaine à servir. */}
              {listes[i]?.toReversed().map((commande) => (
                <Ticket key={commande.id} commande={commande}>
                  {'suivant' in colonne && (
                    <BoutonEtape id={commande.id} suivant={colonne.suivant} texte={colonne.action} />
                  )}
                </Ticket>
              ))}
            </ul>
            {listes[i]?.length === 0 && <p className="note">Rien pour l'instant.</p>}
          </section>
        ))}
      </div>
      <Actualiser />
    </section>
  );
}

function Ticket({ commande, children }: { commande: Commande; children: React.ReactNode }) {
  return (
    <li className="ticket">
      <p>
        <strong>N° {commande.id.slice(0, 4).toUpperCase()}</strong> <span>{date(commande.createdAt)}</span>
      </p>
      <ul>
        {commande.items.map(({ dishId, name, quantity }) => (
          <li key={dishId}>
            <strong>{quantity} ×</strong> {name}
          </li>
        ))}
      </ul>
      {children}
    </li>
  );
}
