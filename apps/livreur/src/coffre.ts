import * as SecureStore from 'expo-secure-store';

/** Range le jeton dans le trousseau chiffré du téléphone. */
export const coffre = {
  lire: () => SecureStore.getItemAsync('session'),
  ecrire: (valeur: string) => SecureStore.setItemAsync('session', valeur),
  vider: () => SecureStore.deleteItemAsync('session'),
};
