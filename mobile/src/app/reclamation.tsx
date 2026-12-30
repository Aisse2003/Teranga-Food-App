import { Redirect, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { api, useDonnees } from '@/api';
import { useEtat } from '@/etat';
import { francs, jour } from '@/format';
import { choisirPhoto } from '@/photo';
import { C } from '@/theme';
import { Bouton, Champ, Ecran, Lien, Note, Pastilles, s, T } from '@/ui';

const MOTIFS = ['Commande incomplète', 'Commande non reçue', 'Retard', 'Paiement ou remboursement', 'Réservation', 'Autre'];
export default function Reclamation() {
  const { commande } = useLocalSearchParams<{ commande?: string }>(), { utilisateur } = useEtat(), [motif, setMotif] = useState<string | null>(null), [message, setMessage] = useState(''), [image, setImage] = useState<string | null>(null), [info, setInfo] = useState<{ t: string; ok: boolean } | null>(null), [occupe, setOccupe] = useState(false);
  const liste = useDonnees<{ id: number; motif: string; statut: string; decision: string | null; montant: number; creeLe: string; numero: string | null }[]>(utilisateur && '/reclamations');
  if (!utilisateur) return <Redirect href="/connexion?retour=/reclamation" />;
  async function envoyer() {
    setOccupe(true); setInfo(null);
    try { const r = await api('POST', '/reclamations', { motif: motif!, message, ...(image && { image }), ...(commande && { commandeId: Number(commande) }) }); setInfo({ t: `Réclamation n° ${r.id} enregistrée.`, ok: true }); setMessage(''); setMotif(null); setImage(null); liste.recharger(); } catch (e: any) { setInfo({ t: e.message, ok: false }); } finally { setOccupe(false); }
  }
  return (
    <Ecran titre="Aide et réclamations" bas={<Bouton titre="Envoyer" inactif={!motif || message.trim().length < 5} occupe={occupe} onPress={envoyer} />}>
      <View style={{ gap: 16 }}><T g="titre2">{commande ? 'Un problème avec cette commande ?' : 'Comment pouvons-nous vous aider ?'}</T><Pastilles choix={MOTIFS} valeur={motif} changer={setMotif} /><Champ titre="Expliquez le problème" value={message} onChangeText={setMessage} multiline maxLength={1000} /><Lien titre={image ? 'Photo ajoutée. Changer la photo' : 'Ajouter une photo (facultatif)'} onPress={() => choisirPhoto().then((i) => i && setImage(i)).catch((e) => setInfo({ t: e.message, ok: false }))} />{info && <Note ton={info.ok ? 'info' : 'erreur'}>{info.t}</Note>}
        {!!liste.donnees?.length && <View><T g="titre2">Mes réclamations</T>{liste.donnees.map((r) => <View key={r.id} style={[s.separe, { paddingVertical: 10 }]}><T g="gras">N° {r.id}, {r.motif}</T><T c={C.gris}>{r.statut}, {jour(r.creeLe)}{r.numero ? `, ${r.numero}` : ''}</T>{!!r.decision && <T>{r.decision}{r.montant ? ` ${francs(r.montant)} remboursés.` : ''}</T>}</View>)}</View>}</View>
    </Ecran>
  );
}
