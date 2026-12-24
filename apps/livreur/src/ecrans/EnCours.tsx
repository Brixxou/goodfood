import { useState } from 'react';
import { Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { adresse, lienGps, resume, sansMarque } from '../affichage';
import type { Course } from '../api/client';
import { Carte } from '../carte/Carte';
import { Bouton } from '../composants/Bouton';
import type { Trajet } from '../livraison';
import { arrondis, couleurs, polices } from '../theme';

type Props = {
  course: Course;
  trajet?: Trajet;
  occupe: boolean;
  recuperer: (course: Course) => void;
  deposer: (course: Course) => void;
};

export function EnCours({ course, trajet, occupe, recuperer, deposer }: Props) {
  // La remise ne s'annule pas : elle demande un deuxième appui.
  const [aConfirmer, setAConfirmer] = useState(false);
  const recuperee = course.status === 'PICKED_UP';
  const itineraire = trajet && 'itineraire' in trajet ? trajet.itineraire : undefined;
  const lieu = recuperee ? course.deliveryAddress : course.restaurant.address;

  return (
    <View style={styles.page}>
      <View style={styles.carte}>
        {itineraire ? (
          <Carte itineraire={itineraire} />
        ) : (
          <Text style={styles.sansCarte}>
            {trajet && 'probleme' in trajet ? trajet.probleme : 'Calcul du trajet…'}
          </Text>
        )}
      </View>
      <ScrollView style={styles.panneau} contentContainerStyle={styles.contenu}>
        {itineraire && (
          <Text style={styles.resume}>
            {resume(itineraire)}
            <Text style={styles.precision}>
              {itineraire.source === 'secours'
                ? '  à vol d’oiseau, trajet indisponible'
                : '  du restaurant au client'}
            </Text>
          </Text>
        )}
        <Text style={styles.etape}>{recuperee ? 'Étape 2 sur 2 · Livrer' : 'Étape 1 sur 2 · Récupérer'}</Text>
        <Text accessibilityRole="header" style={styles.nom}>
          {recuperee ? course.customerName : sansMarque(course.restaurant.name)}
        </Text>
        <Text style={styles.adresse}>{adresse(lieu)}</Text>
        {lieu.instructions && <Text style={styles.consigne}>{lieu.instructions}</Text>}
        {aConfirmer ? (
          <>
            <Bouton
              texte={`Oui, remise à ${course.customerName}`}
              onPress={() => {
                setAConfirmer(false);
                deposer(course);
              }}
              inactif={occupe}
            />
            <Bouton discret texte="Pas encore" onPress={() => setAConfirmer(false)} />
          </>
        ) : (
          <>
            <Bouton
              texte={recuperee ? 'Commande remise' : 'J’ai la commande'}
              onPress={() => (recuperee ? setAConfirmer(true) : recuperer(course))}
              inactif={occupe}
            />
            <Bouton
              discret
              texte="Ouvrir dans Google Maps"
              onPress={() => Linking.openURL(lienGps(course))}
            />
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  carte: { flex: 1, minHeight: 200, backgroundColor: couleurs.encart },
  sansCarte: {
    margin: 'auto',
    padding: 24,
    fontFamily: polices.moyen,
    fontSize: 18,
    lineHeight: 26,
    textAlign: 'center',
    color: couleurs.texte,
  },
  panneau: {
    flexGrow: 0,
    flexShrink: 1,
    marginTop: -arrondis.carte,
    borderTopLeftRadius: arrondis.carte,
    borderTopRightRadius: arrondis.carte,
    backgroundColor: couleurs.fond,
  },
  contenu: { padding: 20, gap: 10 },
  resume: { fontFamily: polices.gras, fontSize: 24, lineHeight: 30, color: couleurs.vert },
  precision: { fontFamily: polices.texte, fontSize: 16, color: couleurs['texte-doux'] },
  etape: { fontFamily: polices.moyen, fontSize: 16, color: couleurs['vert-clair'] },
  nom: { fontFamily: polices.titre, fontSize: 26, lineHeight: 32, color: couleurs.texte },
  adresse: { fontFamily: polices.texte, fontSize: 18, lineHeight: 25, color: couleurs.texte },
  consigne: {
    padding: 12,
    borderRadius: arrondis.bouton,
    overflow: 'hidden',
    backgroundColor: couleurs.encart,
    fontFamily: polices.texte,
    fontSize: 17,
    lineHeight: 24,
    color: couleurs.texte,
  },
});
