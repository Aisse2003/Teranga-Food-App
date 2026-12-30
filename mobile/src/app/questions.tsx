import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useDonnees } from '@/api';
import { Attente, Ecran, Icone, LigneMenu, s, T } from '@/ui';

export default function Questions() {
  const { donnees, erreur, recharger } = useDonnees<{ id: number; question: string; reponse: string }[]>('/questions'), [ouverte, setOuverte] = useState(0);
  return (
    <Ecran titre="Questions fréquentes" repli="/profil">{!donnees ? <Attente erreur={erreur} reessayer={recharger} /> : donnees.map((q) => { const on = q.id === ouverte; return <Pressable key={q.id} accessibilityRole="button" accessibilityState={{ expanded: on }} onPress={() => setOuverte(on ? 0 : q.id)} style={[s.separe, { paddingVertical: 14, gap: 8 }]}><View style={[s.ligne, { gap: 10 }]}><T g="gras" style={{ flex: 1 }}>{q.question}</T><Icone nom={on ? 'bas' : 'suite'} taille={18} /></View>{on && <T>{q.reponse}</T>}</Pressable>; })}
      <View style={{ marginTop: 16 }}><LigneMenu icone="aide" titre="Contacter l’assistance" vers="/reclamation" /></View></Ecran>
  );
}
