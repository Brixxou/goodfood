import { setTimeout as attendre } from 'node:timers/promises';
import {
  BeforeApplicationShutdown,
  Inject,
  Injectable,
  Logger,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { type ChannelModel, type ConfirmChannel, type ConsumeMessage, connect } from 'amqplib';
import { isUUID } from 'class-validator';
import { Base } from './base.js';
import { Commandes, EvenementLivraison } from './commandes.service.js';
import { CONFIGURATION, Configuration } from './configuration.js';

const ECHANGE = 'goodfood';
const FILE_LIVRAISONS = 'order.livraisons';
/**
 * L'émetteur crée aussi la file de delivery : une commande payée avant le tout premier
 * démarrage de delivery l'attend dans RabbitMQ.
 */
const FILES = {
  [FILE_LIVRAISONS]: ['delivery.*'],
  'delivery.commandes': ['payment.succeeded', 'order.ready'],
};

interface LigneOutbox {
  id: string;
  type: string;
  data: object;
  occurred_at: Date;
}

/** Envoie les événements en attente dans la table outbox et reçoit ceux de delivery. */
@Injectable()
export class Evenements implements OnApplicationBootstrap, BeforeApplicationShutdown {
  private readonly journal = new Logger(Evenements.name);
  private readonly arret = new AbortController();
  private boucle?: Promise<void>;
  private connexion?: ChannelModel;
  private canal?: ConfirmChannel;

  constructor(
    private readonly base: Base,
    private readonly commandes: Commandes,
    @Inject(CONFIGURATION) private readonly configuration: Configuration,
  ) {}

  onApplicationBootstrap() {
    // Pas de await : sans RabbitMQ, les commandes sont prises quand même et les événements attendent en base.
    this.boucle = this.tourner();
  }

  async beforeApplicationShutdown() {
    this.arret.abort();
    await this.boucle;
    await this.fermer();
  }

  private async tourner() {
    const { signal } = this.arret;
    while (!signal.aborted) {
      let pause = 500;
      try {
        this.canal ??= await this.ouvrir();
        await this.envoyer(this.canal);
      } catch (erreur) {
        this.journal.warn(`événements en attente : ${(erreur as Error).message}`);
        await this.fermer();
        pause = 2000;
      }
      await attendre(pause, undefined, { signal }).catch(() => {});
    }
  }

  private async ouvrir(): Promise<ConfirmChannel> {
    const connexion = await connect(this.configuration.rabbitmqUrl, { timeout: 5000 });
    this.connexion = connexion;
    // Sans ces écouteurs, une coupure arrête tout le service.
    connexion.on('error', (erreur) => this.journal.warn(`RabbitMQ : ${erreur.message}`));
    const canal = await connexion.createConfirmChannel();
    canal.on('error', (erreur) => this.journal.warn(`RabbitMQ : ${erreur.message}`));
    canal.on('close', () => {
      if (this.canal === canal) this.canal = undefined;
    });
    await canal.assertExchange(ECHANGE, 'topic', { durable: true });
    for (const [file, cles] of Object.entries(FILES)) {
      await canal.assertQueue(file, { durable: true });
      for (const cle of cles) await canal.bindQueue(file, ECHANGE, cle);
    }
    await canal.prefetch(1);
    await canal.consume(FILE_LIVRAISONS, (message) => void this.recevoir(canal, message));
    this.journal.log('connecté à RabbitMQ');
    return canal;
  }

  private async fermer() {
    const connexion = this.connexion;
    this.connexion = undefined;
    this.canal = undefined;
    await connexion?.close().catch(() => {});
  }

  /** Un événement n'est marqué envoyé qu'une fois confirmé : il peut partir deux fois, jamais se perdre. */
  private async envoyer(canal: ConfirmChannel) {
    await this.base.transaction(async (requete) => {
      // SKIP LOCKED : deux pods n'envoient pas les mêmes lignes.
      const lignes = await requete<LigneOutbox>(
        `SELECT id, type, data, occurred_at FROM outbox WHERE sent_at IS NULL
         ORDER BY position LIMIT 50 FOR UPDATE SKIP LOCKED`,
      );
      if (lignes.length === 0) return;
      for (const { id, type, data, occurred_at } of lignes) {
        const evenement = { id, type, occurredAt: occurred_at.toISOString(), data };
        canal.publish(ECHANGE, type, Buffer.from(JSON.stringify(evenement)), {
          persistent: true,
          contentType: 'application/json',
          messageId: id,
        });
      }
      await canal.waitForConfirms();
      await requete('UPDATE outbox SET sent_at = now() WHERE id = ANY($1)', [lignes.map(({ id }) => id)]);
    });
  }

  private async recevoir(canal: ConfirmChannel, message: ConsumeMessage | null) {
    try {
      // null : la file a été supprimée. Fermer le canal la recrée au tour suivant.
      if (!message) return await canal.close();
      const evenement = lire(message);
      if (!evenement) {
        this.journal.error(`message illisible écarté : ${message.content.toString().slice(0, 200)}`);
        return canal.nack(message, false, false);
      }
      try {
        await this.commandes.suivreLivraison(evenement);
        canal.ack(message);
      } catch (erreur) {
        this.journal.error(`${evenement.type} à refaire : ${(erreur as Error).message}`);
        await attendre(1000);
        canal.nack(message);
      }
    } catch {
      // Canal fermé entre-temps : RabbitMQ redonnera le message à la reconnexion.
    }
  }
}

/** Rend null si le message ne suit pas contrats/evenements.yaml. */
function lire(message: ConsumeMessage): EvenementLivraison | null {
  try {
    const evenement = JSON.parse(message.content.toString()) as EvenementLivraison;
    const connu = evenement.type === 'delivery.picked_up' || evenement.type === 'delivery.completed';
    return connu && isUUID(evenement.id) && isUUID(evenement.data.orderId) ? evenement : null;
  } catch {
    return null;
  }
}
