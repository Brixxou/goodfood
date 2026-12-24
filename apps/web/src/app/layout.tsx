import '@fontsource-variable/figtree';
import '@fontsource-variable/source-serif-4/opsz.css';
import './styles.css';
import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';
import theme from '../../../theme/theme.json';
import { fermerSession } from '../actions';
import { LienPanier } from '../composants/panier';
import { lireSession } from '../session';

export const metadata: Metadata = {
  title: { default: 'GoodFood', template: '%s - GoodFood' },
  description: 'Commandez dans les 150 restaurants GoodFood et suivez votre livraison en direct.',
};

export const viewport: Viewport = { themeColor: theme.couleurs.vert };

/** Rend les valeurs du thème utilisables en CSS : var(--vert), var(--espace-4)… */
const variables = Object.fromEntries([
  ...Object.entries(theme.couleurs).map(([nom, valeur]) => [`--${nom}`, valeur]),
  ...Object.entries(theme.arrondis).map(([nom, valeur]) => [`--arrondi-${nom}`, `${valeur}px`]),
  ...Object.entries(theme.espaces).map(([nom, valeur]) => [`--espace-${nom}`, `${valeur}px`]),
]) as CSSProperties;

export default async function Page({ children }: { children: ReactNode }) {
  const session = await lireSession();
  return (
    <html lang="fr" style={variables}>
      <body>
        <a className="evitement" href="#contenu">
          Aller au contenu
        </a>
        <header className="entete">
          <Link className="marque" href="/">
            GoodFood
          </Link>
          <nav aria-label="Principal">
            {session?.role === 'restaurant' ? (
              <Link href="/cuisine">Cuisine</Link>
            ) : (
              <>
                <Link href="/#restaurants" className="secondaire">
                  Nos restaurants
                </Link>
                {session && <Link href="/commandes">Vos commandes</Link>}
                <LienPanier />
              </>
            )}
            {session ? (
              <form action={fermerSession}>
                <button type="submit" className="lien">
                  Se déconnecter
                </button>
              </form>
            ) : (
              <Link href="/connexion">Se connecter</Link>
            )}
          </nav>
        </header>
        <main id="contenu">{children}</main>
        <footer className="pied">
          <span className="marque">GoodFood</span>
          <p>150 restaurants dans 30 villes. Projet étudiant : les restaurants et les plats sont fictifs.</p>
        </footer>
      </body>
    </html>
  );
}
