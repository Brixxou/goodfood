import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { adresse, sansMarque } from '../affichage';
import type { Course } from '../api/client';
import { Bouton } from '../composants/Bouton';
import { arrondis, couleurs, polices } from '../theme';

type Props = { courses?: Course[]; coupure: boolean; occupe: boolean; accepter: (course: Course) => void };

export function Courses({ courses, coupure, occupe, accepter }: Props) {
  return (
    <ScrollView contentContainerStyle={styles.liste}>
      <Text accessibilityRole="header" style={styles.titre}>
        Courses à prendre
      </Text>
      {courses?.map((course) => (
        <View key={course.id} testID="course" style={styles.carte}>
          <Text style={styles.nom}>{sansMarque(course.restaurant.name)}</Text>
          <Text style={styles.adresse}>{adresse(course.restaurant.address)}</Text>
          <View style={styles.trait} />
          <Text style={styles.libelle}>À livrer</Text>
          <Text style={styles.adresse}>{adresse(course.deliveryAddress)}</Text>
          <Bouton texte="Prendre la course" onPress={() => accepter(course)} inactif={occupe || coupure} />
        </View>
      ))}
      {courses?.length === 0 && (
        <Text style={styles.vide}>
          Aucune course pour le moment. Les nouvelles s’affichent ici toutes seules.
        </Text>
      )}
      {!courses && <Text style={styles.vide}>{coupure ? 'En attente du réseau…' : 'Chargement…'}</Text>}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  liste: { padding: 16, gap: 16 },
  titre: { fontFamily: polices.titre, fontSize: 28, lineHeight: 34, color: couleurs.vert },
  carte: { padding: 16, gap: 8, borderRadius: arrondis.carte, backgroundColor: couleurs.blanc },
  nom: { fontFamily: polices.titre, fontSize: 22, lineHeight: 28, color: couleurs.texte },
  libelle: { fontFamily: polices.moyen, fontSize: 16, color: couleurs['vert-clair'] },
  adresse: {
    fontFamily: polices.texte,
    fontSize: 17,
    lineHeight: 24,
    color: couleurs.texte,
    marginBottom: 4,
  },
  trait: { height: 1, backgroundColor: couleurs.trait, marginBottom: 4 },
  vide: { fontFamily: polices.texte, fontSize: 18, lineHeight: 26, color: couleurs['texte-doux'] },
});
