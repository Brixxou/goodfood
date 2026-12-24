import Image from 'next/image';
import { euros } from '../affichage';
import type { Plat, Restaurant } from '../api/client';
import { BoutonAjouter } from './bouton-ajouter';

export function CartePlat({ plat, restaurant }: { plat: Plat; restaurant: Restaurant }) {
  return (
    <li className={plat.available ? 'plat' : 'plat epuise'}>
      <div className="plat-photo">
        {plat.imageUrl && <Image src={plat.imageUrl} alt="" fill sizes="(max-width: 700px) 110px, 300px" />}
      </div>
      <div className="plat-texte">
        <h3>{plat.name}</h3>
        <p>{plat.description}</p>
        <div className="plat-bas">
          <p className="prix">{plat.available ? euros(plat.priceCents) : 'Épuisé'}</p>
          {plat.available && restaurant.open && (
            <BoutonAjouter plat={plat} restaurant={{ id: restaurant.id, name: restaurant.name }} />
          )}
        </div>
      </div>
    </li>
  );
}
