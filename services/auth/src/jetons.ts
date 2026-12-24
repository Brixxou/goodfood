import { createPrivateKey, createPublicKey, KeyObject } from 'node:crypto';
import { CanActivate, ExecutionContext, Inject, Injectable, OnModuleInit } from '@nestjs/common';
import type { Request } from 'express';
import { calculateJwkThumbprint, exportJWK, JWK, jwtVerify, SignJWT } from 'jose';
import type { Utilisateur } from './comptes.service.js';
import { CONFIGURATION, Configuration } from './configuration.js';
import { Erreur } from './erreurs.js';

const EMETTEUR = 'goodfood-auth';
const DESTINATAIRE = 'goodfood';
const DUREE_SECONDES = 2 * 60 * 60;

/**
 * Signe les jetons avec la clé privée, que seul ce service possède.
 * Les autres services les vérifient avec la clé publique, sans appeler auth.
 */
@Injectable()
export class Jetons implements OnModuleInit {
  private readonly privee: KeyObject;
  private readonly publique: KeyObject;
  private jwk!: JWK & { kid: string };

  constructor(@Inject(CONFIGURATION) configuration: Configuration) {
    this.privee = createPrivateKey({
      key: Buffer.from(configuration.clePrivee, 'base64'),
      format: 'der',
      type: 'pkcs8',
    });
    this.publique = createPublicKey(this.privee);
  }

  async onModuleInit() {
    const jwk = await exportJWK(this.publique);
    this.jwk = { ...jwk, kid: await calculateJwkThumbprint(jwk), alg: 'ES256', use: 'sig' };
  }

  clesPubliques() {
    return { keys: [this.jwk] };
  }

  async signer(utilisateur: Utilisateur) {
    const expiration = Math.floor(Date.now() / 1000) + DUREE_SECONDES;
    const { role, name, restaurantId } = utilisateur;
    const accessToken = await new SignJWT({ role, name, restaurantId })
      .setProtectedHeader({ alg: 'ES256', kid: this.jwk.kid })
      .setSubject(utilisateur.id)
      .setIssuer(EMETTEUR)
      .setAudience(DESTINATAIRE)
      .setIssuedAt()
      .setExpirationTime(expiration)
      .sign(this.privee);
    return { accessToken, expiresAt: new Date(expiration * 1000).toISOString() };
  }

  /** Rend l'identifiant de l'utilisateur, ou lève une erreur si le jeton n'est pas valable. */
  async verifier(jeton: string): Promise<string> {
    try {
      const { payload } = await jwtVerify(jeton, this.publique, {
        issuer: EMETTEUR,
        audience: DESTINATAIRE,
        algorithms: ['ES256'],
        requiredClaims: ['sub', 'exp'],
      });
      return payload.sub as string;
    } catch {
      throw Erreur.nonConnecte();
    }
  }
}

export type RequeteConnectee = Request & { utilisateurId: string };

/** À poser sur une route réservée aux utilisateurs connectés. */
@Injectable()
export class GardeJeton implements CanActivate {
  constructor(private readonly jetons: Jetons) {}

  async canActivate(contexte: ExecutionContext) {
    const requete = contexte.switchToHttp().getRequest<RequeteConnectee>();
    const [type, jeton] = (requete.headers.authorization ?? '').split(' ');
    if (type?.toLowerCase() !== 'bearer' || !jeton) throw Erreur.nonConnecte();
    requete.utilisateurId = await this.jetons.verifier(jeton);
    return true;
  }
}
