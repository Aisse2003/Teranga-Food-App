import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, View } from 'react-native';
import { api, useDonnees } from '@/api';
import { QR } from '@/QR';
import { francs, heure, jour, majuscule, PAIEMENTS } from '@/format';
import { C } from '@/theme';
import type { Reservation } from '@/types';
import { Attente, Bouton, Ecran, Montant, Note, T, useConfirmer } from '@/ui';

export default function PageReservation() {
  const { id } = useLocalSearchParams<{ id: string }>(), confirmer = useConfirmer(), [message, setMessage] = useState('');
  const { donnees: v, erreur, recharger, remplacer } = useDonnees<Reservation>(`/reservations/${id}`, { intervalle: 4000, arret: (d) => d.statut !== 'demandee' });
  if (!v) return <Ecran titre="Réservation" repli="/commandes"><Attente erreur={erreur} reessayer={recharger} /></Ecran>;
  const active = ['demandee', 'proposee', 'confirmee'].includes(v.statut), future = new Date(v.prevueLe).getTime() > Date.now();
  async function accepter() { try { remplacer(await api('POST', `/reservations/${id}/accepter`)); } catch (e: any) { setMessage(e.message); recharger(); } }
  async function annuler() {
    const rend = v!.statut !== 'confirmee' || new Date(v!.prevueLe).getTime() - Date.now() >= (v!.annulationHeures ?? 0) * 3_600_000;
    if (!(await confirmer({ titre: 'Annuler la réservation ?', texte: !v!.avance ? 'Le restaurant sera prévenu.' : rend ? `Votre avance de ${francs(v!.avance)} sera remboursée.` : `L’avance de ${francs(v!.avance)} ne sera pas remboursée : il reste moins de ${v!.annulationHeures} h.`, oui: 'Annuler la réservation', non: 'Garder ma table' }))) return;
    try { remplacer(await api('POST', `/reservations/${id}/annuler`)); } catch (e: any) { setMessage(e.message); }
  }
  return (
    <Ecran titre={`Réservation ${v.numero}`} repli="/commandes" bas={active && future ? <><Bouton titre="Voir l’itinéraire" onPress={() => Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${v.latitude},${v.longitude}`)} /><Bouton clair titre={v.statut === 'proposee' ? 'Refuser et annuler' : 'Annuler la réservation'} onPress={annuler} /></> : undefined}>
      <T g="titre1">{v.statut === 'confirmee' ? 'Votre table est confirmée' : v.statut === 'demandee' ? 'Demande envoyée au restaurant' : v.statut === 'proposee' ? 'Le restaurant propose un autre horaire' : v.statut === 'refusee' ? 'Le restaurant ne peut pas vous recevoir' : v.statut === 'honoree' ? 'Merci de votre visite' : v.statut === 'absente' ? 'Le restaurant a noté votre absence' : 'Réservation annulée'}</T>
      {v.proposition && <View style={{ gap: 12, marginTop: 14, borderRadius: 20, backgroundColor: C.sable, padding: 18 }}><T>Votre demande : {jour(v.prevueLe)}, {heure(v.prevueLe)}</T><T g="titre" c={C.bordeaux}>{majuscule(jour(v.proposition))}, {heure(v.proposition)}</T><Bouton titre="Accepter cet horaire" onPress={accepter} /></View>}
      {active && v.statut !== 'proposee' && <T c={C.texte2} style={{ marginTop: 6 }}>{v.statut === 'confirmee' ? 'Présentez ce code à votre arrivée.' : 'La réponse s’affichera ici.'}</T>}
      {v.statut === 'confirmee' && <View style={{ marginTop: 18, borderRadius: 24, backgroundColor: C.orange, padding: 22, alignItems: 'center' }}><View style={{ backgroundColor: C.blanc, borderRadius: 18, padding: 18 }}><QR texte={`TERANGAFOOD:${v.numero}`} taille={172} /></View></View>}
      <View style={{ gap: 10, marginTop: 20 }}><Montant titre="Restaurant" valeur={v.restaurant} /><Montant titre="Date" valeur={`${majuscule(jour(v.prevueLe))}, ${heure(v.prevueLe)}`} /><Montant titre="Table" valeur={`${v.personnes} pers., ${v.espace.toLowerCase()}`} />{!!v.avance && <Montant titre={`Avance, ${v.moyenPaiement}`} valeur={`${francs(v.avance)}, ${v.aRembourser ? 'à rembourser' : PAIEMENTS[v.statutPaiement].toLowerCase()}`} />}</View>
      <View style={{ gap: 12, marginTop: 18 }}>{active && !!v.avance && v.annulationHeures != null && <Note>{`Annulation remboursée jusqu’à ${v.annulationHeures} h avant.`}</Note>}{!!message && <Note ton="erreur">{message}</Note>}</View>
    </Ecran>
  );
}
