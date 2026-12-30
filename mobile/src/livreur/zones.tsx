import { useState } from 'react';
import { View } from 'react-native';
import { api, useDonnees } from '@/api';
import type { Livreur } from '@/session-livreur';
import { Attente, Bouton, Case, Ecran, Note, revenir, T } from '@/ui';

export function ChoixZones({ zones, changer }: { zones: string[]; changer: (z: string[]) => void }) {
  const { donnees, erreur, recharger } = useDonnees<string[]>('/communes');
  if (!donnees) return <Attente erreur={erreur} reessayer={recharger} />;
  return <View>{donnees.map((c) => <Case key={c} coche={zones.includes(c)} changer={() => changer(zones.includes(c) ? zones.filter((z) => z !== c) : [...zones, c])} droite={zones[0] === c ? 'Principale' : undefined}>{c}</Case>)}<T g="aide">La première zone cochée est votre zone principale.</T></View>;
}
export default function Zones() {
  const { donnees: moi, erreur, recharger } = useDonnees<Livreur>('/pro/livreur/moi'), [choix, setChoix] = useState<string[] | null>(null), [message, setMessage] = useState('');
  const zones = choix ?? moi?.zones ?? [];
  const enregistrer = async () => { try { await api('PUT', '/pro/livreur/zones', { zones }); revenir('/profil'); } catch (e: any) { setMessage(e.message); } };
  return <Ecran titre="Mes zones de livraison" repli="/profil" bas={<Bouton titre="Enregistrer" inactif={!zones.length} onPress={enregistrer} />}>{moi ? <ChoixZones zones={zones} changer={setChoix} /> : <Attente erreur={erreur} reessayer={recharger} />}{!!message && <Note ton="erreur">{message}</Note>}</Ecran>;
}
