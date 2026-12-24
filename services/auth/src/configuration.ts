export const CONFIGURATION = Symbol('configuration');

export interface Configuration {
  port: number;
  databaseUrl: string;
  /** Clé privée ES256 au format PKCS8, en base64. */
  clePrivee: string;
  /** Sans lui, les comptes de démonstration ne sont pas créés. */
  motDePasseDemo?: string;
}

export function lireConfiguration(): Configuration {
  return {
    port: Number(process.env.PORT ?? 3000),
    databaseUrl: obligatoire('DATABASE_URL'),
    clePrivee: obligatoire('AUTH_PRIVATE_KEY'),
    motDePasseDemo: process.env.DEMO_PASSWORD || undefined,
  };
}

function obligatoire(nom: string): string {
  const valeur = process.env[nom];
  if (!valeur) throw new Error(`La variable ${nom} est obligatoire.`);
  return valeur;
}
