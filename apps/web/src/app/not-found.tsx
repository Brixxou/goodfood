import Link from 'next/link';

export default function Introuvable() {
  return (
    <div className="message">
      <h1>Cette adresse n'existe pas</h1>
      <p>Le restaurant a peut-être fermé ou le lien est incomplet.</p>
      <Link className="bouton" href="/">
        Voir nos restaurants
      </Link>
    </div>
  );
}
