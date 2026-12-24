import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { lireRestaurant } from '../../../api/client';
import { CartePlat } from '../../../composants/carte-plat';
import { PanierLateral } from '../../../composants/panier';

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const trouve = await lireRestaurant((await params).id);
  return { title: trouve?.restaurant.name.replace('GoodFood ', '') ?? 'Restaurant introuvable' };
}

export default async function PageRestaurant({ params }: Props) {
  const trouve = await lireRestaurant((await params).id);
  if (!trouve) notFound();
  const { restaurant, dishes } = trouve;
  const { street, postalCode, city } = restaurant.address;
  const categories = [...Map.groupBy(dishes, (plat) => plat.category)];

  return (
    <>
      <section className="restaurant">
        <Link href={{ pathname: '/', query: { ville: city }, hash: 'restaurants' }}>
          Restaurants à {city}
        </Link>
        <h1>{restaurant.name.replace('GoodFood ', '')}</h1>
        <p>
          {street}, {postalCode} {city}
        </p>
        <span className={restaurant.open ? 'etat' : 'etat ferme'}>
          {restaurant.open ? 'Ouvert' : 'Fermé pour le moment'}
        </span>
      </section>

      <div className="menu">
        <nav aria-label="Catégories" className="categories">
          {categories.map(([categorie]) => (
            <a key={categorie} href={`#${encodeURIComponent(categorie)}`}>
              {categorie}
            </a>
          ))}
        </nav>
        <div>
          {categories.map(([categorie, plats]) => (
            <section key={categorie} id={categorie} className="categorie">
              <h2>{categorie}</h2>
              <ul className="plats">
                {plats.map((plat) => (
                  <CartePlat key={plat.id} plat={plat} restaurant={restaurant} />
                ))}
              </ul>
            </section>
          ))}
        </div>
        <PanierLateral />
      </div>
    </>
  );
}
