import { useMemo } from 'react';
import { WebView } from 'react-native-webview';
import type { Itineraire } from '../api/client';
import { couleurs } from '../theme';
import { pageCarte } from './page';

export function Carte({ itineraire }: { itineraire: Itineraire }) {
  const source = useMemo(() => ({ html: pageCarte(itineraire) }), [itineraire]);
  return (
    <WebView
      source={source}
      style={{ flex: 1, backgroundColor: couleurs.encart }}
      accessibilityLabel="Carte du trajet"
      scrollEnabled={false}
      setSupportMultipleWindows={false}
    />
  );
}
