import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { api, useDonnees } from '@/api';
import { useEtat } from '@/etat';
import { cleUnique, francs, heure, jourCourt } from '@/format';
import { allerPayer, ChoixMoyen, estAPayer, useModePaiement, usePaiement } from '@/operateurs';
import { C } from '@/theme';
import type { FicheRestaurant, Reservation } from '@/types';
import { Attente, Bouton, Champ, Ecran, Note, Pastilles, Quantite, s, T } from '@/ui';

export default function Reserver() {
  const { id } = useLocalSearchParams<{ id: string }>(), { utilisateur } = useEtat(), payer = usePaiement(), mode = useModePaiement(), [jours] = useState(() => Array.from({ length: 14 }, (_, i) => new Date(Date.now() + i * 86_400_000).toISOString().slice(0, 10)));
  const [j, setJ] = useState(jours[0]), [h, setH] = useState<string | null>(null), [n, setN] = useState(2), [espace, setEspace] = useState('Salle'), [demande, setDemande] = useState(''), [moyen, setMoyen] = useState('Wave'), [erreur, setErreur] = useState(''), [occupe, setOccupe] = useState(false), envoi = useRef({ contenu: '', cle: '' });
  const r = useDonnees<FicheRestaurant>(`/restaurants/${id}`), c = useDonnees<string[]>(`/restaurants/${id}/creneaux?pour=reservation&jour=${j}`);
  if (!utilisateur) return <Redirect href={`/connexion?retour=/reserver/${id}`} />;
  if (!r.donnees) return <Ecran titre="Réserver une table"><Attente erreur={r.erreur} reessayer={r.recharger} /></Ecran>;
  const avance = r.donnees.avanceReservation;
  async function reserver() {
    if (!h) return setErreur('Choisissez une heure.');
    const corps = { restaurantId: Number(id), prevueLe: h, personnes: n, espace, demande, ...(avance && { moyenPaiement: moyen }) }, contenu = JSON.stringify(corps);
    if (envoi.current.contenu !== contenu) envoi.current = { contenu, cle: cleUnique() };
    setErreur('');
    if (avance && mode === 'simule' && !(await payer({ moyen, montant: avance, telephone: utilisateur!.telephone }))) return setErreur(`Paiement ${moyen} non validé. Votre demande n’est pas envoyée : réessayez ou changez de moyen de paiement.`);
    setOccupe(true);
    try { const v = await api<Reservation | { paiement: { reference: string; adresse: string | null } }>('POST', '/reservations', { ...corps, cle: envoi.current.cle }); if (estAPayer(v)) { setOccupe(false); return allerPayer(v.paiement); } router.replace(`/reservation/${v.id}`); } catch (e: any) { setErreur(e.message); setOccupe(false); c.recharger(); }
  }
  const titre = (t: string) => <T g="titre2" style={{ marginTop: 20, marginBottom: 10 }}>{t}</T>;
  return (
    <Ecran titre="Réserver une table" repli={`/restaurant/${id}`} bas={<Bouton titre={avance ? `Payer l’avance de ${francs(avance)}` : 'Demander cette table'} occupe={occupe || !mode} inactif={!!avance && mode === 'especes'} onPress={reserver} />}>
      <T c={C.gris}>{r.donnees.nom}, {r.donnees.adresse}</T>{titre('Jour')}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20, flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }}>{jours.map((x) => { const d = jourCourt(x), on = x === j; return <Pressable key={x} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${d.nom} ${d.numero}`} onPress={() => { setJ(x); setH(null); }} style={{ width: 62, height: 66, borderRadius: 16, borderWidth: 1.5, borderColor: on ? C.bordeaux : C.bord, backgroundColor: on ? C.bordeaux : C.blanc, alignItems: 'center', justifyContent: 'center' }}><T g="aide" c={on ? C.blanc : C.texte}>{d.nom}</T><T g="gras" c={on ? C.blanc : C.texte} style={{ fontSize: 19 }}>{d.numero}</T></Pressable>; })}</ScrollView>
      {titre('Heure')}{!c.donnees ? <Attente erreur={c.erreur} reessayer={c.recharger} /> : c.donnees.length ? <View style={{ marginHorizontal: -20 }}><Pastilles defiler choix={c.donnees.map((x) => ({ valeur: x, titre: heure(x) }))} valeur={h} changer={setH} /></View> : <T>Aucun créneau ce jour. Essayez un autre jour.</T>}
      <View style={[s.ligne, { justifyContent: 'space-between', marginTop: 20 }]}><T g="titre2">Personnes</T><Quantite n={n} min={1} changer={(x) => setN(Math.min(30, x))} quoi="personne" /></View>
      {titre('Espace')}<Pastilles choix={['Salle', 'Terrasse', 'Familial', 'VIP']} valeur={espace} changer={setEspace} />
      <View style={{ marginTop: 18 }}><Champ titre="Demande particulière" value={demande} onChangeText={setDemande} maxLength={300} placeholder="Anniversaire, chaise bébé…" /></View>
      {!!avance && <>{titre('Avance')}<View style={{ gap: 12 }}><Note>{`Ce restaurant demande ${francs(avance)}, déduits de l’addition. ${mode === 'simule' ? 'Version de démonstration : rien n’est débité.' : mode === 'especes' ? 'Le paiement en ligne n’est pas encore disponible : contactez le restaurant pour réserver.' : 'Vous payez sur la page sécurisée de DEXPAY.'}`}</Note>{mode !== 'especes' && <ChoixMoyen sans="Espèces" valeur={moyen} changer={setMoyen} />}</View></>}
      {!!erreur && <View style={{ marginTop: 14 }}><Note ton="erreur">{erreur}</Note></View>}
    </Ecran>
  );
}
