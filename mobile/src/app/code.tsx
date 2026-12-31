import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { api } from '@/api';
import { useEtat } from '@/etat';
import { SaisieCode } from '@/SaisieCode';
import { C, P } from '@/theme';
import { Bouton, Ecran, Lien, Note, T } from '@/ui';

export default function Code() {
  const p = useLocalSearchParams<{ telephone: string; email?: string; demo?: string; retour?: string }>(), { ouvrirSession } = useEtat();
  const [code, setCode] = useState(''), [demo, setDemo] = useState(p.demo), [erreur, setErreur] = useState(''), [occupe, setOccupe] = useState(false), [reste, setReste] = useState(45);
  useEffect(() => { const t = setInterval(() => setReste((n) => Math.max(0, n - 1)), 1000); return () => clearInterval(t); }, []);
  async function valider() {
    setErreur(''); setOccupe(true);
    try { await ouvrirSession(await api('POST', '/comptes/verifier', { telephone: p.telephone, code })); router.dismissTo((p.retour || '/') as Href); }
    catch (e: any) { setErreur(e.message); setCode(''); } finally { setOccupe(false); }
  }
  async function renvoyer() {
    setErreur('');
    try { const r = await api('POST', '/codes', { telephone: p.telephone, usage: 'inscription' }); setDemo(r.codeDemo); setReste(45); setCode(''); } catch (e: any) { setErreur(e.message); }
  }
  return (
    <Ecran titre="Vérifiez votre e-mail" repli="/connexion" bas={<Bouton titre="Valider" inactif={code.length < 6} occupe={occupe} onPress={valider} />}>
      <View style={{ gap: 20 }}>
        <T style={{ fontSize: 17, lineHeight: 24 }}>Entrez le code à 6 chiffres envoyé à <T style={{ fontFamily: P.gras, fontSize: 17 }}>{p.email || 'votre e-mail'}</T>. Pensez à regarder dans les spams.</T>
        <SaisieCode code={code} changer={setCode} />
        {!!demo && <Note>{`Version de démonstration, aucun e-mail n’est envoyé. Votre code : ${demo}`}</Note>}
        {!!erreur && <Note ton="erreur">{erreur}</Note>}
        {reste ? <T c={C.gris}>Nouvel envoi possible dans {reste} s.</T> : <Lien titre="Renvoyer le code" onPress={renvoyer} />}
        <Note>Ne communiquez ce code à personne. Teranga Food ne vous le demandera jamais.</Note>
      </View>
    </Ecran>
  );
}
