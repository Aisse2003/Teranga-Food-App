import { useState } from 'react';
import { View } from 'react-native';
import { api, useDonnees } from '@/api';
import { francs, heure, jourCourt } from '@/format';
import { C } from '@/theme';
import { Attente, Bouton, Champ, Ecran, Note, Pastilles, s, T } from '@/ui';

interface Gains { especes: number; declare: number; plafond: number; aRecevoir: number; versements: { id: number; montant: number; nombre: number; statut: string; creeLe: string }[]; jours: { jour: string; gain: number }[]; livraisons: { numero: string; restaurant: string; total: number; moyenPaiement: string; gain: number; creeLe: string }[] }
export default function PageGains() {
  const { donnees: g, erreur, recharger } = useDonnees<Gains>('/pro/livreur/gains'), [moyen, setMoyen] = useState('Wave'), [montant, setMontant] = useState<string | null>(null), [message, setMessage] = useState('');
  if (!g) return <Ecran onglet><Attente erreur={erreur} reessayer={recharger} /></Ecran>;
  const reste = Math.max(0, g.especes - g.declare), max = Math.max(1, ...g.jours.map((j) => j.gain)), somme = Number((montant ?? String(reste)).replace(/\s/g, ''));
  const reverser = async () => { setMessage(''); try { await api('POST', '/pro/livreur/reversements', { montant: somme, moyen }); setMontant(null); recharger(); } catch (e: any) { setMessage(e.message); } };
  return (
    <Ecran onglet><View style={{ gap: 16 }}>
      <View><T c={C.gris}>Gains des 7 derniers jours</T><T g="titre1">{francs(g.jours.reduce((n, j) => n + j.gain, 0))}</T></View>
      <View style={{ flexDirection: 'row', gap: 8, height: 160 }}>{g.jours.map((j, i) => <View key={j.jour} accessibilityLabel={`${jourCourt(j.jour).nom} ${francs(j.gain)}`} style={{ flex: 1, justifyContent: 'flex-end', alignItems: 'center', gap: 4 }}><T style={{ fontSize: 12 }}>{j.gain ? `${String(Math.round(j.gain / 100) / 10).replace('.', ',')}k` : '0'}</T><View style={{ width: '100%', height: Math.max(3, (j.gain / max) * 108), borderRadius: 8, backgroundColor: i === 6 ? C.orange : C.bordeaux }} /><T style={{ fontSize: 12 }}>{jourCourt(j.jour).nom}</T></View>)}</View>
      <View style={[s.ligne, { justifyContent: 'space-between' }]}><T g="gras">Gains à recevoir</T><T g="titre" c={C.vert}>{francs(g.aRecevoir)}</T></View>
      {g.versements.map((v) => <View key={v.id} style={[s.ligne, { justifyContent: 'space-between' }]}><T>{francs(v.montant)}, {v.nombre} livraisons</T><T c={v.statut === 'verse' ? C.vert : C.gris}>{v.statut === 'verse' ? 'Versé' : 'En préparation'}</T></View>)}
      <View style={{ borderRadius: 20, backgroundColor: C.sable, padding: 18, gap: 12 }}>
        <T>Espèces à reverser</T><T g="titre1" c={C.bordeaux}>{francs(reste)}</T><T c={C.texte2}>Cet argent n’est pas votre gain. Au-delà de {francs(g.plafond)}, vous ne recevez plus de missions en espèces.</T>
        {!!g.declare && <T style={{ fontWeight: '600' }}>{francs(g.declare)} déclarés, en attente de confirmation.</T>}
        {reste > 0 && <><Champ titre="Montant" value={montant ?? String(reste)} onChangeText={setMontant} keyboardType="number-pad" /><Pastilles choix={['Wave', 'Orange Money', 'Dépôt au bureau']} valeur={moyen} changer={setMoyen} /><Bouton titre="Déclarer le reversement" inactif={!(somme >= 100)} onPress={reverser} /></>}
        {!!message && <Note ton="erreur">{message}</Note>}
      </View>
      <T g="titre2">Dernières livraisons</T>
      {g.livraisons.map((l) => <View key={l.numero} style={[s.ligne, s.separe, { gap: 12, paddingBottom: 12 }]}><View style={{ flex: 1 }}><T g="gras">{l.restaurant}</T><T g="aide">{l.numero}, {jourCourt(l.creeLe).nom} {heure(l.creeLe)}, {l.moyenPaiement === 'Espèces' ? `${francs(l.total)} en espèces` : `payé par ${l.moyenPaiement}`}</T></View><T g="gras" c={C.vert}>+ {francs(l.gain)}</T></View>)}
      {!g.livraisons.length && <T c={C.gris}>Vos livraisons s’afficheront ici.</T>}
    </View></Ecran>
  );
}
