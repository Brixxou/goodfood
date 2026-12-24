import { randomUUID } from 'node:crypto';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { lireCommande } from '../../../api/client';
import { SuiviCommande } from '../../../composants/suivi-commande';
import { exigerRole } from '../../../session';

export const metadata: Metadata = { title: 'Suivi de commande' };

export default async function PageSuivi({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await exigerRole('client', `/commandes/${id}`);
  const commande = await lireCommande(id);
  if (!commande) notFound();
  return <SuiviCommande initiale={commande} cle={randomUUID()} />;
}
