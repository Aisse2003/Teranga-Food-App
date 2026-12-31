import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';
import { Image, View } from 'react-native';
import { api } from '@/api';
import { useEtat } from '@/etat';
import { ComptesDemo } from '@/composants';
import { Bouton, Case, Champ, Ecran, Lien, Note, Pastilles, revenir, T } from '@/ui';

export default function Connexion() {
  const { retour } = useLocalSearchParams<{ retour?: string }>(), { ouvrirSession } = useEtat();
  const [mode, setMode] = useState('Créer un compte'), [nom, setNom] = useState(''), [telephone, setTelephone] = useState(''), [email, setEmail] = useState(''), [motDePasse, setMdp] = useState(''), [accepte, setAccepte] = useState(false), [erreur, setErreur] = useState(''), [occupe, setOccupe] = useState(false);
  const neuf = mode === 'Créer un compte';
  async function entrer(tel: string, mdp: string) { await ouvrirSession(await api('POST', '/connexion', { telephone: tel, motDePasse: mdp })); if (retour) router.replace(retour as Href); else revenir(); }
  async function envoyer() {
    if (neuf && nom.trim().length < 2) return setErreur('Indiquez votre nom.');
    if (telephone.trim().length < 6) return setErreur('Indiquez votre numéro de téléphone.');
    if (neuf && !/^\S+@\S+\.\S+$/.test(email.trim())) return setErreur('Indiquez un e-mail valide.');
    if (motDePasse.length < (neuf ? 8 : 1)) return setErreur(neuf ? 'Le mot de passe doit avoir au moins 8 caractères.' : 'Indiquez votre mot de passe.');
    if (neuf && !accepte) return setErreur('Acceptez les conditions pour créer votre compte.');
    setErreur(''); setOccupe(true);
    try {
      if (neuf) {
        const r = await api('POST', '/comptes', { nom, telephone, motDePasse, email: email.trim() });
        router.push({ pathname: '/code', params: { telephone: r.telephone, email: email.trim(), demo: r.codeDemo ?? '', retour: retour ?? '' } });
      } else await entrer(telephone, motDePasse);
    } catch (e: any) { setErreur(e.message); } finally { setOccupe(false); }
  }
  return (
    <Ecran titre="" bas={<Bouton titre={neuf ? 'Créer mon compte' : 'Se connecter'} occupe={occupe} onPress={envoyer} />}>
      <Image source={require('@assets/logo.png')} accessibilityLabel="Teranga Food. Découvrez, réservez, commandez" style={{ width: 236, height: 125, alignSelf: 'center', marginTop: -8, marginBottom: 18 }} />
      <View style={{ gap: 14 }}>
        <Pastilles choix={['Créer un compte', 'Se connecter']} valeur={mode} changer={(v) => { setMode(v); setErreur(''); }} />
        {neuf && <Champ titre="Nom complet" value={nom} onChangeText={setNom} autoComplete="name" placeholder="Aïssatou Diop" />}
        <Champ titre="Téléphone" value={telephone} onChangeText={setTelephone} keyboardType="phone-pad" autoComplete="tel" placeholder="77 000 00 00" />
        {neuf && <Champ titre="E-mail, pour recevoir votre code" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" placeholder="nom@exemple.sn" />}
        <Champ titre="Mot de passe" value={motDePasse} onChangeText={setMdp} secureTextEntry autoCapitalize="none" autoComplete={neuf ? 'new-password' : 'current-password'} placeholder={neuf ? '8 caractères minimum' : ''} />
        {neuf ? <View><Case coche={accepte} changer={() => setAccepte(!accepte)}><T style={{ fontSize: 14 }}>J’accepte les conditions générales et la politique de confidentialité</T></Case><Lien titre="Lire les conditions" onPress={() => router.push('/conditions')} /></View> : <Lien titre="Mot de passe oublié ?" onPress={() => router.push('/mot-de-passe')} />}
        {!!erreur && <Note ton="erreur">{erreur}</Note>}
        <ComptesDemo role="client" entrer={entrer} />
      </View>
    </Ecran>
  );
}
