import { Inject, Injectable, Logger, OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
import { runner } from 'node-pg-migrate';
import pg from 'pg';
import { CONFIGURATION, Configuration } from './configuration.js';
import { Erreur } from './erreurs.js';

/** Accès à PostgreSQL. Les valeurs passent toujours par les paramètres $1, $2, jamais dans le texte SQL. */
@Injectable()
export class Base implements OnModuleInit, OnApplicationShutdown {
  private readonly journal = new Logger(Base.name);
  private readonly pool: pg.Pool;

  constructor(@Inject(CONFIGURATION) private readonly configuration: Configuration) {
    this.pool = new pg.Pool({
      connectionString: configuration.databaseUrl,
      max: 5,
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
      schema: 'auth',
      migrationsTable: 'migrations',
      // Le verrou vaut pour toute la base : un autre pod ou un autre service migre peut-être déjà.
      advisoryLockMode: 'wait',
      log: () => {},
    });
  }

  async onApplicationShutdown() {
    await this.pool.end();
  }

  async requete<Ligne extends pg.QueryResultRow>(sql: string, valeurs: unknown[] = []): Promise<Ligne[]> {
    try {
      return (await this.pool.query<Ligne>(sql, valeurs)).rows;
    } catch (erreur) {
      // DatabaseError : PostgreSQL a répondu, c'est la requête qui est refusée.
      // Les codes 57 sont ceux d'une base qui s'arrête.
      if (erreur instanceof pg.DatabaseError && !erreur.code?.startsWith('57')) throw erreur;
      this.journal.error(`base injoignable : ${(erreur as Error).message}`);
      throw Erreur.indisponible();
    }
  }
}
