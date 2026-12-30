import { router } from 'expo-router';
import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { useEtat } from '@/etat';
import { francs } from '@/format';
import { C, P } from '@/theme';
import type { Mode } from '@/types';
import { Bouton, BoutonRond, Ecran, Lien, Montant, Note, Pastilles, Quantite, s, T, Vignette } from '@/ui';
import { useDevis } from '@/useDevis';

export default function PagePanier() {
  const { panier, setPanier, lieu } = useEtat(), { devis, ancien, erreur, recharger } = useDevis(), [code, setCode] = useState('');
  if (!panier?.lignes.length) return <Ecran titre="Votre panier"><T style={{ marginBottom: 16 }}>Votre panier est vide.</T><Bouton titre="Trouver un restaurant" onPress={() => router.navigate('/explorer')} /></Ecran>;
  const d = devis ?? (erreur ? undefined : ancien);
  const quantite = (cle: string, n: number) => setPanier((p) => { const lignes = p!.lignes.map((l) => (l.cle === cle ? { ...l, quantite: Math.min(50, n) } : l)).filter((l) => l.quantite > 0); return lignes.length ? { ...p!, lignes } : null; });
  return (
    <Ecran titre="Votre panier" repli={`/restaurant/${panier.restaurantId}`} bas={<>
      {d && <><Montant titre="Sous-total" valeur={francs(d.sousTotal)} />{!!d.reduction && <Montant titre={`Réduction ${d.codePromo}`} valeur={`− ${francs(d.reduction)}`} />}<Montant titre={panier.mode === 'retrait' ? 'Retrait sur place' : lieu ? `Livraison à ${lieu.commune}` : 'Livraison'} valeur={panier.mode === 'retrait' ? 'Gratuit' : d.frais ? francs(d.frais) : '—'} /><Montant total titre="Total" valeur={francs(d.total)} /></>}
      <Bouton titre="Continuer" occupe={!devis && !erreur} inactif={!!erreur || !!devis?.empechement} onPress={() => router.push('/paiement')} />
    </>}>
      <T c={C.gris} style={{ marginBottom: 12 }}>{panier.restaurant}</T>
      <Pastilles<Mode> choix={[{ valeur: 'livraison', titre: 'Livraison' }, { valeur: 'retrait', titre: 'Retrait' }]} valeur={panier.mode} changer={(mode) => setPanier((p) => ({ ...p!, mode }))} />
      {panier.lignes.map((l, i) => <View key={l.cle} style={[s.ligne, s.separe, { gap: 12, paddingVertical: 12 }]}><Vignette nom={l.illustration} taille={60} /><View style={{ flex: 1, gap: 2 }}><T g="gras" style={{ fontSize: 15 }}>{l.nom}</T>{!!l.options && <T g="aide">{l.options}</T>}{!!l.remarque && <T g="aide">« {l.remarque} »</T>}{devis && <T c={C.bordeaux} style={{ fontFamily: P.gras }}>{francs(devis.lignes[i].prixUnitaire)}</T>}</View><Quantite n={l.quantite} changer={(n) => quantite(l.cle, n)} quoi={l.nom} /></View>)}
      <View style={{ gap: 12, marginTop: 18 }}>
        {devis?.codePromo ? <View style={[s.ligne, s.note, { gap: 10 }]}><T style={{ flex: 1 }} c={C.bordeauxFonce}><T style={{ fontFamily: P.gras }} c={C.bordeauxFonce}>{devis.codePromo}</T> appliqué</T><BoutonRond icone="croix" etiquette="Retirer le code" onPress={() => setPanier((p) => ({ ...p!, codePromo: '' }))} /></View>
          : <View style={[s.ligne, { gap: 10 }]}><TextInput accessibilityLabel="Code promo" value={code} onChangeText={setCode} autoCapitalize="characters" placeholder="Code promo" placeholderTextColor={C.gris} style={[s.champ, { flex: 1 }]} /><Bouton clair titre="Appliquer" inactif={!code.trim()} onPress={() => setPanier((p) => ({ ...p!, codePromo: code.trim() }))} style={{ minHeight: 50 }} /></View>}
        {!!devis?.messagePromo && <Note ton="erreur">{devis.messagePromo}</Note>}
        {!!devis?.empechement && <><Note ton="erreur">{devis.empechement}</Note>{panier.mode === 'livraison' && <Lien titre="Changer d’adresse" onPress={() => router.push('/adresse')} />}</>}
        {!!erreur && <><Note ton="erreur">{erreur}</Note><Lien titre="Réessayer" onPress={recharger} /></>}
      </View>
    </Ecran>
  );
}
