import { Module, ValidationError, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Base } from './base.js';
import { Catalogue } from './catalogue.js';
import { CommandesController } from './commandes.controller.js';
import { Commandes } from './commandes.service.js';
import { CONFIGURATION, lireConfiguration } from './configuration.js';
import { Erreur, FiltreErreurs } from './erreurs.js';
import { Evenements } from './evenements.js';
import { Jetons } from './jetons.js';
import { SanteController } from './sante.controller.js';
import { Suivi } from './suivi.js';

@Module({
  controllers: [CommandesController, SanteController],
  providers: [
    { provide: CONFIGURATION, useFactory: lireConfiguration },
    Base,
    Jetons,
    Catalogue,
    Commandes,
    Suivi,
    Evenements,
  ],
})
class AppModule {}

/** Séparé de main.ts pour que les tests démarrent exactement la même application. */
export async function creerApplication() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: ['log', 'warn', 'error'],
    abortOnError: false,
  });
  app.disable('x-powered-by');
  app.useGlobalFilters(new FiltreErreurs());
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
      stopAtFirstError: true,
      exceptionFactory: ([premiere]) => {
        // Pour une adresse ou un plat, le message utile est dans l'élément contenu.
        let erreur: ValidationError | undefined = premiere;
        while (erreur && !erreur.constraints) erreur = erreur.children?.[0];
        const { whitelistValidation, ...regles } = erreur?.constraints ?? {};
        if (whitelistValidation)
          return Erreur.invalide(`Le champ « ${erreur?.property} » n'est pas attendu.`);
        return Erreur.invalide(Object.values(regles)[0]);
      },
    }),
  );
  app.enableShutdownHooks();
  return app;
}
