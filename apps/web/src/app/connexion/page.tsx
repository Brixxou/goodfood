import type { Metadata } from 'next';
import { FormulaireCompte } from '../../composants/formulaire-compte';

export const metadata: Metadata = { title: 'Connexion' };

export default async function Connexion({
  searchParams,
}: {
  searchParams: Promise<{ suite?: string | string[] }>;
}) {
  const { suite } = await searchParams;
  return <FormulaireCompte suite={typeof suite === 'string' ? suite : undefined} />;
}
