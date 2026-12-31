import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, params, useDonnees } from '@/api';
import { nombreArticles, useEtat } from '@/etat';
import { francs, note } from '@/format';
import { C, P, photo } from '@/theme';
import type { FicheRestaurant } from '@/types';
import { anime, Attente, Bouton, BoutonRond, Ecran, Logo, Pastilles, revenir, s, T, useLarge, Vignette } from '@/ui';

export default function Fiche() {
  const { id } = useLocalSearchParams<{ id: string }>(), m = useSafeAreaInsets(), { lieu, panier, utilisateur } = useEtat(), [cat, setCat] = useState<string | null>(null), large = useLarge();
  const { donnees: r, erreur, recharger, remplacer } = useDonnees<FicheRestaurant>(`/restaurants/${id}${params({ commune: lieu?.commune })}`);
  if (!r) return <Ecran titre="Restaurant"><Attente erreur={erreur} reessayer={recharger} /></Ecran>;
  const categories = [...new Set(r.plats.map((p) => p.categorie))], choisie = cat ?? categories[0], n = !large && panier?.restaurantId === r.id ? nombreArticles(panier) : 0;
  async function favori() {
    if (!utilisateur) return router.push({ pathname: '/connexion', params: { retour: `/restaurant/${id}` } });
    try { remplacer({ ...r!, ...(await api(r!.favori ? 'DELETE' : 'PUT', `/favoris/${r!.id}`)) }); } catch { /* le cœur ne change pas */ }
  }
  const Info = ({ valeur, titre }: { valeur: string; titre: string }) => <View style={{ flex: 1, alignItems: 'center' }}><T g="gras">{valeur}</T><T g="aide">{titre}</T></View>;
  return (
    <Ecran marges={false} largeur={1120} bas={n ? <Bouton titre={`Voir le panier (${n})`} onPress={() => router.push('/panier')} /> : undefined}>
      <View style={large && { flexDirection: 'row', alignItems: 'center', gap: 20, paddingTop: 24, paddingBottom: 16 }}>
      <View style={[{ height: 200 + m.top, backgroundColor: C.orangeClair }, large && { width: '42%', height: 300, marginLeft: 20, borderRadius: 26, overflow: 'hidden' }]}><Image source={photo(r.illustration)} resizeMode="cover" accessibilityLabel={r.nom} style={{ width: '100%', height: '100%' }} />
        <View style={{ position: 'absolute', left: 20, right: 20, top: m.top + 14, flexDirection: 'row', justifyContent: 'space-between' }}><BoutonRond icone="retour" etiquette="Retour" fond={C.blanc} onPress={() => revenir()} /><View key={String(r.favori)} {...anime(r.favori ? 'bond' : '')}><BoutonRond icone="coeur" etiquette={r.favori ? 'Retirer des favoris' : 'Ajouter aux favoris'} fond={C.blanc} plein={r.favori ? C.bordeaux : undefined} onPress={favori} /></View></View></View>
      <View style={[{ padding: 20, paddingBottom: 14, gap: 6 }, large && { flex: 1 }]}>
        <View style={[s.ligne, { gap: 14 }]}>{r.logo && <Logo chemin={r.logo} taille={64} />}<View style={{ flex: 1, gap: 4 }}><T g="titre1">{r.nom}</T><T c={C.gris}>{r.cuisine}, {r.adresse}</T></View></View>
        <View style={[s.ligne, { gap: 14, flexWrap: 'wrap' }]}><T c={r.ouvert ? C.vert : C.bordeaux} style={{ fontFamily: P.demi }}>{r.horaire}</T><T c={C.bordeaux} style={{ fontFamily: P.demi }}>{note(r.note)}{r.nombreAvis ? `, ${r.nombreAvis} avis` : ''}</T></View>
        <View style={{ flexDirection: 'row', borderRadius: 16, backgroundColor: C.sable, paddingVertical: 12, marginTop: 8 }}><Info valeur={r.delaiMax != null ? `${r.delaiMin}–${r.delaiMax} min` : '—'} titre="Livraison" /><Info valeur={r.frais != null ? francs(r.frais) : '—'} titre="Frais" /><Info valeur={`${r.preparationMin} min`} titre="Retrait" /></View>
        {lieu ? r.frais == null && <T g="aide">Ce restaurant ne livre pas à {lieu.commune}. Le retrait reste possible.</T> : <T g="aide">Choisissez une adresse sur l’accueil pour voir les frais.</T>}
        {r.reservation && <Bouton clair titre="Réserver une table" onPress={() => router.push(`/reserver/${r.id}`)} style={{ marginTop: 6, minHeight: 50 }} />}
      </View>
      </View>
      <Pastilles defiler choix={categories} valeur={choisie} changer={setCat} />
      <View style={{ paddingHorizontal: 20, paddingTop: 6 }}>
        <View key={choisie} {...anime('cascade')} style={large && { flexDirection: 'row', flexWrap: 'wrap', columnGap: 40 }}>{r.plats.filter((p) => p.categorie === choisie).map((p) => <Pressable key={p.id} accessibilityRole="link" accessibilityLabel={`${p.nom}, ${p.disponible ? francs(p.prix) : 'épuisé'}`} disabled={!p.disponible} onPress={() => router.push(`/plat/${p.id}?restaurant=${r.id}`)} style={[s.ligne, s.separe, { gap: 14, paddingVertical: 12, opacity: p.disponible ? 1 : 0.55 }, large && { width: '47.5%' }]}><View style={{ flex: 1, gap: 3 }}><T g="gras">{p.nom}</T><T g="aide">{p.description}</T><T c={C.bordeaux} style={{ fontFamily: P.gras }}>{p.disponible ? francs(p.prix) : 'Épuisé aujourd’hui'}</T></View><Vignette nom={p.illustration} taille={80} /></Pressable>)}</View>
        {!!r.avis.length && <View style={{ marginTop: 20, gap: 12 }}><T g="titre2">Avis</T>{r.avis.map((a, i) => <View key={i}><T style={{ fontFamily: P.demi }}>{a.repas} / 5</T>{!!a.commentaire && <T>{a.commentaire}</T>}</View>)}</View>}
      </View>
    </Ecran>
  );
}
