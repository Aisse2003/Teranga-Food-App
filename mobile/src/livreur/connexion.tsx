import { router } from 'expo-router';
import { useState } from 'react';
import { Image, View } from 'react-native';
import { api } from '@/api';
import { ComptesDemo } from '@/composants';
import { useSession } from '@/session-livreur';
import { Bouton, Champ, Ecran, Note, T } from '@/ui';

export default function Connexion() {
  const { ouvrir } = useSession(), [telephone, setTelephone] = useState(''), [mdp, setMdp] = useState(''), [erreur, setErreur] = useState(''), [occupe, setOccupe] = useState(false);
  const entrer = async (tel: string, motDePasse: string) => ouvrir((await api('POST', '/pro/connexion', { role: 'livreur', telephone: tel, motDePasse })).jeton);
  const envoyer = async () => { setErreur(''); setOccupe(true); try { await entrer(telephone, mdp); } catch (e: any) { setErreur(e.message); } finally { setOccupe(false); } };
  return (
    <Ecran><View style={{ gap: 14 }}>
      <Image source={require('@assets/logo.png')} accessibilityLabel="Teranga Food" style={{ width: 236, height: 125, alignSelf: 'center' }} />
      <T g="titre1">Espace livreur</T>
      <Champ titre="Téléphone" value={telephone} onChangeText={setTelephone} keyboardType="phone-pad" autoComplete="tel" placeholder="77 000 00 00" /><Champ titre="Mot de passe" value={mdp} onChangeText={setMdp} secureTextEntry autoCapitalize="none" autoComplete="current-password" />
      {!!erreur && <Note ton="erreur">{erreur}</Note>}
      <Bouton titre="Se connecter" occupe={occupe} inactif={telephone.length < 6 || !mdp} onPress={envoyer} /><Bouton clair titre="Devenir livreur" onPress={() => router.push('/inscription')} />
      <ComptesDemo role="livreur" entrer={entrer} />
    </View></Ecran>
  );
}
