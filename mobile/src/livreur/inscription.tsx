import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { api } from '@/api';
import { Bouton, Champ, Ecran, Note, Pastilles, revenir, T } from '@/ui';
import { ChoixZones } from './zones';

export default function Inscription() {
  const [etape, setEtape] = useState(1), [d, setD] = useState({ nom: '', telephone: '', email: '', motDePasse: '', urgence: '', moyen: 'Moto', versement: 'Wave', zones: [] as string[] }), [erreur, setErreur] = useState(''), [occupe, setOccupe] = useState(false);
  const mettre = (k: keyof typeof d) => (v: any) => setD((x) => ({ ...x, [k]: v }));
  const manque = etape === 1 ? (d.nom.trim().length < 2 ? 'Indiquez votre nom.' : d.telephone.length < 6 ? 'Indiquez votre téléphone.' : !/^\S+@\S+\.\S+$/.test(d.email.trim()) ? 'Indiquez un e-mail valide.' : d.motDePasse.length < 8 ? 'Le mot de passe doit avoir au moins 8 caractères.' : d.urgence.trim().length < 3 ? 'Indiquez une personne à prévenir.' : '') : etape === 3 && !d.zones.length ? 'Choisissez au moins une commune.' : '';
  async function suite() {
    setErreur(manque); if (manque) return;
    if (etape < 3) return setEtape(etape + 1);
    setOccupe(true);
    try { const r = await api('POST', '/pro/livreur/inscription', { ...d, email: d.email.trim() }); router.push({ pathname: '/verifier', params: { telephone: r.telephone, email: d.email.trim(), demo: r.codeDemo ?? '' } }); } catch (e: any) { setErreur(e.message); } finally { setOccupe(false); }
  }
  return (
    <Ecran titre={['Devenir livreur', 'Transport et paiement', 'Vos zones de livraison'][etape - 1]} repli="/connexion" bas={<><Bouton titre={etape < 3 ? 'Continuer' : 'Envoyer ma demande'} occupe={occupe} onPress={suite} /><Bouton clair titre={etape > 1 ? 'Étape précédente' : 'J’ai déjà un compte'} onPress={() => { setErreur(''); if (etape > 1) setEtape(etape - 1); else revenir('/connexion'); }} /></>}>
      <View style={{ gap: 14 }}><T g="aide">Étape {etape} sur 3</T>
        {etape === 1 && <><Champ titre="Prénom et nom" value={d.nom} onChangeText={mettre('nom')} /><Champ titre="Téléphone" value={d.telephone} onChangeText={mettre('telephone')} keyboardType="phone-pad" placeholder="77 000 00 00" /><Champ titre="E-mail, pour recevoir votre code" value={d.email} onChangeText={mettre('email')} keyboardType="email-address" autoCapitalize="none" autoComplete="email" placeholder="nom@exemple.sn" /><Champ titre="Mot de passe" value={d.motDePasse} onChangeText={mettre('motDePasse')} secureTextEntry autoCapitalize="none" placeholder="8 caractères minimum" /><Champ titre="Contact d’urgence" value={d.urgence} onChangeText={mettre('urgence')} placeholder="Nom et téléphone" /></>}
        {etape === 2 && <><T g="gras">Comment livrez-vous ?</T><Pastilles choix={['À pied', 'Vélo', 'Moto', 'Tricycle', 'Voiture']} valeur={d.moyen} changer={mettre('moyen')} /><T g="aide">{['À pied', 'Vélo'].includes(d.moyen) ? 'Une pièce d’identité suffira.' : 'Il faudra une pièce d’identité, le permis, la carte grise et l’assurance.'}</T><T g="gras">Recevoir mes gains sur</T><Pastilles choix={['Wave', 'Orange Money']} valeur={d.versement} changer={mettre('versement')} /></>}
        {etape === 3 && <ChoixZones zones={d.zones} changer={mettre('zones')} />}
        {!!erreur && <Note ton="erreur">{erreur}</Note>}
      </View>
    </Ecran>
  );
}
