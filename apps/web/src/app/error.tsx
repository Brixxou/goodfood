'use client';

export default function Panne({ retry }: { retry: () => void }) {
  return (
    <div className="message" role="alert">
      <h1>La carte ne répond pas</h1>
      <p>Le problème vient de chez nous. Réessayez dans un instant.</p>
      <button type="button" className="bouton" onClick={() => retry()}>
        Réessayer
      </button>
    </div>
  );
}
