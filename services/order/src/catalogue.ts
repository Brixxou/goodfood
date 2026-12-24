import { Inject, Injectable, Logger } from '@nestjs/common';
import { CONFIGURATION, Configuration } from './configuration.js';
import { Erreur } from './erreurs.js';

export interface Adresse {
  street: string;
  postalCode: string;
  city: string;
  instructions?: string;
}

export interface Restaurant {
  id: string;
  name: string;
  address: Adresse;
  position: { lat: number; lng: number };
}

export interface Carte {
  restaurant: Restaurant & { open: boolean };
  dishes: { id: string; name: string; priceCents: number; available: boolean }[];
}

/** Lit les restaurants et les prix dans catalog. */
@Injectable()
export class Catalogue {
  private readonly journal = new Logger(Catalogue.name);

  constructor(@Inject(CONFIGURATION) private readonly configuration: Configuration) {}

  /** Rend null si le restaurant n'existe pas. */
  async lireCarte(restaurantId: string): Promise<Carte | null> {
    const adresse = `${this.configuration.catalogUrl}/catalog/restaurants/${restaurantId}`;
    // Un second essai suffit quand un pod de catalog vient d'être remplacé.
    for (const dernier of [false, true]) {
      try {
        const reponse = await fetch(adresse, { signal: AbortSignal.timeout(2000) });
        if (reponse.status === 404) return null;
        if (reponse.ok) return (await reponse.json()) as Carte;
        throw new Error(`statut ${reponse.status}`);
      } catch (erreur) {
        this.journal.warn(`catalog ne répond pas : ${(erreur as Error).message}`);
        if (dernier) break;
      }
    }
    throw Erreur.indisponible();
  }
}
