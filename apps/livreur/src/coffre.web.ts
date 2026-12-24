/** Un navigateur n'a pas de trousseau. Cette version ne sert qu'aux tests. */
export const coffre = {
  lire: async () => sessionStorage.getItem('session'),
  ecrire: async (valeur: string) => sessionStorage.setItem('session', valeur),
  vider: async () => sessionStorage.removeItem('session'),
};
