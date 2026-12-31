import { View } from 'react-native';
import { useDonnees } from '@/api';
import { Attente, Ecran, T } from '@/ui';

/** Un paragraphe par ligne ; les lignes numérotées sont les titres. */
const Texte = ({ children }: { children: string }) => <View style={{ gap: 8, maxWidth: 680 }}>{children.split('\n').filter((l) => l.trim()).map((l, i) => /^\d+\. /.test(l) ? <T key={i} g="gras" style={{ marginTop: 10 }}>{l}</T> : <T key={i}>{l}</T>)}</View>;

export default function Conditions() {
  const { donnees: t, erreur, recharger } = useDonnees<{ conditions: string; confidentialite: string }>('/textes');
  return <Ecran titre="Conditions et confidentialité" repli="/profil">{!t ? <Attente erreur={erreur} reessayer={recharger} /> : <View style={{ gap: 14 }}><T g="titre2">Conditions générales</T><Texte>{t.conditions}</Texte><T g="titre2">Politique de confidentialité</T><Texte>{t.confidentialite}</Texte></View>}</Ecran>;
}
