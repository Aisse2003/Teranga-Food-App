import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useDonnees } from '@/api';
import { useEtat } from '@/etat';
import { francs, heure, jour, majuscule, RESERVATIONS, STATUTS } from '@/format';
import { C, P } from '@/theme';
import type { Reservation, ResumeCommande } from '@/types';
import { Attente, Bouton, Ecran, Pastilles, s, T, Vignette } from '@/ui';

function Carte({ illustration, titre, detail, statut, bon, action, vers }: { illustration: string; titre: string; detail: string; statut: string; bon: boolean; action: string; vers: () => void }) {
  return <View style={[s.separe, { paddingVertical: 16, gap: 12 }]}><View style={[s.ligne, { gap: 14 }]}><Vignette nom={illustration} taille={72} /><View style={{ flex: 1, gap: 2 }}><T g="gras">{titre}</T><T g="aide">{detail}</T><T c={bon ? C.vert : C.bordeaux} style={{ fontFamily: P.gras }}>{statut}</T></View></View><Bouton clair titre={action} onPress={vers} style={{ minHeight: 46 }} /></View>;
}
export default function Commandes() {
  const { utilisateur } = useEtat(), [onglet, setOnglet] = useState('En cours');
  const c = useDonnees<ResumeCommande[]>(utilisateur && '/commandes'), r = useDonnees<Reservation[]>(utilisateur && '/reservations');
  if (!utilisateur) return <Ecran onglet><T g="titre1">Mes commandes</T><T style={{ marginVertical: 16 }}>Connectez-vous pour suivre vos commandes et vos réservations.</T><Bouton titre="Se connecter" onPress={() => router.push('/connexion')} /></Ecran>;
  const liste = c.donnees?.filter((x) => x.fini === (onglet === 'Passées'));
  return (
    <Ecran onglet>
      <T g="titre1" style={{ marginBottom: 16 }}>Mes commandes</T><Pastilles choix={['En cours', 'Passées', 'Réservations']} valeur={onglet} changer={setOnglet} />
      {onglet === 'Réservations' ? (!r.donnees ? <Attente erreur={r.erreur} reessayer={r.recharger} /> : r.donnees.length ? r.donnees.map((v) => <Carte key={v.id} illustration={v.illustration} titre={v.restaurant} detail={`${majuscule(jour(v.prevueLe))}, ${heure(v.prevueLe)}, ${v.personnes} pers.`} statut={RESERVATIONS[v.statut]} bon={v.statut === 'confirmee'} action="Voir la réservation" vers={() => router.push(`/reservation/${v.id}`)} />) : <Vide texte="Aucune réservation." bouton="Réserver une table" service="reservation" />)
        : !liste ? <Attente erreur={c.erreur} reessayer={c.recharger} /> : liste.length ? liste.map((x) => <Carte key={x.id} illustration={x.illustration} titre={x.restaurant} detail={`${x.numero}, ${x.articles} article${x.articles > 1 ? 's' : ''}, ${francs(x.total)}`} statut={STATUTS[x.statut]} bon={['livree', 'remise'].includes(x.statut)} action={x.fini ? 'Voir le détail' : 'Suivre la commande'} vers={() => router.push(`/commande/${x.id}`)} />) : <Vide texte={onglet === 'En cours' ? 'Aucune commande en cours.' : 'Aucune commande passée.'} bouton="Trouver un restaurant" service="" />}
    </Ecran>
  );
}
const Vide = ({ texte, bouton, service }: { texte: string; bouton: string; service: string }) => <View style={{ marginTop: 24, borderRadius: 20, backgroundColor: C.sable, padding: 20, gap: 14 }}><T g="gras">{texte}</T><Bouton titre={bouton} onPress={() => router.navigate({ pathname: '/explorer', params: { service } })} /></View>;
