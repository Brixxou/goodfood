import type { Metadata } from 'next';
import { FormulaireCompte } from '../../composants/formulaire-compte';

export const metadata: Metadata = { title: 'Créer un compte' };

export default async function Inscription({
  searchParams,
}: {
  searchParams: Promise<{ suite?: string | string[] }>;
}) {
  const { suite } = await searchParams;
  return <FormulaireCompte inscription suite={typeof suite === 'string' ? suite : undefined} />;
}
