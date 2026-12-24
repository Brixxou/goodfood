import Image from 'next/image';
import type { Plat } from '../api/client';

const euros = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });

export function CartePlat({ plat }: { plat: Plat }) {
  return (
    <li className={plat.available ? 'plat' : 'plat epuise'}>
      <div className="plat-photo">
        {plat.imageUrl && <Image src={plat.imageUrl} alt="" fill sizes="(max-width: 700px) 110px, 380px" />}
      </div>
      <div className="plat-texte">
        <h3>{plat.name}</h3>
        <p>{plat.description}</p>
        <p className="prix">{plat.available ? euros.format(plat.priceCents / 100) : 'Épuisé'}</p>
      </div>
    </li>
  );
}
