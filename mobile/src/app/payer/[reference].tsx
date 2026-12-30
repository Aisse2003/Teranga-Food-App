import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { Linking, Platform } from 'react-native';
import { useDonnees } from '@/api';
import { useEtat } from '@/etat';
import { francs } from '@/format';
import type { PaiementEnCours } from '@/types';
import { Attente, Bouton, Ecran, Montant, Note, T } from '@/ui';

/** Attend la réponse du prestataire, puis ouvre la commande ou la réservation. C'est aussi l'adresse de retour de sa page de paiement. */
export default function Payer() {
  const { reference } = useLocalSearchParams<{ reference: string }>(), { utilisateur, setPanier } = useEtat();
  const { donnees: p, erreur, recharger } = useDonnees<PaiementEnCours>(utilisateur && `/paiements/${encodeURIComponent(reference)}`, { intervalle: 3000, arret: (d) => d.statut !== 'en_attente' });
  useEffect(() => {
    if (!p?.commandeId && !p?.reservationId) return;
    if (p.commandeId) setPanier(() => null);
    router.dismissTo('/commandes');
    router.push(p.commandeId ? `/commande/${p.commandeId}` : `/reservation/${p.reservationId}`);
  }, [p?.commandeId, p?.reservationId, setPanier]);

  // Payé depuis le téléphone : le navigateur qui affiche cette page ne connaît pas le client.
  if (!utilisateur) return <Ecran titre="Paiement" repli="/"><T g="titre1">Retournez dans l’application</T><T style={{ marginTop: 8 }}>Le résultat de votre paiement s’y affiche. Vous pouvez fermer cette page.</T></Ecran>;
  if (!p || p.commandeId || p.reservationId) return <Ecran titre="Paiement" repli="/commandes"><Attente erreur={erreur} reessayer={recharger} /></Ecran>;
  const quoi = p.nature === 'commande' ? 'commande' : 'réservation';
  if (p.statut === 'paye') return (
    <Ecran titre="Paiement" repli="/" bas={<Bouton titre="Contacter l’assistance" onPress={() => router.push('/reclamation')} />}>
      <T g="titre1">Paiement reçu, mais {quoi} non enregistrée</T>
      <T style={{ marginVertical: 12 }}>{p.motif}.</T>
      <Note>{`${francs(p.montant)} vous seront remboursés. Gardez cette référence : ${p.reference}`}</Note>
    </Ecran>
  );
  if (p.statut === 'echoue') return (
    <Ecran titre="Paiement" repli="/" bas={<Bouton titre={p.nature === 'commande' ? 'Revenir au paiement' : 'Voir les restaurants'} onPress={() => router.replace(p.nature === 'commande' ? '/paiement' : '/')} />}>
      <T g="titre1">Le paiement n’a pas abouti</T>
      <T style={{ marginTop: 8 }}>Votre {quoi} n’est pas envoyée. Réessayez ou changez de moyen de paiement.</T>
    </Ecran>
  );
  const ouvrir = () => (Platform.OS === 'web' ? window.location.assign(p.adresse!) : Linking.openURL(p.adresse!));
  return (
    <Ecran titre="Paiement" repli="/" bas={<Bouton titre="Ouvrir la page de paiement" inactif={!p.adresse} onPress={ouvrir} />}>
      <T g="titre1">En attente de votre paiement</T>
      <T style={{ marginVertical: 12 }}>{`Validez sur la page de paiement. Votre ${quoi} part au restaurant dès que le paiement est confirmé.`}</T>
      <Montant total titre={p.moyen} valeur={francs(p.montant)} />
    </Ecran>
  );
}
