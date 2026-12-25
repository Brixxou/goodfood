import { type ComponentRef, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput } from 'react-native';
import { Bandeau } from '../composants/Bandeau';
import { Bouton } from '../composants/Bouton';
import { arrondis, couleurs, polices } from '../theme';

type Props = { avis: string; ouvrir: (email: string, motDePasse: string) => Promise<void> };

export function Connexion({ avis, ouvrir }: Props) {
  const [email, setEmail] = useState('');
  const [motDePasse, setMotDePasse] = useState('');
  const [erreur, setErreur] = useState('');
  const [envoi, setEnvoi] = useState(false);
  const suivant = useRef<ComponentRef<typeof TextInput>>(null);

  async function envoyer() {
    if (envoi) return;
    if (!email.trim() || !motDePasse)
      return setErreur('Remplissez votre adresse e-mail et votre mot de passe.');
    setEnvoi(true);
    setErreur('');
    try {
      await ouvrir(email.trim(), motDePasse);
    } catch (e) {
      setErreur((e as Error).message);
      setEnvoi(false);
    }
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.page}>
      <ScrollView contentContainerStyle={styles.contenu} keyboardShouldPersistTaps="handled">
        <Text accessibilityRole="header" style={styles.titre}>
          GoodFood Livreur
        </Text>
        <Text style={styles.sousTitre}>Connectez-vous pour voir les courses à prendre.</Text>
        {!!(erreur || avis) && <Bandeau texte={erreur || avis} erreur={!!erreur} />}
        <Text style={styles.libelle}>Adresse e-mail</Text>
        <TextInput
          accessibilityLabel="Adresse e-mail"
          style={styles.champ}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          keyboardType="email-address"
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => suivant.current?.focus()}
        />
        <Text style={styles.libelle}>Mot de passe</Text>
        <TextInput
          ref={suivant}
          accessibilityLabel="Mot de passe"
          style={styles.champ}
          value={motDePasse}
          onChangeText={setMotDePasse}
          secureTextEntry
          autoCapitalize="none"
          autoComplete="current-password"
          returnKeyType="go"
          onSubmitEditing={envoyer}
        />
        <Bouton texte={envoi ? 'Connexion…' : 'Se connecter'} onPress={envoyer} inactif={envoi} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  contenu: { flexGrow: 1, justifyContent: 'center', gap: 12, padding: 24 },
  titre: { fontFamily: polices.titre, fontSize: 36, lineHeight: 42, color: couleurs.vert },
  sousTitre: {
    fontFamily: polices.texte,
    fontSize: 18,
    lineHeight: 25,
    color: couleurs['texte-doux'],
    marginBottom: 12,
  },
  libelle: { fontFamily: polices.moyen, fontSize: 16, color: couleurs.texte },
  champ: {
    minHeight: 56,
    paddingHorizontal: 16,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: couleurs.trait,
    borderRadius: arrondis.bouton,
    backgroundColor: couleurs.blanc,
    fontFamily: polices.texte,
    fontSize: 18,
    color: couleurs.texte,
  },
});
