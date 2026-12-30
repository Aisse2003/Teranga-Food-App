import { Redirect, router } from 'expo-router';
import { useRef, useState } from 'react';
import { View } from 'react-native';
import { api, ErreurApi, useDonnees } from '@/api';
import { useEtat } from '@/etat';
import { cleUnique, francs, heure, jour, majuscule } from '@/format';
import { ChoixMoyen, usePaiement } from '@/operateurs';
import { P } from '@/theme';
import type { Commande } from '@/types';
import { Attente, Bouton, Case, Ecran, Icone, Lien, Montant, Note, Pastilles, s, T } from '@/ui';
import { useDevis } from '@/useDevis';

export default function Paiement() {
  const { panier, utilisateur, lieu, setPanier } = useEtat(), { demande, devis, erreur: erreurDevis, recharger } = useDevis();
  const creneaux = useDonnees<string[]>(panier && `/restaurants/${panier.restaurantId}/creneaux?pour=commande`);
  const payer = usePaiement(), [moyen, setMoyen] = useState('Wave'), [plusTard, setPlusTard] = useState(false), [creneau, setCreneau] = useState<string | null>(null), [accepte, setAccepte] = useState(false), [erreur, setErreur] = useState(''), [occupe, setOccupe] = useState(false);
  // Même clé si l'envoi est répété après une coupure : le serveur ne crée qu'une commande.
  const envoi = useRef({ contenu: '', cle: '' });
  if (!utilisateur) return <Redirect href="/connexion?retour=/paiement" />;
  if (occupe && !panier) return <Ecran titre="Paiement"><Attente reessayer={() => {}} /></Ecran>;
  if (!panier?.lignes.length || !demande) return <Redirect href="/panier" />;
  const livraison = panier.mode === 'livraison', ferme = devis?.ouvert === false, differe = plusTard || ferme;
  async function commander() {
    if (livraison && !lieu?.adresseId) return setErreur('Ajoutez une adresse de livraison.');
    if (differe && !creneau) return setErreur('Choisissez un créneau.');
    if (!accepte) return setErreur('Acceptez les conditions pour commander.');
    const corps = { ...demande!, moyenPaiement: moyen, totalAffiche: devis!.total, ...(livraison && { adresseId: lieu!.adresseId }), ...(differe && { creneau: creneau! }) }, contenu = JSON.stringify(corps);
    if (envoi.current.contenu !== contenu) envoi.current = { contenu, cle: cleUnique() };
    setErreur('');
    if (!(await payer({ moyen, montant: devis!.total, telephone: utilisateur!.telephone }))) return setErreur(`Paiement ${moyen} non validé. Votre commande n’est pas envoyée : réessayez ou changez de moyen de paiement.`);
    setOccupe(true);
    try { const c = await api<Commande>('POST', '/commandes', { ...corps, cle: envoi.current.cle }); router.dismissTo('/commandes'); router.push(`/commande/${c.id}`); setPanier(() => null); }
    catch (e: any) { setErreur(e.message); setOccupe(false); if (e instanceof ErreurApi && ['total', 'plat', 'ferme', 'promo', 'creneau'].includes(e.code)) { recharger(); creneaux.recharger(); } }
  }
  const titre = (t: string) => <T g="titre2" style={{ marginTop: 20, marginBottom: 10 }}>{t}</T>;
  const jours = [...new Set(creneaux.donnees?.map((x) => x.slice(0, 10)))];
  return (
    <Ecran titre={livraison ? 'Livraison et paiement' : 'Retrait et paiement'} repli="/panier" bas={<>{devis && <Montant total titre="Total" valeur={francs(devis.total)} />}<Bouton titre={!devis || moyen === 'Espèces' ? 'Commander' : `Payer ${francs(devis.total)}`} occupe={occupe || (!devis && !erreurDevis)} inactif={!!erreurDevis || !!devis?.empechement} onPress={commander} /></>}>
      <View style={[s.ligne, { gap: 12 }]}><Icone nom={livraison ? 'repere' : 'sac'} /><View style={{ flex: 1 }}><T g="gras">{livraison ? (lieu?.adresseId ? `${lieu.libelle}, ${lieu.commune}` : 'Aucune adresse') : panier.restaurant}</T><T g="aide">{livraison ? 'Adresse de livraison' : 'À retirer sur place'}</T></View>{livraison && <Lien titre={lieu?.adresseId ? 'Modifier' : 'Ajouter'} onPress={() => router.push('/adresse')} />}</View>
      {titre('Quand ?')}{ferme ? <Note>Le restaurant est fermé. Choisissez un créneau.</Note> : <Pastilles choix={['Dès que possible', 'Choisir un créneau']} valeur={plusTard ? 'Choisir un créneau' : 'Dès que possible'} changer={(v) => setPlusTard(v === 'Choisir un créneau')} />}
      {differe && (!creneaux.donnees ? <Attente erreur={creneaux.erreur} reessayer={creneaux.recharger} /> : jours.map((j) => <View key={j} style={{ marginTop: 14, gap: 8, marginHorizontal: -20 }}><T style={{ fontFamily: P.demi, paddingHorizontal: 20 }}>{majuscule(jour(j))}</T><Pastilles defiler choix={creneaux.donnees!.filter((x) => x.startsWith(j)).map((x) => ({ valeur: x, titre: heure(x) }))} valeur={creneau} changer={setCreneau} /></View>))}
      {titre('Payer avec')}<ChoixMoyen valeur={moyen} changer={setMoyen} />
      <View style={{ gap: 12, marginTop: 14 }}>
        <Note>{moyen === 'Espèces' ? `Prévoyez ${devis ? francs(devis.total) : 'le montant'}, à payer à la remise du repas.` : 'Version de démonstration : le paiement est simulé, rien n’est débité. Si le restaurant refuse, vous êtes remboursé en totalité.'}</Note>
        <Case coche={accepte} changer={() => setAccepte(!accepte)}><T style={{ fontSize: 14 }}>J’accepte les conditions générales de vente et d’annulation</T></Case>
        {!!(devis?.empechement || erreurDevis || erreur) && <Note ton="erreur">{devis?.empechement || erreurDevis || erreur}</Note>}
      </View>
    </Ecran>
  );
}
