import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { api } from '@/api';
import { useEtat } from '@/etat';
import { Bouton, Champ, Ecran, Note, revenir, T, useConfirmer } from '@/ui';

export default function Infos() {
  const { utilisateur: u, setUtilisateur, fermerSession } = useEtat(), confirmer = useConfirmer(), [nom, setNom] = useState(u?.nom ?? ''), [mdp, setMdp] = useState(''), [erreur, setErreur] = useState('');
  if (!u) return <Redirect href="/profil" />;
  const enregistrer = async () => { try { setUtilisateur(await api('PATCH', '/moi', { nom })); revenir('/profil'); } catch (e: any) { setErreur(e.message); } };
  async function supprimer() {
    setErreur('');
    if (!(await confirmer({ titre: 'Supprimer votre compte ?', texte: 'Votre nom, votre téléphone, vos adresses et vos favoris seront effacés. Cette action est définitive.', oui: 'Supprimer définitivement' }))) return;
    try { await api('DELETE', '/moi', { motDePasse: mdp }); await fermerSession(); router.dismissTo('/'); } catch (e: any) { setErreur(e.message); }
  }
  return (
    <Ecran titre="Mes informations" repli="/profil"><View style={{ gap: 14 }}>
      <Champ titre="Nom complet" value={nom} onChangeText={setNom} maxLength={80} /><T g="aide">Téléphone : {u.telephone}{u.email ? `\nE-mail : ${u.email}` : ''}</T><Bouton titre="Enregistrer" inactif={nom.trim().length < 2} onPress={enregistrer} />
      <T g="titre2" style={{ marginTop: 24 }}>Supprimer mon compte</T><T>Vos commandes passées restent dans la comptabilité, sans vos données personnelles.</T><Champ titre="Mot de passe" value={mdp} onChangeText={setMdp} secureTextEntry autoCapitalize="none" /><Bouton clair titre="Supprimer mon compte" inactif={!mdp} onPress={supprimer} />
      {!!erreur && <Note ton="erreur">{erreur}</Note>}
    </View></Ecran>
  );
}
