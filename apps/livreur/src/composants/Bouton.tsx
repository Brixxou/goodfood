import { Pressable, StyleSheet, Text } from 'react-native';
import { arrondis, couleurs, polices } from '../theme';

type Props = { texte: string; onPress: () => void; discret?: boolean; inactif?: boolean };

/** Assez haut pour un pouce avec des gants. */
export function Bouton({ texte, onPress, discret, inactif }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={inactif}
      onPress={onPress}
      style={({ pressed }) => [
        styles.bouton,
        discret && styles.discret,
        (pressed || inactif) && styles.attenue,
      ]}
    >
      <Text style={[styles.texte, discret && styles.texteDiscret]}>{texte}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bouton: {
    minHeight: 56,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: arrondis.bouton,
    backgroundColor: couleurs.vert,
  },
  discret: { backgroundColor: couleurs.surface },
  attenue: { opacity: 0.6 },
  texte: { fontFamily: polices.gras, fontSize: 18, color: couleurs.blanc, textAlign: 'center' },
  texteDiscret: { color: couleurs.vert },
});
