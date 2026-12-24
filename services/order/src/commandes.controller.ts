import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsDefined,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  isUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import type { Response } from 'express';
import { Commandes, STATUTS, Statut } from './commandes.service.js';
import { Erreur } from './erreurs.js';
import { Autoriser, Connecte, type Utilisateur } from './jetons.js';
import { Suivi } from './suivi.js';

const sansEspaces = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

class LigneDemandee {
  @IsUUID(undefined, { message: "Un des plats n'est pas valide." })
  dishId!: string;

  @IsInt({ message: 'La quantité est un nombre entier.' })
  @Min(1, { message: 'La quantité est comprise entre 1 et 20.' })
  @Max(20, { message: 'La quantité est comprise entre 1 et 20.' })
  quantity!: number;
}

class AdresseLivraison {
  @Transform(sansEspaces)
  @IsString({ message: 'La rue est obligatoire.' })
  @Length(3, 200, { message: 'La rue contient entre 3 et 200 caractères.' })
  street!: string;

  @Transform(sansEspaces)
  @Matches(/^\d{5}$/, { message: 'Le code postal contient 5 chiffres.' })
  postalCode!: string;

  @Transform(sansEspaces)
  @IsString({ message: 'La ville est obligatoire.' })
  @Length(1, 100, { message: 'La ville contient entre 1 et 100 caractères.' })
  city!: string;

  @IsOptional()
  @Transform(sansEspaces)
  @IsString({ message: 'Les précisions sont un texte.' })
  @MaxLength(300, { message: 'Les précisions contiennent au plus 300 caractères.' })
  instructions?: string;
}

class NouvelleCommande {
  @IsUUID(undefined, { message: "Le restaurant n'est pas valide." })
  restaurantId!: string;

  @ArrayMinSize(1, { message: 'Le panier est vide.' })
  @ArrayMaxSize(50, { message: 'Une commande contient au plus 50 plats différents.' })
  @ArrayUnique((ligne?: LigneDemandee) => ligne?.dishId, { message: 'Un plat apparaît deux fois.' })
  @ValidateNested({ each: true, message: "Un des plats n'est pas valide." })
  @Type(() => LigneDemandee)
  items!: LigneDemandee[];

  @IsDefined({ message: "L'adresse de livraison est obligatoire." })
  @ValidateNested({ message: "L'adresse de livraison n'est pas valide." })
  @Type(() => AdresseLivraison)
  deliveryAddress!: AdresseLivraison;
}

class Paiement {
  @IsIn(['test-ok', 'test-refusee'], { message: 'Seules les cartes de test sont acceptées.' })
  card!: 'test-ok' | 'test-refusee';
}

class Preparation {
  @IsIn(['PREPARING', 'READY'], { message: "Ce statut n'est pas géré par la cuisine." })
  status!: 'PREPARING' | 'READY';
}

class Filtre {
  @IsOptional()
  @IsIn(STATUTS, { message: "Ce statut n'existe pas." })
  status?: Statut;
}

const Id = () => Param('id', new ParseUUIDPipe({ exceptionFactory: Erreur.introuvable }));

@Controller('orders')
export class CommandesController {
  constructor(
    private readonly commandes: Commandes,
    private readonly suivi: Suivi,
  ) {}

  @Post()
  @Autoriser('client')
  passer(@Connecte() client: Utilisateur, @Body() demande: NouvelleCommande) {
    return this.commandes.passer(client, demande);
  }

  @Get()
  @Autoriser('client', 'restaurant')
  lister(@Connecte() utilisateur: Utilisateur, @Query() { status }: Filtre) {
    return this.commandes.lister(utilisateur, status);
  }

  @Get(':id')
  @Autoriser()
  lire(@Connecte() utilisateur: Utilisateur, @Id() id: string) {
    return this.commandes.lire(utilisateur, id);
  }

  @Get(':id/events')
  @Autoriser()
  async suivre(@Connecte() utilisateur: Utilisateur, @Id() id: string, @Res() reponse: Response) {
    this.suivi.suivre(await this.commandes.lire(utilisateur, id), utilisateur.expiration, reponse);
  }

  @Post(':id/payment')
  @HttpCode(200)
  @Autoriser()
  payer(
    @Connecte() client: Utilisateur,
    @Id() id: string,
    @Headers('idempotency-key') cle: string | undefined,
    @Body() { card }: Paiement,
  ) {
    if (!isUUID(cle)) throw Erreur.invalide("L'en-tête Idempotency-Key doit contenir un UUID.");
    return this.commandes.payer(client, id, cle as string, card === 'test-ok');
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @Autoriser()
  annuler(@Connecte() client: Utilisateur, @Id() id: string) {
    return this.commandes.annuler(client, id);
  }

  @Post(':id/preparation')
  @HttpCode(200)
  @Autoriser('restaurant')
  preparer(@Connecte() cuisine: Utilisateur, @Id() id: string, @Body() { status }: Preparation) {
    return this.commandes.preparer(cuisine, id, status);
  }
}
