import { Body, Controller, Get, HttpCode, Post, Req, UseGuards } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { Transform } from 'class-transformer';
import { IsEmail, IsString, Length, MaxLength } from 'class-validator';
import { Comptes, Utilisateur } from './comptes.service.js';
import { GardeJeton, Jetons, RequeteConnectee } from './jetons.js';

const sansEspaces = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const enMinuscules = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

class Connexion {
  @Transform(enMinuscules)
  @IsEmail({}, { message: "L'adresse e-mail n'est pas valide." })
  @MaxLength(254, { message: "L'adresse e-mail est trop longue." })
  email!: string;

  @IsString({ message: 'Le mot de passe est obligatoire.' })
  @MaxLength(128, { message: 'Le mot de passe contient au plus 128 caractères.' })
  password!: string;
}

class Inscription extends Connexion {
  @Length(12, 128, { message: 'Le mot de passe contient entre 12 et 128 caractères.' })
  declare password: string;

  @Transform(sansEspaces)
  @IsString({ message: 'Le nom est obligatoire.' })
  @Length(1, 100, { message: 'Le nom contient entre 1 et 100 caractères.' })
  name!: string;
}

@Controller('auth')
export class ComptesController {
  constructor(
    private readonly comptes: Comptes,
    private readonly jetons: Jetons,
  ) {}

  @Post('register')
  @UseGuards(ThrottlerGuard)
  async inscrire(@Body() { email, password, name }: Inscription) {
    return this.ouvrirSession(await this.comptes.inscrire(email, password, name));
  }

  @Post('login')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  async connecter(@Body() { email, password }: Connexion) {
    return this.ouvrirSession(await this.comptes.connecter(email, password));
  }

  @Get('me')
  @UseGuards(GardeJeton)
  lireMonCompte(@Req() requete: RequeteConnectee) {
    return this.comptes.lire(requete.utilisateurId);
  }

  @Get('.well-known/jwks.json')
  lireClesPubliques() {
    return this.jetons.clesPubliques();
  }

  private async ouvrirSession(user: Utilisateur) {
    return { ...(await this.jetons.signer(user)), user };
  }
}
