import type { Course, Itineraire } from './api/client';

export const sansMarque = (nom: string) => nom.replace('GoodFood ', '');

export const distance = (metres: number) =>
  metres < 1000 ? `${Math.round(metres / 10) * 10} m` : `${(metres / 1000).toFixed(1).replace('.', ',')} km`;

export function duree(secondes: number) {
  const minutes = Math.max(1, Math.round(secondes / 60));
  return minutes < 60
    ? `${minutes} min`
    : `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`;
}

export const adresse = ({ street, postalCode, city }: Course['deliveryAddress']) =>
  `${street}, ${postalCode} ${city}`;

/** Ouvre l'application de navigation du téléphone, pour le guidage vocal. */
export function lienGps(course: Course) {
  const { lat, lng } = course.restaurant.position;
  const destination = course.status === 'PICKED_UP' ? adresse(course.deliveryAddress) : `${lat},${lng}`;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}`;
}

export const resume = ({ distanceMeters, durationSeconds }: Itineraire) =>
  `${distance(distanceMeters)} · ${duree(durationSeconds)}`;
