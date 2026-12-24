import { Inject, Injectable, Logger, OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
import { runner } from 'node-pg-migrate';
import pg from 'pg';
import { CONFIGURATION, Configuration } from './configuration.js';
import { Erreur } from './erreurs.js';

export type Requete = <Ligne extends pg.QueryResultRow>(sql: string, valeurs?: unknown[]) => Promise<Ligne[]>;

/** Accès à PostgreSQL. Les valeurs passent toujours par les paramètres $1, $2, jamais dans le texte SQL. */
@Injectable()
export class Base implements OnModuleInit, OnApplicationShutdown {
  private readonly journal = new Logger(Base.name);
  private readonly pool: pg.Pool;

  constructor(@Inject(CONFIGURATION) private readonly configuration: Configuration) {
    this.pool = new pg.Pool({
      connectionString: configuration.databaseUrl,
      max: 10,
      connectionTimeoutMillis: 3000,
    });
    // Sans cet écouteur, une connexion coupée au repos arrête tout le service.
    this.pool.on('error', (erreur) => this.journal.error(`connexion perdue : ${erreur.message}`));
  }

  async onModuleInit() {
    await runner({
      databaseUrl: this.configuration.databaseUrl,
      dir: 'migrations',
      direction: 'up',
      schema: 'orders',
      migrationsTable: 'migrations',
      // Le verrou vaut pour toute la base : un autre pod ou un autre service migre peut-être déjà.
      advisoryLockMode: 'wait',
      log: () => {},
    });
  }

  async onApplicationShutdown() {
    await this.pool.end();
  }

  requete: Requete = async (sql, valeurs = []) => {
    try {
      return (await this.pool.query(sql, valeurs)).rows;
    } catch (erreur) {
      throw this.traduire(erreur);
    }
  };

  /** Tout est enregistré, ou rien : la moindre erreur annule l'ensemble. */
  async transaction<Resultat>(action: (requete: Requete) => Promise<Resultat>): Promise<Resultat> {
    const client = await this.pool.connect().catch((erreur) => {
      throw this.traduire(erreur);
    });
    const perdue = (erreur: Error) => this.journal.error(`connexion perdue : ${erreur.message}`);
    client.on('error', perdue);
    const executer: Requete = async (sql, valeurs = []) => {
      try {
        return (await client.query(sql, valeurs)).rows;
      } catch (erreur) {
        throw this.traduire(erreur);
      }
    };
    let casse = false;
    try {
      await executer('BEGIN');
      const resultat = await action(executer);
      await executer('COMMIT');
      return resultat;
    } catch (erreur) {
      await client.query('ROLLBACK').catch(() => {
        casse = true;
      });
      throw erreur;
    } finally {
      client.off('error', perdue);
      client.release(casse);
    }
  }

  private traduire(erreur: unknown): unknown {
    // DatabaseError : PostgreSQL a répondu, c'est la requête qui est refusée.
    // Les codes 57 sont ceux d'une base qui s'arrête.
    if (erreur instanceof pg.DatabaseError && !erreur.code?.startsWith('57')) return erreur;
    this.journal.error(`base injoignable : ${(erreur as Error).message}`);
    return Erreur.indisponible();
  }
}
