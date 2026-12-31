import { useState } from 'react';
import { View } from 'react-native';
import { api, useDonnees } from '@/api';
import { ChoixLieu, PARTOUT } from '@/lieux';
import type { Livreur } from '@/session-livreur';
import { Attente, Bouton, Case, Ecran, Note, revenir, T } from '@/ui';

export function ChoixZones({ zones, changer }: { zones: string[]; changer: (z: string[]) => void }) {
  const { donnees, erreur, recharger } = useDonnees<string[]>('/communes'), [l, setL] = useState(PARTOUT);
  if (!donnees) return <Attente erreur={erreur} reessayer={recharger} />;
  const basculer = (c: string) => changer(zones.includes(c) ? zones.filter((z) => z !== c) : [...zones, c]);
  return <View>{[...new Set([...zones, ...donnees.slice(0, 12)])].map((c) => <Case key={c} coche={zones.includes(c)} changer={() => basculer(c)} droite={zones[0] === c ? 'Principale' : undefined}>{c}</Case>)}{!!zones.length && <T g="aide">La première zone cochée est votre zone principale.</T>}<T g="titre2" style={{ marginTop: 18, marginBottom: 10 }}>Ajouter une commune</T><ChoixLieu valeur={l} changer={(x) => { setL(x); if (x.ville && x.ville !== l.ville && !zones.includes(x.ville)) basculer(x.ville); }} /></View>;
}
export default function Zones() {
  const { donnees: moi, erreur, recharger } = useDonnees<Livreur>('/pro/livreur/moi'), [choix, setChoix] = useState<string[] | null>(null), [message, setMessage] = useState('');
  const zones = choix ?? moi?.zones ?? [];
  const enregistrer = async () => { try { await api('PUT', '/pro/livreur/zones', { zones }); revenir('/profil'); } catch (e: any) { setMessage(e.message); } };
  return <Ecran titre="Mes zones de livraison" repli="/profil" bas={<Bouton titre="Enregistrer" inactif={!zones.length} onPress={enregistrer} />}>{moi ? <ChoixZones zones={zones} changer={setChoix} /> : <Attente erreur={erreur} reessayer={recharger} />}{!!message && <Note ton="erreur">{message}</Note>}</Ecran>;
}
