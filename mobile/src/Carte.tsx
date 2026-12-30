import { useEffect, useRef, useState } from 'react';
import { Linking } from 'react-native';
import { WebView } from 'react-native-webview';
import { SERVEUR } from './api';
import type { ProprietesCarte } from './carte-types';

export function Carte({ points, etiquette, choisir, bas, centre, toucher, deplacer }: ProprietesCarte) {
  const vue = useRef<WebView<{}>>(null), [pret, setPret] = useState(false), texte = JSON.stringify({ points, choisir, bas, centre });
  useEffect(() => { if (pret) vue.current?.injectJavaScript(`window.recevoir(${texte.replace(/</g, '\\u003c')}); true;`); }, [pret, texte]);
  return (
    <WebView<{}> ref={vue} accessibilityLabel={etiquette} source={{ uri: `${SERVEUR}/carte/` }} applicationNameForUserAgent="TerangaFood/0.1" nestedScrollEnabled style={{ flex: 1 }}
      onShouldStartLoadWithRequest={({ url }) => { if (url.startsWith(SERVEUR)) return true; Linking.openURL(url); return false; }}
      onMessage={(e) => { const d = JSON.parse(e.nativeEvent.data); if (d.type === 'pret') setPret(true); if (d.type === 'choix') toucher?.(d.id); if (d.type === 'position') deplacer?.({ latitude: d.latitude, longitude: d.longitude }); }} />
  );
}
