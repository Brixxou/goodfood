import { Injectable, Logger } from '@nestjs/common';
import { Base, Requete } from './base.js';
import { Adresse, Catalogue, Restaurant } from './catalogue.js';
import { Erreur } from './erreurs.js';
import type { Utilisateur } from './jetons.js';

export const STATUTS = [
  'PENDING_PAYMENT',
  'PAID',
  'PREPARING',
  'READY',
  'DELIVERING',
  'DELIVERED',
  'PAYMENT_FAILED',
  'CANCELLED',
] as const;
export type Statut = (typeof STATUTS)[number];

const A_PAYER: Statut[] = ['PENDING_PAYMENT', 'PAYMENT_FAILED'];
/** Ce qu'un restaurant peut voir : les commandes payées. */
const PAYEES: Statut[] = ['PAID', 'PREPARING', 'READY', 'DELIVERING', 'DELIVERED'];

export interface Commande {
  id: string;
  restaurantId: string;
  restaurantName: string;
  status: Statut;
  items: { dishId: string; name: string; unitPriceCents: number; quantity: number }[];
  totalCents: number;
  deliveryAddress: Adresse;
  createdAt: string;
}

export interface Demande {
  restaurantId: string;
  items: { dishId: string; quantity: number }[];
  deliveryAddress: Adresse;
}

export interface EvenementLivraison {
  id: string;
  type: 'delivery.picked_up' | 'delivery.completed';
  data: { orderId: string };
}

interface Ligne {
  id: string;
  customer_name: string;
  restaurant_id: string;
  restaurant: Restaurant;
  status: Statut;
  items: Commande['items'];
  total_cents: number;
  delivery_address: Adresse;
  created_at: Date;
}

@Injectable()
export class Commandes {
  private readonly journal = new Logger(Commandes.name);

  constructor(
    private readonly base: Base,
    private readonly catalogue: Catalogue,
  ) {}

  async passer(client: Utilisateur, demande: Demande): Promise<Commande> {
    const carte = await this.catalogue.lireCarte(demande.restaurantId);
    if (!carte?.restaurant.open) {
      throw new Erreur(409, 'RESTAURANT_FERME', 'Ce restaurant ne prend pas de commande pour le moment.');
    }
    // Les prix viennent de catalog, jamais de l'application.
    const items = demande.items.map(({ dishId, quantity }) => {
      const plat = carte.dishes.find((p) => p.id === dishId);
      if (!plat) {
        throw new Erreur(409, 'PLAT_INCONNU', "Un des plats n'est pas à la carte de ce restaurant.");
      }
      if (!plat.available) {
        throw new Erreur(409, 'PLAT_INDISPONIBLE', `« ${plat.name} » n'est plus disponible.`);
      }
      return { dishId, name: plat.name, unitPriceCents: plat.priceCents, quantity };
    });
    const total = items.reduce((somme, { unitPriceCents, quantity }) => somme + unitPriceCents * quantity, 0);
    const { id, name, address, position } = carte.restaurant;

    const [ligne] = await this.base.requete<Ligne>(
      `INSERT INTO orders (customer_id, customer_name, restaurant_id, restaurant, items, total_cents, delivery_address)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [
        client.id,
        client.name,
        id,
        { id, name, address, position },
        JSON.stringify(items),
        total,
        demande.deliveryAddress,
      ],
    );
    return versCommande(ligne as Ligne);
  }

  async lister(utilisateur: Utilisateur, statut?: Statut): Promise<Commande[]> {
    const lignes = await this.base.requete<Ligne>(
      `SELECT * FROM orders
       WHERE ${VISIBLE} AND ($4::text IS NULL OR status = $4)
       ORDER BY created_at DESC LIMIT 50`,
      [...visiblePour(utilisateur), statut],
    );
    return lignes.map(versCommande);
  }

  async lire(utilisateur: Utilisateur, id: string): Promise<Commande> {
    const [ligne] = await this.base.requete<Ligne>(`SELECT * FROM orders WHERE ${VISIBLE} AND id = $4`, [
      ...visiblePour(utilisateur),
      id,
    ]);
    if (!ligne) throw Erreur.introuvable();
    return versCommande(ligne);
  }

  /** Pour le suivi en direct, une fois l'accès vérifié. */
  async relire(ids: string[]): Promise<Commande[]> {
    return (await this.base.requete<Ligne>('SELECT * FROM orders WHERE id = ANY($1)', [ids])).map(
      versCommande,
    );
  }

  /** Paiement simulé. La clé identifie un essai : la rejouer rend la même réponse, sans nouveau débit. */
  async payer(client: Utilisateur, id: string, cle: string, accepte: boolean): Promise<Commande> {
    const commande = await this.base.transaction(async (requete) => {
      const ligne = await verrouiller(requete, 'customer_id = $2', [id, client.id]);
      const [dejaFait] = await requete<{ accepted: boolean }>(
        'SELECT accepted FROM payments WHERE order_id = $1 AND idempotency_key = $2',
        [id, cle],
      );
      if (dejaFait) return dejaFait.accepted ? versCommande(ligne) : null;

      exiger(A_PAYER.includes(ligne.status), 'Cette commande ne peut plus être payée.');
      await requete('INSERT INTO payments (order_id, idempotency_key, accepted) VALUES ($1, $2, $3)', [
        id,
        cle,
        accepte,
      ]);
      const payee = await changer(requete, id, accepte ? 'PAID' : 'PAYMENT_FAILED');
      if (!accepte) return null;
      await publier(requete, 'payment.succeeded', {
        orderId: id,
        customerName: ligne.customer_name,
        restaurant: ligne.restaurant,
        deliveryAddress: ligne.delivery_address,
      });
      return payee;
    });
    // Après la transaction : une erreur levée dedans annulerait l'enregistrement du refus.
    if (!commande) {
      throw new Erreur(402, 'PAIEMENT_REFUSE', "Le paiement a été refusé. Vous n'avez pas été débité.");
    }
    return commande;
  }

  async annuler(client: Utilisateur, id: string): Promise<Commande> {
    return this.base.transaction(async (requete) => {
      const ligne = await verrouiller(requete, 'customer_id = $2', [id, client.id]);
      exiger(A_PAYER.includes(ligne.status), 'Une commande payée ne peut plus être annulée.');
      return changer(requete, id, 'CANCELLED');
    });
  }

  async preparer(cuisine: Utilisateur, id: string, statut: 'PREPARING' | 'READY'): Promise<Commande> {
    return this.base.transaction(async (requete) => {
      const ligne = await verrouiller(requete, 'restaurant_id = $2 AND status = ANY($3)', [
        id,
        cuisine.restaurantId,
        PAYEES,
      ]);
      const attendu: Statut = statut === 'PREPARING' ? 'PAID' : 'PREPARING';
      exiger(ligne.status === attendu, "Cette commande n'est pas à cette étape.");
      if (statut === 'READY') await publier(requete, 'order.ready', { orderId: id });
      return changer(requete, id, statut);
    });
  }

  /** Applique un événement de delivery. Le recevoir deux fois ne change rien. */
  async suivreLivraison({ id, type, data: { orderId } }: EvenementLivraison): Promise<void> {
    await this.base.transaction(async (requete) => {
      const nouveau = await requete(
        'INSERT INTO received_events (id) VALUES ($1) ON CONFLICT DO NOTHING RETURNING id',
        [id],
      );
      if (nouveau.length === 0) return;
      // Le dépôt peut arriver avant la prise en charge : la livraison terminée l'emporte.
      const [statut, depuis]: [Statut, Statut[]] =
        type === 'delivery.completed' ? ['DELIVERED', ['READY', 'DELIVERING']] : ['DELIVERING', ['READY']];
      const change = await requete(
        'UPDATE orders SET status = $2 WHERE id = $1 AND status = ANY($3) RETURNING id',
        [orderId, statut, depuis],
      );
      if (change.length === 0) this.journal.warn(`${type} ignoré pour la commande ${orderId}`);
    });
  }
}

/** Un client voit ses commandes. Un restaurant voit les siennes une fois payées. */
const VISIBLE = '(customer_id = $1 OR (restaurant_id = $2 AND status = ANY($3)))';

function visiblePour({ id, role, restaurantId }: Utilisateur) {
  return [id, role === 'restaurant' ? restaurantId : null, PAYEES];
}

/** Bloque la ligne jusqu'à la fin de la transaction : deux clics simultanés passent l'un après l'autre. */
async function verrouiller(requete: Requete, condition: string, valeurs: unknown[]): Promise<Ligne> {
  const [ligne] = await requete<Ligne>(
    `SELECT * FROM orders WHERE id = $1 AND ${condition} FOR UPDATE`,
    valeurs,
  );
  if (!ligne) throw Erreur.introuvable();
  return ligne;
}

function exiger(condition: boolean, message: string) {
  if (!condition) throw new Erreur(409, 'ETAPE_IMPOSSIBLE', message);
}

async function changer(requete: Requete, id: string, statut: Statut): Promise<Commande> {
  const [ligne] = await requete<Ligne>('UPDATE orders SET status = $2 WHERE id = $1 RETURNING *', [
    id,
    statut,
  ]);
  return versCommande(ligne as Ligne);
}

async function publier(requete: Requete, type: string, data: object) {
  await requete('INSERT INTO outbox (type, data) VALUES ($1, $2)', [type, data]);
}

function versCommande(ligne: Ligne): Commande {
  return {
    id: ligne.id,
    restaurantId: ligne.restaurant_id,
    restaurantName: ligne.restaurant.name,
    status: ligne.status,
    items: ligne.items,
    totalCents: ligne.total_cents,
    deliveryAddress: ligne.delivery_address,
    createdAt: ligne.created_at.toISOString(),
  };
}
