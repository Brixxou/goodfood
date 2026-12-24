import Form from 'next/form';
import Image from 'next/image';
import Link from 'next/link';
import { Suspense } from 'react';
import { listerRestaurants, type Restaurant } from '../api/client';
import { ChargementLien } from '../composants/chargement-lien';

const RACCOURCIS = ['Paris', 'Lyon', 'Marseille', 'Lille', 'Nantes', 'Bordeaux'];
// Chaque ville a 5 restaurants : une page montre donc 4 villes entières.
const PAR_PAGE = 20;

type Recherche = { ville?: string | string[]; page?: string | string[] };

export default async function Accueil({ searchParams }: { searchParams: Promise<Recherche> }) {
  const recherche = await searchParams;
  const ville = premier(recherche.ville)?.trim().slice(0, 100) || undefined;
  const page = Math.min(Math.max(Math.trunc(Number(premier(recherche.page))) || 1, 1), 1000);

  return (
    <>
      <section className="accroche">
        <Image className="accroche-photo" src="/accueil.webp" alt="" fill preload sizes="100vw" />
        <div className="accroche-texte">
          <h1>Bien manger, sans bouger de chez vous.</h1>
          <p>Choisissez un restaurant, on prépare, on livre.</p>
          <Form action="/" className="recherche" scroll={false}>
            <label htmlFor="ville">Votre ville</label>
            <div>
              <input
                id="ville"
                name="ville"
                defaultValue={ville}
                key={ville}
                placeholder="Lyon"
                maxLength={100}
                autoComplete="address-level2"
              />
              <button type="submit" className="bouton clair">
                Voir les restaurants
              </button>
            </div>
          </Form>
        </div>
      </section>

      <section id="restaurants" className="restaurants">
        <Suspense
          key={`${ville} ${page}`}
          fallback={
            <p className="attente" role="status">
              Chargement des restaurants…
            </p>
          }
        >
          <Restaurants ville={ville} page={page} />
        </Suspense>
      </section>
    </>
  );
}

async function Restaurants({ ville, page }: { ville?: string; page: number }) {
  const { items, total } = await listerRestaurants({ city: ville, page, pageSize: PAR_PAGE });
  const dernierePage = Math.max(Math.ceil(total / PAR_PAGE), 1);

  return (
    <>
      <div className="restaurants-titre">
        <h2>
          {ville && total > 0
            ? `${total} restaurants à ${items[0]?.address.city ?? ville}`
            : 'Nos restaurants'}
        </h2>
        <nav aria-label="Villes" className="villes">
          <Link href="/" scroll={false} aria-current={ville ? undefined : 'true'}>
            Toutes
          </Link>
          {RACCOURCIS.map((nom) => (
            <Link
              key={nom}
              href={{ query: { ville: nom } }}
              scroll={false}
              aria-current={nom.toLowerCase() === ville?.toLowerCase() ? 'true' : undefined}
            >
              {nom}
            </Link>
          ))}
        </nav>
      </div>

      {items.length === 0 && (
        <div className="message">
          <h3>Pas encore de restaurant ici</h3>
          <p>Vérifiez l'orthographe de la ville, accents compris, ou parcourez toutes nos adresses.</p>
          <Link className="bouton" href="/" scroll={false}>
            Voir toutes les villes
          </Link>
        </div>
      )}

      {parVille(items).map(([nom, adresses]) => (
        <div className="ville" key={nom}>
          <h3>{nom}</h3>
          <ul>
            {adresses.map((restaurant) => (
              <li key={restaurant.id}>
                <Adresse restaurant={restaurant} />
              </li>
            ))}
          </ul>
        </div>
      ))}

      {dernierePage > 1 && (
        <nav aria-label="Pages" className="pages">
          {page > 1 && (
            <Link href={{ query: { ...(ville && { ville }), page: page - 1 }, hash: 'restaurants' }}>
              Précédent
            </Link>
          )}
          <span>
            Page {page} sur {dernierePage}
          </span>
          {page < dernierePage && (
            <Link href={{ query: { ...(ville && { ville }), page: page + 1 }, hash: 'restaurants' }}>
              Suivant
            </Link>
          )}
        </nav>
      )}
    </>
  );
}

function Adresse({ restaurant: { id, name, address, open } }: { restaurant: Restaurant }) {
  return (
    <Link href={`/restaurants/${id}`} className="adresse">
      <strong>
        {name.replace(`GoodFood ${address.city} `, '')} <ChargementLien />
      </strong>
      <span>{address.street}</span>
      <span className={open ? 'etat' : 'etat ferme'}>{open ? 'Ouvert' : 'Fermé'}</span>
    </Link>
  );
}

function premier(valeur?: string | string[]) {
  return Array.isArray(valeur) ? valeur[0] : valeur;
}

function parVille(restaurants: Restaurant[]) {
  return [...Map.groupBy(restaurants, (restaurant) => restaurant.address.city)];
}
