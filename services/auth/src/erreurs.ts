import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import type { Response } from 'express';

/** Une erreur prévue, avec le code et le message définis par contrats/commun.yaml. */
export class Erreur extends HttpException {
  constructor(
    statut: number,
    readonly code: string,
    message: string,
  ) {
    super(message, statut);
  }

  static invalide = (message = "La requête n'est pas valide.") =>
    new Erreur(400, 'REQUETE_INVALIDE', message);
  static nonConnecte = () => new Erreur(401, 'NON_CONNECTE', 'Connectez-vous pour continuer.');
  static introuvable = () => new Erreur(404, 'INTROUVABLE', "Cette page n'existe pas.");
  static tropDEssais = () => new Erreur(429, 'TROP_D_ESSAIS', 'Trop d’essais. Réessayez dans une minute.');
  static indisponible = () => new Erreur(503, 'INDISPONIBLE', 'Le service est momentanément indisponible.');
}

/** Donne la même forme à toutes les réponses d'erreur et garde les détails techniques dans les journaux. */
@Catch()
export class FiltreErreurs implements ExceptionFilter {
  private readonly journal = new Logger(FiltreErreurs.name);

  catch(exception: unknown, contexte: ArgumentsHost) {
    const reponse = contexte.switchToHttp().getResponse<Response>();
    const erreur = this.traduire(exception);
    reponse.status(erreur.getStatus()).json({ code: erreur.code, message: erreur.message });
  }

  private traduire(exception: unknown): Erreur {
    if (exception instanceof Erreur) return exception;

    // Erreurs levées par NestJS, le limiteur d'essais ou la lecture du JSON.
    const { status } = (exception ?? {}) as { status?: number };
    if (status === 404) return Erreur.introuvable();
    if (status === 429) return Erreur.tropDEssais();
    if (status && status >= 400 && status < 500) return Erreur.invalide();

    this.journal.error(exception instanceof Error ? exception.stack : exception);
    return new Erreur(500, 'ERREUR_INTERNE', 'Une erreur est survenue.');
  }
}
