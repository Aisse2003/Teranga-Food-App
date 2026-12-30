import { Linking, View } from 'react-native';
import { useDonnees } from '@/api';
import { Attente, Ecran, Lien, s, T, Vignette } from '@/ui';

export default function Credits() {
  const { donnees, erreur, recharger } = useDonnees<{ fichier: string; plat: string; auteur: string; licence: string; source: string }[]>('/photos/credits.json');
  if (!donnees) return <Ecran titre="Crédits photos" repli="/profil"><Attente erreur={erreur} reessayer={recharger} /></Ecran>;
  return <Ecran titre="Crédits photos" repli="/profil"><T>Photos de Wikimedia Commons, recadrées. À remplacer par celles des restaurants partenaires.</T>{donnees.map((c) => <View key={c.fichier} style={[s.ligne, s.separe, { gap: 14, paddingVertical: 12 }]}><Vignette nom={`/api/photos/${c.fichier}`} taille={64} /><View style={{ flex: 1 }}><T g="gras">{c.plat}</T><T g="aide">{c.auteur}, {c.licence}</T></View><Lien titre="Source" onPress={() => Linking.openURL(encodeURI(c.source))} /></View>)}</Ecran>;
}
