import { Inject, Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import argon2 from 'argon2';
import { Base } from './base.js';
import { CONFIGURATION, Configuration } from './configuration.js';
import { Erreur } from './erreurs.js';

export type Role = 'client' | 'restaurant' | 'livreur' | 'admin';

export interface Utilisateur {
  id: string;
  email: string;
  name: string;
  role: Role;
  restaurantId?: string;
}

interface Ligne {
  id: string;
  email: string;
  name: string;
  role: Role;
  restaurant_id: string | null;
  password_hash: string;
}

// Argon2id, avec le réglage minimal conseillé par l'OWASP : 19 Mo par calcul, ce qui tient dans un petit pod.
const ARGON = { memoryCost: 19456, timeCost: 2, parallelism: 1 };

// GoodFood Paris Centre, dans les données de départ de catalog.
const RESTAURANT_DEMO = '10937989-3f22-4ada-859e-0e63b24e93c8';

@Injectable()
export class Comptes implements OnApplicationBootstrap {
  private readonly journal = new Logger(Comptes.name);
  private readonly hacheFactice = argon2.hash('aucun compte', ARGON);

  constructor(
    private readonly base: Base,
    @Inject(CONFIGURATION) private readonly configuration: Configuration,
  ) {}

  async onApplicationBootstrap() {
    const motDePasse = this.configuration.motDePasseDemo;
    if (!motDePasse) return;
    const hache = await argon2.hash(motDePasse, ARGON);
    await this.base.requete(
      `INSERT INTO users (email, name, role, restaurant_id, password_hash) VALUES
         ('client@goodfood.demo', 'Camille Martin', 'client', NULL, $1),
         ('cuisine@goodfood.demo', 'Cuisine Paris Centre', 'restaurant', $2, $1),
         ('livreur@goodfood.demo', 'Sacha Petit', 'livreur', NULL, $1),
         ('admin@goodfood.demo', 'Siège GoodFood', 'admin', NULL, $1)
       ON CONFLICT (email) DO NOTHING`,
      [hache, RESTAURANT_DEMO],
    );
    this.journal.log('comptes de démonstration prêts');
  }

  /** Le rôle n'est pas un paramètre : une inscription publique crée toujours un client. */
  async inscrire(email: string, motDePasse: string, name: string): Promise<Utilisateur> {
    const hache = await argon2.hash(motDePasse, ARGON);
    const [ligne] = await this.base.requete<Ligne>(
      `INSERT INTO users (email, name, role, password_hash) VALUES ($1, $2, 'client', $3)
       ON CONFLICT (email) DO NOTHING RETURNING *`,
      [email, name, hache],
    );
    if (!ligne) throw new Erreur(409, 'EMAIL_DEJA_UTILISE', 'Un compte existe déjà avec cet e-mail.');
    return versUtilisateur(ligne);
  }

  async connecter(email: string, motDePasse: string): Promise<Utilisateur> {
    const [ligne] = await this.base.requete<Ligne>('SELECT * FROM users WHERE email = $1', [email]);
    // Sans compte, on vérifie quand même un mot de passe factice : une réponse plus rapide
    // révélerait que l'adresse est inconnue.
    const hache = ligne?.password_hash ?? (await this.hacheFactice);
    const correct = await argon2.verify(hache, motDePasse);
    if (!ligne || !correct) {
      throw new Erreur(401, 'IDENTIFIANTS_REFUSES', 'E-mail ou mot de passe incorrect.');
    }
    return versUtilisateur(ligne);
  }

  async lire(id: string): Promise<Utilisateur> {
    const [ligne] = await this.base.requete<Ligne>('SELECT * FROM users WHERE id = $1', [id]);
    if (!ligne) throw Erreur.nonConnecte();
    return versUtilisateur(ligne);
  }
}

/** Choisit les champs publics un par un : le mot de passe haché ne peut pas sortir par oubli. */
function versUtilisateur({ id, email, name, role, restaurant_id }: Ligne): Utilisateur {
  return { id, email, name, role, ...(restaurant_id && { restaurantId: restaurant_id }) };
}
