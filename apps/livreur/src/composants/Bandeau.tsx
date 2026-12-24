import { StyleSheet, Text } from 'react-native';
import { arrondis, couleurs, polices } from '../theme';

/** Un message important, lu aussi par les lecteurs d'écran. */
export function Bandeau({ texte, erreur }: { texte: string; erreur?: boolean }) {
  return (
    <Text accessibilityRole="alert" style={[styles.bandeau, erreur && styles.erreur]}>
      {texte}
    </Text>
  );
}

const styles = StyleSheet.create({
  bandeau: {
    padding: 12,
    borderRadius: arrondis.bouton,
    overflow: 'hidden',
    backgroundColor: couleurs.encart,
    fontFamily: polices.moyen,
    fontSize: 16,
    lineHeight: 22,
    color: couleurs.texte,
  },
  erreur: { backgroundColor: couleurs.blanc, color: couleurs.erreur },
});
