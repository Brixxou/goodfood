export const CONFIGURATION = Symbol('configuration');

export interface Configuration {
  port: number;
  databaseUrl: string;
  rabbitmqUrl: string;
  /** Adresse interne de catalog, sans la passerelle. */
  catalogUrl: string;
  /** Adresse des clés publiques de auth. */
  clesUrl: string;
}

export function lireConfiguration(): Configuration {
  return {
    port: Number(process.env.PORT ?? 3000),
    databaseUrl: obligatoire('DATABASE_URL'),
    rabbitmqUrl: obligatoire('RABBITMQ_URL'),
    catalogUrl: obligatoire('CATALOG_URL'),
    clesUrl: obligatoire('AUTH_JWKS_URL'),
  };
}

function obligatoire(nom: string): string {
  const valeur = process.env[nom];
  if (!valeur) throw new Error(`La variable ${nom} est obligatoire.`);
  return valeur;
}
