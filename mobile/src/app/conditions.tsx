import { View } from 'react-native';
import { useDonnees } from '@/api';
import { Attente, Ecran, T } from '@/ui';

export default function Conditions() {
  const { donnees: t, erreur, recharger } = useDonnees<{ conditions: string; confidentialite: string }>('/textes');
  return <Ecran titre="Conditions et confidentialité" repli="/profil">{!t ? <Attente erreur={erreur} reessayer={recharger} /> : <View style={{ gap: 14 }}><T g="titre2">Conditions générales</T><T>{t.conditions}</T><T g="titre2">Politique de confidentialité</T><T>{t.confidentialite}</T></View>}</Ecran>;
}
