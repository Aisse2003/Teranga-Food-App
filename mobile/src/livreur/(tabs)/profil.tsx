import { View } from 'react-native';
import { useDonnees } from '@/api';
import { Documents } from '@/dossier-livreur';
import { useSession, type Livreur } from '@/session-livreur';
import { C } from '@/theme';
import { Attente, Ecran, Lien, LigneMenu, Montant, s, T, useConfirmer } from '@/ui';

export default function Profil() {
  const { fermer } = useSession(), confirmer = useConfirmer(), { donnees: moi, erreur, recharger, remplacer } = useDonnees<Livreur>('/pro/livreur/moi');
  if (!moi) return <Ecran onglet><Attente erreur={erreur} reessayer={recharger} /></Ecran>;
  const sortir = async () => { if (await confirmer({ titre: 'Se déconnecter ?', texte: moi.disponible ? 'Pensez à passer hors ligne avant, pour ne plus recevoir de missions.' : 'Vous pourrez vous reconnecter à tout moment.', oui: 'Se déconnecter' })) await fermer(); };
  return (
    <Ecran onglet>
      <View style={[s.ligne, { gap: 16, marginBottom: 18 }]}><View style={{ width: 68, height: 68, borderRadius: 34, backgroundColor: C.orange, alignItems: 'center', justifyContent: 'center' }}><T g="titre" c={C.bordeauxFonce}>{moi.nom.split(' ').map((x) => x[0]).slice(0, 2).join('')}</T></View><View style={{ flex: 1 }}><T g="titre">{moi.nom}</T><T c={C.gris}>{moi.telephone}</T><T c={moi.statut === 'valide' ? C.vert : C.bordeaux} style={{ fontWeight: '700' }}>{{ valide: 'Compte validé', en_attente: 'Dossier en validation', complement: 'Dossier à compléter', refuse: 'Dossier refusé' }[moi.statut]}</T></View></View>
      <LigneMenu icone="repere" titre="Mes zones" detail={`${moi.zones.length}`} vers="/zones" />
      <LigneMenu icone="etoile" titre="Mes horaires et mon rayon" vers="/horaires" />
      <View style={{ gap: 10, marginVertical: 18 }}><Montant titre="Transport" valeur={moi.moyen} /><Montant titre="Compte de paiement" valeur={moi.versement} /></View>
      <T g="titre2">Mes documents</T><Documents moi={moi} changer={remplacer} />
      <View style={{ marginTop: 18, alignItems: 'flex-start' }}><Lien titre="Se déconnecter" onPress={sortir} /></View>
    </Ecran>
  );
}
