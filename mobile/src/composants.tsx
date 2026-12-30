import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useDonnees } from './api';
import { francs, km, note } from './format';
import { C, P } from './theme';
import type { Restaurant } from './types';
import { Icone, Note, s, T, Vignette } from './ui';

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

export const CarteRestaurant = ({ r }: { r: Restaurant }) => (
  <Pressable accessibilityRole="link" accessibilityLabel={r.nom} onPress={() => router.push(`/restaurant/${r.id}`)} style={[s.ligne, { gap: 14, opacity: r.ouvert ? 1 : 0.7 }]}>
    <Vignette nom={r.illustration} taille={88} />
    <View style={{ flex: 1, gap: 2 }}>
      <T g="gras" style={{ fontSize: 17 }}>{r.nom}</T>
      <T c={C.gris}>{r.cuisine}, {r.distance == null ? r.commune : km(r.distance)}</T>
      <View style={[s.ligne, { gap: 10, flexWrap: 'wrap' }]}>
        <T style={{ fontFamily: P.demi }} c={C.bordeaux}>{note(r.note)}</T>
        {!r.ouvert ? <T style={{ fontFamily: P.demi }}>Fermé</T> : r.delaiMax != null && <><T style={{ fontFamily: P.demi }}>{r.delaiMin}–{r.delaiMax} min</T><T style={{ fontFamily: P.demi }}>{francs(r.frais!)}</T></>}
      </View>
    </View>
  </Pressable>
);
