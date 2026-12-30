import { router } from 'expo-router';
import { View } from 'react-native';
import { useEtat } from '@/etat';
import { C, P } from '@/theme';
import { Bouton, Ecran, Lien, LigneMenu, s, T, useConfirmer } from '@/ui';

export default function Profil() {
  const { utilisateur: u, fermerSession } = useEtat(), confirmer = useConfirmer();
  if (!u) return <Ecran onglet><T g="titre1">Mon profil</T><T style={{ marginVertical: 16 }}>Créez un compte pour commander, réserver et garder vos adresses.</T><View style={{ gap: 10 }}><Bouton titre="Se connecter ou créer un compte" onPress={() => router.push('/connexion')} /><LigneMenu icone="recu" titre="Conditions et confidentialité" vers="/conditions" /><LigneMenu icone="etoile" titre="Crédits photos" vers="/credits" /></View></Ecran>;
  const sortir = async () => { if (await confirmer({ titre: 'Se déconnecter ?', texte: 'Votre panier sera vidé sur cet appareil.', oui: 'Se déconnecter' })) await fermerSession(); };
  return (
    <Ecran onglet>
      <View style={[s.ligne, { gap: 16, marginBottom: 18 }]}>
        <View style={{ width: 68, height: 68, borderRadius: 34, backgroundColor: C.orange, alignItems: 'center', justifyContent: 'center' }}><T g="titre" c={C.bordeauxFonce}>{u.nom.split(/\s+/).map((x) => x[0]).slice(0, 2).join('').toUpperCase()}</T></View>
        <View style={{ flex: 1 }}><T g="titre">{u.nom}</T><T c={C.gris}>{u.telephone}</T></View><Lien titre="Modifier" onPress={() => router.push('/infos')} />
      </View>
      <LigneMenu icone="repere" titre="Mes adresses" vers="/adresse" /><LigneMenu icone="coeur" titre="Mes favoris" vers="/explorer?favoris=1" /><LigneMenu icone="aide" titre="Questions fréquentes" vers="/questions" /><LigneMenu icone="aide" titre="Aide et réclamations" vers="/reclamation" /><LigneMenu icone="recu" titre="Conditions et confidentialité" vers="/conditions" /><LigneMenu icone="etoile" titre="Crédits photos" vers="/credits" />
      <View style={[s.ligne, { justifyContent: 'space-between', marginTop: 12 }]}><Lien titre="Se déconnecter" onPress={sortir} /><Lien titre="Supprimer mon compte" couleur={C.gris} onPress={() => router.push('/infos')} /></View>
    </Ecran>
  );
}
