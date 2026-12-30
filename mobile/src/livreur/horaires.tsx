import { useState } from 'react';
import { View } from 'react-native';
import { api, useDonnees } from '@/api';
import type { Livreur } from '@/session-livreur';
import { Attente, Bouton, Case, Ecran, Note, Quantite, revenir, s, T } from '@/ui';

const JOURS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
export default function Horaires() {
  const { donnees: moi, erreur, recharger } = useDonnees<Livreur>('/pro/livreur/moi'), [d, setD] = useState<{ debut: number; fin: number; jours: number[]; rayon: number } | null>(null), [message, setMessage] = useState('');
  if (!moi) return <Ecran titre="Horaires et rayon" repli="/profil"><Attente erreur={erreur} reessayer={recharger} /></Ecran>;
  const x = d ?? { debut: moi.debut, fin: moi.fin, jours: moi.jours, rayon: moi.rayon ?? 0 }, mettre = (y: Partial<typeof x>) => setD({ ...x, ...y });
  const enregistrer = async () => { try { await api('PUT', '/pro/livreur/horaires', x); revenir('/profil'); } catch (e: any) { setMessage(e.message); } };
  const heure = (titre: string, valeur: number, changer: (n: number) => void, max: number) => <View style={[s.ligne, { justifyContent: 'space-between' }]}><T g="gras">{titre}</T><View style={[s.ligne, { gap: 6 }]}><Quantite quoi={titre} n={valeur / 60} changer={(n) => changer(Math.min(max, n) * 60)} /><T>h</T></View></View>;
  return (
    <Ecran titre="Horaires et rayon" repli="/profil" bas={<Bouton titre="Enregistrer" inactif={!x.jours.length || x.fin <= x.debut} onPress={enregistrer} />}><View style={{ gap: 16 }}>
      <T>Les missions vous sont proposées seulement pendant ces heures, si vous êtes disponible.</T>
      {heure('De', x.debut, (debut) => mettre({ debut }), 23)}{heure('À', x.fin, (fin) => mettre({ fin }), 24)}
      <View><T g="titre2">Jours</T>{[1, 2, 3, 4, 5, 6, 0].map((j) => <Case key={j} coche={x.jours.includes(j)} changer={() => mettre({ jours: x.jours.includes(j) ? x.jours.filter((n) => n !== j) : [...x.jours, j] })}>{JOURS[j]}</Case>)}</View>
      <View style={[s.ligne, { justifyContent: 'space-between' }]}><View style={{ flex: 1 }}><T g="gras">Rayon autour de moi</T><T g="aide">{x.rayon ? `Restaurants à ${x.rayon} km au plus, si votre position est activée` : 'Aucune limite'}</T></View><Quantite quoi="kilomètre" n={x.rayon} changer={(n) => mettre({ rayon: Math.min(50, n) })} /></View>
      {!!message && <Note ton="erreur">{message}</Note>}
    </View></Ecran>
  );
}
