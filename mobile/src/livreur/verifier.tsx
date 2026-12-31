import { Redirect, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { api } from '@/api';
import { SaisieCode } from '@/SaisieCode';
import { useSession } from '@/session-livreur';
import { Bouton, Ecran, Note, T } from '@/ui';

export default function Verifier() {
  const { telephone, email, demo } = useLocalSearchParams<{ telephone: string; email?: string; demo?: string }>(), { ouvrir } = useSession(), [code, setCode] = useState(''), [erreur, setErreur] = useState(''), [occupe, setOccupe] = useState(false);
  const valider = async () => { setErreur(''); setOccupe(true); try { await ouvrir((await api('POST', '/pro/verifier', { role: 'livreur', telephone, code })).jeton); } catch (e: any) { setErreur(e.message); setCode(''); } finally { setOccupe(false); } };
  if (!telephone) return <Redirect href="/connexion" />;
  return (
    <Ecran titre="Vérifiez votre e-mail" repli="/inscription" bas={<Bouton titre="Valider" inactif={code.length < 6} occupe={occupe} onPress={valider} />}><View style={{ gap: 20 }}>
      <T>Entrez le code à 6 chiffres envoyé à {email || 'votre e-mail'}. Pensez à regarder dans les spams.</T><SaisieCode code={code} changer={setCode} />{!!demo && <Note>{`Version de démonstration, aucun e-mail n’est envoyé. Votre code : ${demo}`}</Note>}{!!erreur && <Note ton="erreur">{erreur}</Note>}
    </View></Ecran>
  );
}
