import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { api, useDonnees } from '@/api';
import { QR } from '@/QR';
import { Carte } from '@/Carte';
import type { PointCarte } from '@/carte-types';
import { useEtat } from '@/etat';
import { francs, heure, jour, km, STATUTS } from '@/format';
import { C, P } from '@/theme';
import type { Commande, FicheRestaurant } from '@/types';
import { anime, Attente, Bouton, Ecran, Icone, Lien, Note, s, T, useConfirmer, Vignette } from '@/ui';

const ETAPES = { livraison: ['en_attente', 'confirmee', 'en_preparation', 'prete', 'recuperee', 'en_livraison', 'livree'], retrait: ['en_attente', 'confirmee', 'en_preparation', 'prete', 'remise'] };

export default function Suivi() {
  const { id } = useLocalSearchParams<{ id: string }>(), { setPanier } = useEtat(), confirmer = useConfirmer(), [message, setMessage] = useState('');
  const { donnees: c, erreur, recharger, remplacer } = useDonnees<Commande>(`/commandes/${id}`, { intervalle: 4000, arret: (d) => d.fini });
  if (!c) return <Ecran titre="Commande" repli="/commandes"><Attente erreur={erreur} reessayer={recharger} /></Ecran>;
  const etapes = ETAPES[c.mode], rang = etapes.indexOf(c.statut), reussie = ['livree', 'remise'].includes(c.statut), arretee = c.fini && !reussie;
  const points: PointCarte[] = [{ id: 'restaurant', latitude: c.latitudeRestaurant, longitude: c.longitudeRestaurant, genre: 'restaurant', titre: c.restaurant }];
  if (c.latitude != null) points.push({ id: 'client', latitude: c.latitude, longitude: c.longitude!, genre: 'client', titre: 'Chez vous' });
  if (c.suivi) points.push({ id: 'livreur', latitude: c.suivi.latitude, longitude: c.suivi.longitude, genre: 'livreur', titre: c.livreur ?? 'Livreur' });
  async function annuler() {
    if (!(await confirmer({ titre: 'Annuler la commande ?', texte: c!.statutPaiement === 'paye' ? 'Vous serez remboursé en totalité.' : 'Rien ne vous sera demandé.', oui: 'Annuler la commande', non: 'Garder la commande' }))) return;
    try { remplacer(await api('POST', `/commandes/${id}/annuler`)); } catch (e: any) { setMessage(e.message); recharger(); }
  }
  async function repondre(accepter: boolean) { setMessage(''); try { remplacer(await api('POST', `/commandes/${id}/remplacement`, { remplacementId: c!.remplacement!.id, accepter })); } catch (e: any) { setMessage(e.message); recharger(); } }
  async function recommander() {
    setMessage('');
    try {
      const r = await api<FicheRestaurant>('GET', `/restaurants/${c!.restaurantId}`);
      const lignes = c!.lignes.flatMap((l) => { const p = r.plats.find((x) => x.id === l.platId); if (!p?.disponible || !l.optionIds.every((o) => p.options.some((x) => x.id === o))) return []; return [{ cle: `${l.platId}|${l.optionIds}|${l.remarque}`, platId: l.platId, nom: l.nom, illustration: p.illustration, options: l.options, optionIds: l.optionIds, remarque: l.remarque, quantite: l.quantite }]; });
      if (!lignes.length) return setMessage('Ces plats ne sont plus disponibles.');
      if (lignes.length < c!.lignes.length && !(await confirmer({ titre: 'Un plat manque', texte: 'Certains plats de cette commande ne sont plus disponibles. Ajouter les autres ?', oui: 'Ajouter les autres' }))) return;
      setPanier(() => ({ restaurantId: r.id, restaurant: r.nom, mode: c!.mode, codePromo: '', lignes })); router.push('/panier');
    } catch (e: any) { setMessage(e.message); }
  }
  const bas = arretee ? <><Bouton titre="Voir les restaurants ouverts" onPress={() => router.navigate('/')} /><Bouton clair titre="Contacter l’assistance" onPress={() => router.push(`/reclamation?commande=${id}`)} /></>
    : reussie ? <>{!c.avisDonne && <Bouton titre="Donner mon avis" onPress={() => router.push(`/avis/${id}`)} />}<Bouton clair titre="Commander à nouveau" onPress={recommander} /></> : undefined;
  return (
    <Ecran titre={`Commande ${c.numero}`} repli="/commandes" bas={bas}>
      {arretee ? (
        <View style={{ gap: 14 }}>
          <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: '#F3DCD6', alignItems: 'center', justifyContent: 'center' }}><Icone nom="croix" taille={34} /></View>
          <T g="titre1">{c.statut === 'refusee' ? 'Le restaurant ne peut pas préparer votre commande' : c.statut === 'annulee' ? 'Commande annulée' : 'La livraison n’a pas abouti'}</T>
          {!!c.motif && <T style={{ fontSize: 17 }} c={C.texte2}>Motif : {c.motif.charAt(0).toLowerCase() + c.motif.slice(1)}.</T>}
          <Note><T g="gras" c={C.bordeauxFonce}>{c.aRembourser ? `${francs(c.aRembourser)} vous seront remboursés sur ${c.moyenPaiement}` : c.statutPaiement === 'rembourse' ? `${francs(c.total + c.remboursePartiel)} remboursés sur ${c.moyenPaiement}` : c.statutPaiement === 'paye' ? 'Notre assistance étudie votre remboursement' : 'Vous n’avez rien à payer'}</T>{c.statutPaiement === 'paye' && <T c={C.bordeauxFonce} style={{ marginTop: 4 }}>{`Vous avez payé ${francs(c.total)}. La réponse s’affichera dans Aide et réclamations.`}</T>}{c.statutPaiement === 'rembourse' && <T c={C.bordeauxFonce} style={{ marginTop: 4 }}>Le délai dépend de votre prestataire de paiement.</T>}</Note>
        </View>
      ) : <>
        {c.remplacement && <View style={{ borderRadius: 20, borderWidth: 2, borderColor: C.orange, padding: 16, gap: 12, marginBottom: 16 }}>
          <T g="titre">{c.remplacement.ancien} n’est plus disponible</T>
          <View style={[s.ligne, { gap: 14 }]}><Vignette nom={c.remplacement.illustration} taille={72} /><View style={{ flex: 1 }}><T>Le restaurant propose à la place</T><T g="gras">{c.remplacement.quantite} × {c.remplacement.nom}</T><T c={C.bordeaux} style={{ fontFamily: P.gras }}>{francs(Math.min(c.remplacement.prix, c.remplacement.ancienPrix) * c.remplacement.quantite)}</T></View></View>
          <Bouton titre="Accepter ce plat" onPress={() => repondre(true)} /><Bouton clair titre={c.lignes.length > 1 ? 'Refuser et retirer le plat' : 'Refuser et annuler la commande'} onPress={() => repondre(false)} />
          <T g="aide">Vous ne payez jamais plus que le plat commandé.{c.statutPaiement === 'paye' ? ' La différence vous est remboursée.' : ''}</T></View>}
        {c.mode === 'livraison' && !reussie && <View style={{ marginBottom: 16, gap: 6 }}><View style={{ height: 250, borderRadius: 20, overflow: 'hidden' }}><Carte etiquette="Carte de la livraison" points={points} /></View>{c.latitude == null && <T g="aide">Placez votre adresse sur la carte la prochaine fois, le livreur vous trouvera plus vite.</T>}</View>}
        <T c={C.gris}>{c.restaurant}</T>
        <T g="titre1">{reussie ? 'Bon appétit !' : c.creneau ? `Prévue ${jour(c.creneau)} vers ${heure(c.creneau)}` : `${c.mode === 'livraison' ? 'Arrivée' : 'Prête'} vers ${heure(c.arriveePrevue)}`}</T>
        <View style={{ gap: 12, marginTop: 16 }}>{etapes.map((e, i) => { const ev = c.evenements.find((x) => x.statut === e), passe = i < rang || reussie, ici = i === rang && !reussie; return <View key={e} style={[s.ligne, { gap: 12 }]}><View {...anime(ici ? 'pouls' : '')} style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center', backgroundColor: passe ? C.bordeaux : ici ? C.orange : C.blanc, borderColor: passe ? C.bordeaux : ici ? C.orange : C.bord }}>{passe && <View {...anime('coche')}><Icone nom="coche" couleur={C.blanc} taille={14} /></View>}</View><T style={{ flex: 1, fontFamily: ici ? P.gras : P.normal }} c={passe || ici ? C.texte : C.gris}>{STATUTS[e]}</T>{ev && <T g="aide">{heure(ev.survenuLe)}</T>}</View>; })}</View>
        {!reussie && <View style={[s.ligne, { marginTop: 18, borderRadius: 18, backgroundColor: C.bordeaux, padding: 16, gap: 14 }]}><T c={C.blanc} style={{ flex: 1 }}>{c.mode === 'livraison' ? 'Donnez ce code au livreur, une fois le repas reçu' : 'Donnez ce code au restaurant pour retirer votre repas'}</T><T c="#FFC27A" style={{ fontFamily: P.titre, fontSize: 30, lineHeight: 36, letterSpacing: 4 }}>{c.codeRemise}</T></View>}
        {!!c.livreur && !reussie && <View style={[s.ligne, { gap: 12, marginTop: 16 }]}><View style={[s.rond, { backgroundColor: C.orangeClair }]}><Icone nom="moto" /></View><View style={{ flex: 1 }}><T g="gras">{c.livreur}</T><T g="aide">{c.suivi ? `${c.suivi.distance != null ? `À ${km(c.suivi.distance)} de chez vous` : 'En route'}, position de ${heure(c.suivi.le)}` : 'Votre livreur'}</T></View></View>}
        {!!c.livreur && rang >= 4 && !reussie && <View style={{ alignItems: 'center', marginTop: 16, gap: 8 }}><QR texte={`TERANGAFOOD:${c.numero}:${c.codeRemise}`} taille={150} /><T g="aide">Ou faites scanner ce QR code au livreur</T></View>}
        {reussie && c.preuve === 'photo' && <View style={{ marginTop: 14 }}><Note>Le livreur a confirmé la remise par une photo. Si vous n’avez rien reçu, signalez un problème.</Note></View>}
        {!!c.remboursePartiel && <View style={{ marginTop: 14 }}><Note>{`${francs(c.remboursePartiel)} remboursés sur ${c.moyenPaiement}, plat remplacé ou retiré.`}</Note></View>}
        {c.statutPaiement === 'a_encaisser' && <View style={{ marginTop: 16 }}><Note>{`${francs(c.total)} à payer en espèces.`}</Note></View>}
        {c.mode === 'retrait' && <T style={{ marginTop: 14 }}>Adresse : {c.adresseRestaurant}</T>}
      </>}
      {!!(message || erreur) && <View style={{ marginTop: 14 }}><Note ton="erreur">{message || erreur!}</Note></View>}
      <View style={[s.ligne, { justifyContent: 'space-between', flexWrap: 'wrap', marginTop: 14, columnGap: 16 }]}><Lien titre="Voir le reçu" onPress={() => router.push(`/recu/${id}`)} />{c.statut === 'en_attente' ? <Lien titre="Annuler la commande" onPress={annuler} /> : !arretee && <Lien titre="Signaler un problème" onPress={() => router.push(`/reclamation?commande=${id}`)} />}</View>
    </Ecran>
  );
}
