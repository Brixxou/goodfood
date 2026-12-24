import Constants from 'expo-constants';

// Expo indique au téléphone l'adresse de l'ordinateur qui sert l'application.
// La passerelle tourne sur ce même ordinateur, port 8080.
const ordinateur = Constants.expoConfig?.hostUri?.split(':')[0] ?? 'localhost';

/** EXPO_PUBLIC_API_URL sert à viser une autre passerelle, par exemple celle de Kubernetes. */
export const adresseApi = process.env.EXPO_PUBLIC_API_URL || `http://${ordinateur}:8080/api`;
