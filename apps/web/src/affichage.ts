import type { Statut } from './api/client';

const monnaie = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
const jour = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'long',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Europe/Paris',
});

export const euros = (centimes: number) => monnaie.format(centimes / 100);
export const date = (iso: string) => jour.format(new Date(iso));
export const sansMarque = (nom: string) => nom.replace('GoodFood ', '');

export const LIBELLES: Record<Statut, string> = {
  PENDING_PAYMENT: 'À payer',
  PAYMENT_FAILED: 'Paiement refusé',
  PAID: 'Payée',
  PREPARING: 'En préparation',
  READY: 'Prête',
  DELIVERING: 'En route',
  DELIVERED: 'Livrée',
  CANCELLED: 'Annulée',
};
