import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { api, useDonnees } from '@/api';
import { Documents } from '@/dossier-livreur';
import { francs, heure, km, STATUTS } from '@/format';
import { usePermissionPosition } from '@/position';
import type { Livreur, Mission, Missions } from '@/session-livreur';
import { C, P } from '@/theme';
import { Attente, Bouton, Ecran, Icone, Note, s, T, Vignette } from '@/ui';

const Chiffre = ({ valeur, titre }: { valeur: string; titre: string }) => <View style={{ flex: 1, borderRadius: 16, backgroundColor: C.sable, padding: 14 }}><T g="titre">{valeur}</T><T g="aide" c={C.texte2}>{titre}</T></View>;
export default function Accueil() {
  const { donnees: moi, erreur, recharger, remplacer } = useDonnees<Livreur>('/pro/livreur/moi', { intervalle: 15000 });
  const m = useDonnees<Missions>(moi?.statut === 'valide' ? '/pro/livreur/missions' : null, { intervalle: 4000 }), [message, setMessage] = useState(''), [occupe, setOccupe] = useState(false), partage = usePermissionPosition();
  if (!moi) return <Ecran onglet><Attente erreur={erreur} reessayer={recharger} /></Ecran>;
  if (moi.statut !== 'valide') return (
    <Ecran onglet><View style={{ gap: 14 }}>
      <T g="titre1">{moi.statut === 'refuse' ? 'Votre dossier n’a pas été accepté' : moi.documents.every((d) => d.fourni) && moi.statut === 'en_attente' ? 'Votre dossier est en validation' : 'Complétez votre dossier'}</T>
      {moi.message ? <Note ton={moi.statut === 'refuse' ? 'erreur' : 'info'}>{moi.message}</Note> : <T>Vous pourrez livrer dès que Teranga Food aura validé votre dossier.</T>}
      {moi.statut !== 'refuse' && <Documents moi={moi} changer={remplacer} />}
    </View></Ecran>
  );
  const agir = async (action: () => Promise<void>) => { setMessage(''); setOccupe(true); try { await action(); } catch (e: any) { setMessage(e.message); m.recharger(); } finally { setOccupe(false); } };
  const basculer = () => agir(async () => { remplacer(await api('POST', '/pro/livreur/disponible', { disponible: !moi.disponible })); m.recharger(); });
  const accepter = (x: Mission) => agir(async () => { m.remplacer(await api('POST', `/pro/livreur/missions/${x.id}/accepter`)); router.push(`/mission/${x.id}`); });
  const annonce = moi.annonces[0], { miennes = [], disponibles = [] } = m.donnees ?? {}, bloque = moi.especes >= moi.plafond;
  return (
    <Ecran onglet><View style={{ gap: 16 }}>
      <T g="titre1">Bonjour {moi.nom.split(' ')[0]}</T>
      <Pressable accessibilityRole="switch" accessibilityState={{ checked: moi.disponible }} disabled={occupe} onPress={basculer} style={[s.ligne, { gap: 14, borderRadius: 20, padding: 18, backgroundColor: moi.disponible ? C.vert : C.bordeaux }]}>
        <View style={{ flex: 1 }}><T g="titre" c={C.blanc}>{moi.disponible ? 'Vous êtes disponible' : 'Vous êtes hors ligne'}</T><T c={C.blanc}>{moi.disponible ? 'Appuyez pour faire une pause' : 'Appuyez pour recevoir des missions'}</T></View>
        <View style={{ width: 56, height: 32, borderRadius: 16, padding: 4, backgroundColor: 'rgba(255,255,255,.35)', alignItems: moi.disponible ? 'flex-end' : 'flex-start' }}><View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: C.blanc }} /></View>
      </Pressable>
      {!!message && <Note ton="erreur">{message}</Note>}
      {moi.disponible && !moi.enService && <Note><T c={C.bordeauxFonce}>Vous êtes en dehors de vos horaires : aucune mission ne vous est proposée.</T></Note>}
      {moi.disponible && !partage.accorde && <View style={{ gap: 10, borderRadius: 18, backgroundColor: C.sable, padding: 16 }}><T g="gras">Partagez votre position</T><T>Le client vous suit pendant la livraison seulement.</T><Bouton clair style={{ backgroundColor: C.blanc }} titre="Activer" onPress={partage.demander} />{!!partage.message && <T g="aide">{partage.message}</T>}</View>}
      {annonce && <Note><T g="gras" c={C.bordeauxFonce}>{annonce.titre}</T><T c={C.bordeauxFonce}>{annonce.message}</T></Note>}
      {!!miennes.length && <T g="titre2">Missions en cours</T>}
      {miennes.map((x) => <Pressable key={x.id} accessibilityRole="link" onPress={() => router.push(`/mission/${x.id}`)} style={[s.ligne, { gap: 14, borderRadius: 18, borderWidth: 2, borderColor: C.orange, padding: 14 }]}><Vignette nom={x.illustration} taille={60} /><View style={{ flex: 1 }}><T g="gras">{x.restaurant}</T><T g="aide">{x.numero}, vers {x.commune}</T><T c={C.bordeaux} style={{ fontFamily: P.gras }}>{STATUTS[x.statut]}</T></View><Icone nom="suite" /></Pressable>)}
      {moi.disponible && <>
        <T g="titre2">{disponibles.length ? 'Missions proposées' : 'Aucune mission pour le moment'}</T>
        {!disponibles.length && <T c={C.gris}>{miennes.length >= 2 ? 'Terminez une mission pour en recevoir une autre.' : 'Cet écran se met à jour tout seul. Gardez-le ouvert.'}</T>}
        {disponibles.map((x) => (
          <View key={x.id} style={{ borderRadius: 20, borderWidth: 1, borderColor: C.bord, padding: 16, gap: 12 }}>
            <View style={[s.ligne, { justifyContent: 'space-between' }]}><T g="titre1" c={C.bordeaux}>{francs(x.gain)}</T><T g="aide">{x.statut === 'prete' ? 'Repas prêt' : `À livrer vers ${heure(x.arriveePrevue)}`}</T></View>
            <View style={[s.ligne, { gap: 12 }]}><Icone nom="sac" /><View style={{ flex: 1 }}><T g="gras">{x.restaurant}</T><T g="aide">{x.adresseRestaurant}{x.distance != null ? `, à ${km(x.distance)}` : ''}</T></View></View>
            <View style={[s.ligne, { gap: 12 }]}><Icone nom="repere" /><View style={{ flex: 1 }}><T g="gras">{x.commune}</T><T g="aide">{x.renfort ? 'Renfort hors de vos zones' : 'Adresse exacte après acceptation'}</T></View></View>
            <T>{x.articles} article{x.articles > 1 ? 's' : ''}. {x.moyenPaiement === 'Espèces' ? `${francs(x.total)} à encaisser en espèces.` : 'Déjà payé.'}</T>
            <View style={[s.ligne, { gap: 10 }]}><Bouton titre="Accepter" occupe={occupe} onPress={() => accepter(x)} style={{ flex: 2 }} /><Bouton clair titre="Refuser" inactif={occupe} onPress={() => agir(async () => m.remplacer(await api('POST', `/pro/livreur/missions/${x.id}/refuser`)))} style={{ flex: 1 }} /></View>
          </View>
        ))}
      </>}
      <T g="titre2">Aujourd’hui</T>
      <View style={[s.ligne, { gap: 10 }]}><Chiffre valeur={String(moi.jour.livraisons)} titre={moi.jour.livraisons > 1 ? 'livraisons' : 'livraison'} /><Chiffre valeur={francs(moi.jour.gains)} titre="de gains" /></View>
      {moi.especes > 0 && <Pressable accessibilityRole="link" onPress={() => router.navigate('/gains')}><Note ton={bloque ? 'erreur' : 'info'}><T g="gras" c={C.bordeauxFonce}>{francs(moi.especes)} à reverser</T><T c={C.bordeauxFonce}>{bloque ? 'Plafond atteint : reversez pour recevoir des missions en espèces.' : 'Espèces encaissées chez les clients.'}</T></Note></Pressable>}
    </View></Ecran>
  );
}
