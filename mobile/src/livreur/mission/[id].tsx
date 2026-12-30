import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, View } from 'react-native';
import { api, useDonnees } from '@/api';
import { francs, heure } from '@/format';
import type { Missions } from '@/session-livreur';
import { choisirPhoto } from '@/photo';
import { Carte } from '@/Carte';
import type { PointCarte } from '@/carte-types';
import { useMaPosition } from '@/position';
import { Scanner } from '@/Scanner';
import { C } from '@/theme';
import { Attente, Bouton, Case, Champ, Ecran, Icone, Lien, Note, Pastilles, s, T } from '@/ui';

const MOTIFS = ['Client absent ou injoignable', 'Adresse introuvable', 'Client refuse la commande', 'Client ne peut pas payer', 'Accident ou panne'];
export default function PageMission() {
  const { id } = useLocalSearchParams<{ id: string }>(), { donnees, erreur, recharger, remplacer } = useDonnees<Missions>('/pro/livreur/missions', { intervalle: 5000 });
  const ici = useMaPosition(), [coches, setCoches] = useState<number[]>([]), [code, setCode] = useState(''), [especes, setEspeces] = useState(false), [echec, setEchec] = useState(false), [scan, setScan] = useState(false), [image, setImage] = useState<string | null>(null), [motif, setMotif] = useState<string | null>(null), [detail, setDetail] = useState(''), [message, setMessage] = useState(''), [occupe, setOccupe] = useState(false), [gagne, setGagne] = useState<number | null>(null);
  const m = donnees?.miennes.find((x) => x.id === Number(id));
  if (gagne != null) return <Ecran bas={<Bouton titre="Retour aux missions" onPress={() => router.dismissTo('/')} />}><View style={{ gap: 14, paddingTop: 60 }}><View style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: gagne ? C.vert : C.orangeClair, alignItems: 'center', justifyContent: 'center' }}><Icone nom={gagne ? 'coche' : 'aide'} couleur={gagne ? C.blanc : C.bordeaux} taille={42} /></View><T g="titre1">{gagne ? `Livraison terminée, + ${francs(gagne)}` : 'Signalement envoyé'}</T><T>{gagne ? 'Merci. Le client a reçu son repas.' : 'L’assistance Teranga Food prend le relais. Gardez le repas en attendant sa réponse.'}</T></View></Ecran>;
  if (!m) return <Ecran titre="Mission" repli="/">{donnees ? <T>Cette mission n’est plus en cours.</T> : <Attente erreur={erreur} reessayer={recharger} />}</Ecran>;
  async function agir(action: string, corps?: object) { setMessage(''); setOccupe(true); try { const r = await api<Missions>('POST', `/pro/livreur/missions/${id}/${action}`, corps); if (action === 'livrer') setGagne(m!.gain); if (action === 'echec') setGagne(0); remplacer(r); } catch (e: any) { setMessage(e.message); setCode(''); } finally { setOccupe(false); } }
  const route = m.statut === 'en_livraison', cash = m.moyenPaiement === 'Espèces', liste = [...m.lignes.map((l) => `${l.quantite} ${l.nom}${l.options ? `, ${l.options.toLowerCase()}` : ''}`), 'Sac fermé et propre'], tout = coches.length === liste.length;
  const points: PointCarte[] = [{ id: 'restaurant', latitude: m.latitude, longitude: m.longitude, genre: 'restaurant', titre: m.restaurant }];
  if (route && m.latitudeClient != null) points.push({ id: 'client', latitude: m.latitudeClient, longitude: m.longitudeClient!, genre: 'client', titre: m.client });
  if (ici) points.push({ id: 'livreur', ...ici, genre: 'livreur', titre: 'Vous' });
  const itineraire = () => Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(route ? (m!.latitudeClient != null ? `${m!.latitudeClient},${m!.longitudeClient}` : `${m!.adresse}, Dakar`) : `${m!.latitude},${m!.longitude}`)}`);
  const prendre = () => choisirPhoto(true).then((i) => i && setImage(i)).catch((e) => setMessage(e.message));
  function lu(texte: string) {
    const [marque, numero, valeur] = texte.split(':'); setScan(false);
    if (marque !== 'TERANGAFOOD' || numero !== m!.numero || !/^\d{4}$/.test(valeur ?? '')) return setMessage('Ce QR code ne correspond pas à cette commande.');
    setImage(null); setCode(valeur);
  }
  if (scan) return <Ecran titre="Scanner le QR code" bas={<Bouton clair titre="Entrer le code à la main" onPress={() => setScan(false)} />}><Scanner lu={lu} /><T style={{ marginTop: 14 }}>Le client trouve son QR code sur le suivi de sa commande.</T></Ecran>;
  const alerte = !!message && <Note ton="erreur">{message}</Note>;
  if (echec) return (
    <Ecran titre="Livraison impossible" repli="/" bas={<><Bouton titre="Envoyer le signalement" occupe={occupe} inactif={!motif} onPress={() => agir('echec', { motif, detail, ...(image && { image }) })} /><Bouton clair titre="Revenir à la livraison" onPress={() => setEchec(false)} /></>}><View style={{ gap: 14 }}><T g="aide">Commande {m.numero}, {m.client}</T>{MOTIFS.map((x) => <Case key={x} rond coche={motif === x} changer={() => setMotif(x)}>{x}</Case>)}<Champ titre="Précisions (facultatif)" multiline value={detail} onChangeText={setDetail} maxLength={500} /><Lien titre={image ? 'Photo du lieu ajoutée. Changer' : 'Ajouter une photo du lieu'} onPress={prendre} /><Note>L’assistance vous dira quoi faire du repas.</Note>{alerte}</View></Ecran>
  );
  return (
    <Ecran titre={route ? 'Livrer au client' : 'Récupérer la commande'} repli="/" bas={route ? <Bouton titre={`Terminer, + ${francs(m.gain)}`} occupe={occupe} inactif={(code.length !== 4 && !image) || (cash && !especes)} onPress={() => agir('livrer', { ...(image ? { image } : { code }), especesRecues: especes })} /> : <Bouton titre={m.statut === 'prete' ? 'Commande récupérée' : 'Repas en préparation'} occupe={occupe} inactif={m.statut !== 'prete' || !tout} onPress={() => agir('recuperer')} />}>
      <View style={{ gap: 16 }}>
        <T g="aide">Commande {m.numero}, à livrer vers {heure(m.arriveePrevue)}</T>
        {route ? <View style={{ gap: 4 }}><T g="titre1">{m.client}</T><T style={{ fontSize: 17, lineHeight: 24 }}>{m.adresse}</T></View> : <View style={{ gap: 4 }}><T g="titre1">{m.restaurant}</T><T style={{ fontSize: 17 }}>{m.adresseRestaurant}</T></View>}
        <View style={{ height: 250, borderRadius: 20, overflow: 'hidden' }}><Carte etiquette="Carte de la mission" points={points} /></View>
        {route && m.latitudeClient == null && <T g="aide">Ce client n’a pas placé son adresse sur la carte. Suivez le repère écrit.</T>}
        <Bouton clair titre="Guidage dans Google Maps" onPress={itineraire} />
        {route ? <>
          <View style={[s.ligne, { justifyContent: 'space-between', borderRadius: 18, backgroundColor: cash ? C.bordeaux : C.sable, padding: 18 }]}><T c={cash ? C.blanc : C.texte}>{cash ? 'À encaisser' : 'Déjà payé'}</T><T g="titre" c={cash ? '#FFC27A' : C.texte}>{cash ? francs(m.total) : m.moyenPaiement}</T></View>
          <Champ titre={`Code donné par ${m.client}`} value={code} onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 4))} keyboardType="number-pad" maxLength={4} style={{ height: 68, fontSize: 32, letterSpacing: 12, textAlign: 'center' }} />
          <View style={[s.ligne, { gap: 10 }]}><Bouton clair titre="Scanner le QR code" onPress={() => { setMessage(''); setScan(true); }} style={{ flex: 1 }} />{!cash && <Bouton clair titre={image ? 'Photo ajoutée' : 'Photo'} onPress={prendre} style={{ flex: 1 }} />}</View>
          {!cash && <T g="aide">{image ? 'Cette photo remplacera le code du client.' : 'Client absent ? Prenez en photo le repas remis à l’accueil ou au gardien.'}</T>}
          {cash && <Case coche={especes} changer={() => setEspeces(!especes)}>{`J’ai reçu ${francs(m.total)} en espèces`}</Case>}
        </> : <>
          <View style={{ borderRadius: 18, backgroundColor: C.bordeaux, padding: 18 }}><T c={C.blanc}>Numéro à donner au restaurant</T><T g="titre1" c="#FFC27A">{m.numero}</T></View>
          <View><T g="titre2">Vérifiez avant de partir</T>{liste.map((x, i) => <Case key={i} coche={coches.includes(i)} changer={() => setCoches((c) => (c.includes(i) ? c.filter((n) => n !== i) : [...c, i]))}>{x}</Case>)}</View>
          <T g="aide">{m.statut !== 'prete' ? 'Le restaurant prépare encore. Le bouton s’activera quand ce sera prêt.' : tout ? 'Tout est vérifié.' : `Cochez les ${liste.length} points pour partir.`}</T>
        </>}
        {alerte}
        {route && <Lien titre="Livraison impossible" onPress={() => { setImage(null); setEchec(true); }} />}
      </View>
    </Ecran>
  );
}
