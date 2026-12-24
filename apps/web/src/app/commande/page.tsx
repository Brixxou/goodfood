import type { Metadata } from 'next';
import { FormulaireCommande } from '../../composants/formulaire-commande';
import { exigerRole } from '../../session';

export const metadata: Metadata = { title: 'Votre commande' };

export default async function PageCommande() {
  await exigerRole('client', '/commande');
  return <FormulaireCommande />;
}
