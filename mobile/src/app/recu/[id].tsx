import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { useDonnees } from '@/api';
import { francs, heure, jour, majuscule, PAIEMENTS } from '@/format';
import type { Commande } from '@/types';
import { Attente, Ecran, Montant, s, T } from '@/ui';

export default function Recu() {
  const { id } = useLocalSearchParams<{ id: string }>(), { donnees: c, erreur, recharger } = useDonnees<Commande>(`/commandes/${id}`);
  return (
    <Ecran titre="Reçu" repli={`/commande/${id}`}>{!c ? <Attente erreur={erreur} reessayer={recharger} /> : <View style={{ gap: 8 }}>
      <T g="titre">{c.numero}</T><T>{c.restaurant}</T><T g="aide">{majuscule(jour(c.creeLe))}, {heure(c.creeLe)}</T>{!!c.adresse && <T g="aide">{c.adresse}</T>}
      <View style={{ marginVertical: 8 }}>{c.lignes.map((l, i) => <View key={i} style={[s.separe, { flexDirection: 'row', gap: 12, paddingVertical: 10 }]}><T style={{ minWidth: 28 }}>{l.quantite} ×</T><View style={{ flex: 1 }}><T>{l.nom}</T>{!!l.options && <T g="aide">{l.options}</T>}</View><T>{francs(l.prixUnitaire * l.quantite)}</T></View>)}</View>
      <Montant titre="Sous-total" valeur={francs(c.sousTotal)} />{!!c.reduction && <Montant titre={`Code ${c.codePromo}`} valeur={`− ${francs(c.reduction)}`} />}<Montant titre={c.mode === 'livraison' ? 'Livraison' : 'Retrait'} valeur={c.frais ? francs(c.frais) : 'Gratuit'} /><Montant total titre="Total" valeur={francs(c.total)} /><Montant titre={c.moyenPaiement} valeur={PAIEMENTS[c.statutPaiement]} />
    </View>}</Ecran>
  );
}
