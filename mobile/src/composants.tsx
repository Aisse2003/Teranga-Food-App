import { router } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { useDonnees } from './api';
import { francs, km, note } from './format';
import { C, P, photo } from './theme';
import type { Restaurant } from './types';
import { anime, Icone, Logo, Note, s, T, useLarge, Vignette } from './ui';

interface CompteDemo { role: string; nom: string; detail: string; telephone: string; motDePasse: string }
/** Connexion en un appui, seulement si le serveur est en mode démonstration. */
export function ComptesDemo({ role, entrer }: { role: string; entrer: (telephone: string, motDePasse: string) => Promise<void> }) {
  const { donnees } = useDonnees<{ comptes: CompteDemo[] }>('/sante'), [erreur, setErreur] = useState('');
  const comptes = donnees?.comptes.filter((c) => c.role === role) ?? [];
  if (!comptes.length) return null;
  return (
    <View style={{ borderRadius: 18, backgroundColor: C.sable, padding: 14, gap: 4 }}>
      <T g="gras">Comptes de démonstration</T>
      {comptes.map((c) => <Pressable key={c.telephone} accessibilityRole="button" onPress={() => entrer(c.telephone, c.motDePasse).catch((e) => setErreur(e.message))} style={[s.ligne, { minHeight: 52, gap: 10 }]}><View style={{ flex: 1 }}><T style={{ fontFamily: P.demi }}>{c.nom}</T><T g="aide">{c.detail}</T></View><Icone nom="suite" taille={18} /></Pressable>)}
      {!!erreur && <Note ton="erreur">{erreur}</Note>}
    </View>
  );
}

/** Sur grand écran, « grande » met la photo au-dessus du texte. */
export const CarteRestaurant = ({ r, grande }: { r: Restaurant; grande?: boolean }) => (
  <Pressable accessibilityRole="link" accessibilityLabel={r.nom} onPress={() => router.push(`/restaurant/${r.id}`)} style={[grande ? { gap: 12 } : [s.ligne, { gap: 14 }], { opacity: r.ouvert ? 1 : 0.7 }]}>
    {grande ? <View {...anime('photo')} style={{ aspectRatio: 1.35, borderRadius: 20, overflow: 'hidden', backgroundColor: C.orangeClair }}><Image source={photo(r.illustration)} resizeMode="cover" style={{ width: '100%', height: '100%' }} />{r.logo && <Logo chemin={r.logo} taille={52} style={{ position: 'absolute', left: 12, bottom: 12 }} />}</View> : <View><Vignette nom={r.illustration} taille={80} />{r.logo && <Logo chemin={r.logo} taille={34} style={{ position: 'absolute', right: -5, bottom: -5 }} />}</View>}
    <View style={[{ gap: 2 }, !grande && { flex: 1 }]}>
      <T g="gras" style={{ fontSize: 17 }}>{r.nom}</T>
      <T c={C.gris}>{r.cuisine}, {r.distance == null ? r.commune : km(r.distance)}</T>
      <View style={[s.ligne, { gap: 10, flexWrap: 'wrap' }]}>
        <T style={{ fontFamily: P.demi }} c={C.bordeaux}>{note(r.note)}</T>
        {!r.ouvert ? <T style={{ fontFamily: P.demi }}>Fermé</T> : r.delaiMax != null && <><T style={{ fontFamily: P.demi }}>{r.delaiMin}–{r.delaiMax} min</T><T style={{ fontFamily: P.demi }}>{francs(r.frais!)}</T></>}
      </View>
    </View>
  </Pressable>
);

/** Liste sur téléphone, grille de quatre sur grand écran. */
export function ListeRestaurants({ liste }: { liste: Restaurant[] }) {
  const large = useLarge();
  return <View {...anime('cascade')} style={large ? { flexDirection: 'row', flexWrap: 'wrap', margin: -12 } : { gap: 14 }}>{liste.map((r) => <View key={r.id} style={large && { width: '25%', padding: 12 }}><CarteRestaurant r={r} grande={large} /></View>)}</View>;
}
