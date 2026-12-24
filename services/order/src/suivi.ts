import { BeforeApplicationShutdown, Injectable } from '@nestjs/common';
import type { Response } from 'express';
import { Commande, Commandes, Statut } from './commandes.service.js';

const INTERVALLE = 1000;
const FINIS: Statut[] = ['DELIVERED', 'CANCELLED'];

interface Abonne {
  id: string;
  statut: Statut;
  expiration: number;
}

/**
 * Envoie les changements de statut aux clients connectés, en Server-Sent Events.
 * Une seule requête SQL par seconde et par pod, quel que soit le nombre de clients : pas besoin
 * de prévenir les autres pods, et le suivi repart seul après une coupure de la base.
 */
@Injectable()
export class Suivi implements BeforeApplicationShutdown {
  private readonly abonnes = new Map<Response, Abonne>();
  private minuteur?: NodeJS.Timeout;

  constructor(private readonly commandes: Commandes) {}

  suivre(commande: Commande, expiration: number, reponse: Response) {
    reponse.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' });
    reponse.on('close', () => this.abonnes.delete(reponse));
    this.abonnes.set(reponse, { id: commande.id, statut: commande.status, expiration });
    this.envoyer(reponse, commande);
    this.minuteur ??= setTimeout(() => this.verifier(), INTERVALLE);
  }

  /** Ferme les flux, sinon ils retiendraient l'arrêt du pod. */
  beforeApplicationShutdown() {
    clearTimeout(this.minuteur);
    for (const reponse of this.abonnes.keys()) reponse.end();
  }

  private async verifier() {
    const ids = [...new Set([...this.abonnes.values()].map(({ id }) => id))];
    const commandes = await this.commandes.relire(ids).catch(() => []);
    const parId = new Map(commandes.map((commande) => [commande.id, commande]));

    for (const [reponse, abonne] of this.abonnes) {
      const commande = parId.get(abonne.id);
      if (Date.now() > abonne.expiration) reponse.end();
      else if (commande && commande.status !== abonne.statut) {
        abonne.statut = commande.status;
        this.envoyer(reponse, commande);
      }
      // Une ligne de commentaire garde la connexion ouverte à travers les proxys.
      else reponse.write(':\n\n');
    }
    this.minuteur = this.abonnes.size > 0 ? setTimeout(() => this.verifier(), INTERVALLE) : undefined;
  }

  private envoyer(reponse: Response, commande: Commande) {
    reponse.write(`data: ${JSON.stringify(commande)}\n\n`);
    if (FINIS.includes(commande.status)) reponse.end();
  }
}
