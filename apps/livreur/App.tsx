import { Figtree_400Regular } from '@expo-google-fonts/figtree/400Regular';
import { Figtree_600SemiBold } from '@expo-google-fonts/figtree/600SemiBold';
import { Figtree_700Bold } from '@expo-google-fonts/figtree/700Bold';
import { SourceSerif4_600SemiBold } from '@expo-google-fonts/source-serif-4/600SemiBold';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { useCallback } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import type { Session } from './src/api/client';
import { Bandeau } from './src/composants/Bandeau';
import { Connexion } from './src/ecrans/Connexion';
import { Courses } from './src/ecrans/Courses';
import { EnCours } from './src/ecrans/EnCours';
import { oublierCourse, useLivraison } from './src/livraison';
import { useSession } from './src/session';
import { couleurs, polices } from './src/theme';

export default function App() {
  const [chargees, echec] = useFonts({
    Figtree_400Regular,
    Figtree_600SemiBold,
    Figtree_700Bold,
    SourceSerif4_600SemiBold,
  });
  const { session, avis, ouvrir, fermer } = useSession();
  const pret = (chargees || echec) && session !== undefined;

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <SafeAreaView style={styles.page}>
        {pret &&
          (session ? (
            <Tournee session={session} fermer={fermer} />
          ) : (
            <Connexion avis={avis} ouvrir={ouvrir} />
          ))}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

/** Une course en cours prend tout l'écran. Sinon, la liste des courses à prendre. */
function Tournee({ session, fermer }: { session: Session; fermer: (raison?: string) => Promise<void> }) {
  const expiree = useCallback(() => {
    void fermer('Votre session a expiré. Reconnectez-vous pour continuer.');
  }, [fermer]);
  const { pret, disponibles, enCours, coupure, avis, occupe, accepter, recuperer, deposer } = useLivraison(
    session.accessToken,
    expiree,
  );
  if (!pret) return null;

  return (
    <>
      <View style={styles.entete}>
        <Text style={styles.compte} numberOfLines={1}>
          {session.user.name}
        </Text>
        <Pressable
          accessibilityRole="button"
          hitSlop={12}
          onPress={async () => {
            await oublierCourse();
            await fermer();
          }}
        >
          <Text style={styles.lien}>Se déconnecter</Text>
        </Pressable>
      </View>
      {(coupure || avis) && (
        <View style={styles.avis}>
          {coupure && (
            <Bandeau
              texte={`Connexion perdue. Nouvel essai en cours${enCours ? ', votre course reste affichée' : ''}.`}
            />
          )}
          {avis && <Bandeau texte={avis.texte} erreur={avis.erreur} />}
        </View>
      )}
      {enCours ? (
        <EnCours
          key={enCours.course.id}
          course={enCours.course}
          trajet={enCours.trajet}
          occupe={occupe}
          recuperer={recuperer}
          deposer={deposer}
        />
      ) : (
        <Courses courses={disponibles} coupure={coupure} occupe={occupe} accepter={accepter} />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: couleurs.fond },
  entete: { flexDirection: 'row', justifyContent: 'space-between', gap: 16, padding: 16 },
  compte: { flexShrink: 1, fontFamily: polices.moyen, fontSize: 16, color: couleurs.texte },
  lien: {
    fontFamily: polices.moyen,
    fontSize: 16,
    color: couleurs['vert-clair'],
    textDecorationLine: 'underline',
  },
  avis: { paddingHorizontal: 16, paddingBottom: 12, gap: 8 },
});
