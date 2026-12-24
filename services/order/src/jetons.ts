import {
  applyDecorators,
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  Inject,
  Injectable,
  Logger,
  SetMetadata,
  UseGuards,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { createRemoteJWKSet, errors, jwtVerify } from 'jose';
import { CONFIGURATION, Configuration } from './configuration.js';
import { Erreur } from './erreurs.js';

export type Role = 'client' | 'restaurant' | 'livreur' | 'admin';

export interface Utilisateur {
  id: string;
  name: string;
  role: Role;
  restaurantId?: string;
  /** Fin de validité du jeton, en millisecondes. */
  expiration: number;
}

type RequeteConnectee = Request & { utilisateur: Utilisateur };

/** Vérifie les jetons avec la clé publique de auth, sans appeler auth à chaque requête. */
@Injectable()
export class Jetons {
  private readonly journal = new Logger(Jetons.name);
  private readonly cles;

  constructor(@Inject(CONFIGURATION) { clesUrl }: Configuration) {
    // Les clés restent en mémoire : auth peut tomber sans bloquer les utilisateurs déjà connectés.
    // Une clé inconnue déclenche une nouvelle lecture.
    this.cles = createRemoteJWKSet(new URL(clesUrl), { cacheMaxAge: Infinity, timeoutDuration: 3000 });
  }

  async verifier(jeton: string): Promise<Utilisateur> {
    try {
      const { payload } = await jwtVerify(jeton, this.cles, {
        issuer: 'goodfood-auth',
        audience: 'goodfood',
        algorithms: ['ES256'],
        requiredClaims: ['sub', 'exp', 'role', 'name'],
      });
      const { sub, exp, role, name, restaurantId } = payload;
      return { id: sub, name, role, restaurantId, expiration: (exp as number) * 1000 } as Utilisateur;
    } catch (erreur) {
      if (this.vientDeAuth(erreur)) {
        this.journal.error(`clés de auth illisibles : ${(erreur as Error).message}`);
        throw Erreur.indisponible();
      }
      throw Erreur.nonConnecte();
    }
  }

  /** Vrai si on n'a pas pu lire les clés : le jeton n'est peut-être pas en cause. */
  private vientDeAuth(erreur: unknown) {
    if (!(erreur instanceof errors.JOSEError)) return true;
    return erreur instanceof errors.JWKSTimeout || erreur.code === 'ERR_JOSE_GENERIC';
  }
}

const ROLES = 'roles';

@Injectable()
export class Garde implements CanActivate {
  constructor(
    private readonly jetons: Jetons,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(contexte: ExecutionContext) {
    const requete = contexte.switchToHttp().getRequest<RequeteConnectee>();
    const [type, jeton] = (requete.headers.authorization ?? '').split(' ');
    if (type?.toLowerCase() !== 'bearer' || !jeton) throw Erreur.nonConnecte();
    requete.utilisateur = await this.jetons.verifier(jeton);

    const roles = this.reflector.get<Role[]>(ROLES, contexte.getHandler());
    if (roles.length > 0 && !roles.includes(requete.utilisateur.role)) throw Erreur.interdit();
    return true;
  }
}

/** Réserve une route aux utilisateurs connectés, et à certains rôles s'ils sont donnés. */
export const Autoriser = (...roles: Role[]) => applyDecorators(SetMetadata(ROLES, roles), UseGuards(Garde));

/** Donne l'utilisateur connecté à une route protégée par `Autoriser`. */
export const Connecte = createParamDecorator(
  (_: unknown, contexte: ExecutionContext) =>
    contexte.switchToHttp().getRequest<RequeteConnectee>().utilisateur,
);
