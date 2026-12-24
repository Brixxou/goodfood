import { Controller, Get } from '@nestjs/common';
import { Base } from './base.js';

/** Routes appelées par Kubernetes et Docker. La passerelle ne les publie pas. */
@Controller('health')
export class SanteController {
  constructor(private readonly base: Base) {}

  @Get('live')
  estVivant() {
    return { status: 'ok' };
  }

  @Get('ready')
  async estPret() {
    await this.base.requete('SELECT 1');
    return { status: 'ok' };
  }
}
