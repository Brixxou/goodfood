'use client';

import { useLinkStatus } from 'next/link';

/** À placer dans un lien : signale que la page demandée arrive. */
export function ChargementLien() {
  return (
    useLinkStatus().pending && <span className="chargement-lien" role="status" aria-label="Chargement" />
  );
}
