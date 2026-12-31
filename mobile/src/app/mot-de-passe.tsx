import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { api } from '@/api';
import { useEtat } from '@/etat';
import { Bouton, Champ, Ecran, Note, T } from '@/ui';
import { SaisieCode } from '@/SaisieCode';

export default function MotDePasse() {
  const { ouvrirSession } = useEtat(), [telephone, setTelephone] = useState(''), [envoye, setEnvoye] = useState(false), [demo, setDemo] = useState(''), [code, setCode] = useState(''), [mdp, setMdp] = useState(''), [erreur, setErreur] = useState(''), [occupe, setOccupe] = useState(false);
  async function action() {
    setErreur(''); setOccupe(true);
    try {
      if (!envoye) { const r = await api('POST', '/codes', { telephone, usage: 'mot_de_passe' }); setDemo(r.codeDemo ?? ''); setEnvoye(true); }
      else { await ouvrirSession(await api('POST', '/mot-de-passe', { telephone, code, motDePasse: mdp })); router.dismissTo('/'); }
    } catch (e: any) { setErreur(e.message); } finally { setOccupe(false); }
  }
  return (
    <Ecran titre="Mot de passe oublié" repli="/connexion" bas={<Bouton titre={envoye ? 'Changer le mot de passe' : 'Recevoir un code'} occupe={occupe} inactif={envoye ? code.length < 6 || mdp.length < 8 : telephone.length < 6} onPress={action} />}>
      <View style={{ gap: 18 }}>
        {!envoye ? <Champ titre="Téléphone du compte" value={telephone} onChangeText={setTelephone} keyboardType="phone-pad" placeholder="77 000 00 00" /> : <>
          <T>Si ce numéro a un compte, un code vient d’être envoyé à son e-mail. Pensez à regarder dans les spams.</T><SaisieCode code={code} changer={setCode} />{!!demo && <Note>{`Version de démonstration. Votre code : ${demo}`}</Note>}
          <Champ titre="Nouveau mot de passe" value={mdp} onChangeText={setMdp} secureTextEntry autoCapitalize="none" autoComplete="new-password" placeholder="8 caractères minimum" /></>}
        {!!erreur && <Note ton="erreur">{erreur}</Note>}
      </View>
    </Ecran>
  );
}
