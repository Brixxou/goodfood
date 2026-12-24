import type { Metadata } from 'next';
import Link from 'next/link';
import { date, euros, LIBELLES, sansMarque } from '../../affichage';
import { listerCommandes } from '../../api/client';
import { exigerRole } from '../../session';

export const metadata: Metadata = { title: 'Vos commandes' };

export default async function PageCommandes() {
  await exigerRole('client', '/commandes');
  const commandes = await listerCommandes();
  return (
    <section className="page">
      <h1>Vos commandes</h1>
      {commandes.length === 0 ? (
        <>
          <p>Vous n'avez pas encore commandé.</p>
          <Link className="bouton" href="/#restaurants">
            Choisir un restaurant
          </Link>
        </>
      ) : (
        <ul className="historique">
          {commandes.map(({ id, restaurantName, createdAt, status, totalCents }) => (
            <li key={id}>
              <Link href={`/commandes/${id}`}>
                <strong>{sansMarque(restaurantName)}</strong>
                <span>{date(createdAt)}</span>
                <span>{LIBELLES[status]}</span>
                <span className="prix">{euros(totalCents)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
