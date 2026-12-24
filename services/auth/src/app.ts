import { Module, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ThrottlerModule } from '@nestjs/throttler';
import { Base } from './base.js';
import { ComptesController } from './comptes.controller.js';
import { Comptes } from './comptes.service.js';
import { CONFIGURATION, lireConfiguration } from './configuration.js';
import { Erreur, FiltreErreurs } from './erreurs.js';
import { Jetons } from './jetons.js';
import { SanteController } from './sante.controller.js';

@Module({
  // 20 essais par minute et par adresse IP, contre la recherche de mots de passe.
  imports: [ThrottlerModule.forRoot([{ ttl: 60_000, limit: 20 }])],
  controllers: [ComptesController, SanteController],
  providers: [{ provide: CONFIGURATION, useFactory: lireConfiguration }, Base, Jetons, Comptes],
})
class AppModule {}

/** Séparé de main.ts pour que les tests démarrent exactement la même application. */
export async function creerApplication() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: ['log', 'warn', 'error'],
    abortOnError: false,
  });
  // La passerelle transmet l'adresse du client : sans ça, tous partageraient la même limite d'essais.
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.useGlobalFilters(new FiltreErreurs());
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
      stopAtFirstError: true,
      exceptionFactory: ([premiere]) => {
        const { whitelistValidation, ...regles } = premiere?.constraints ?? {};
        if (whitelistValidation)
          return Erreur.invalide(`Le champ « ${premiere?.property} » n'est pas attendu.`);
        return Erreur.invalide(Object.values(regles)[0]);
      },
    }),
  );
  app.enableShutdownHooks();
  return app;
}
