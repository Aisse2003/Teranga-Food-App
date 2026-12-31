import { router } from 'expo-router';
import { Image, Pressable, ScrollView, View } from 'react-native';
import { params, useDonnees } from '@/api';
import { ListeRestaurants } from '@/composants';
import { nombreArticles, useEtat } from '@/etat';
import { C, P, photo } from '@/theme';
import type { Restaurant } from '@/types';
import { anime, Attente, Bouton, Ecran, Fantomes, Icone, Lien, Note, s, T, useLarge, type NomIcone } from '@/ui';

const services: [string, NomIcone, string][] = [['Livraison', 'moto', 'livraison'], ['Retrait', 'sac', 'retrait'], ['Table', 'table', 'reservation']];
export default function Accueil() {
  const { lieu, panier, position } = useEtat();
  const { donnees, erreur, recharger } = useDonnees<Restaurant[]>(`/restaurants${params({ commune: lieu?.commune, ouvert: true, ...position })}`);
  const bannieres = useDonnees<{ id: number; titre: string; texte: string; image: string; restaurantId: number | null; sponsorise: boolean }[]>(`/bannieres${params({ commune: lieu?.commune })}`).donnees;
  const annonce = useDonnees<{ id: number; titre: string; message: string }[]>(`/annonces${params({ commune: lieu?.commune })}`).donnees?.[0];
  const large = useLarge(), n = large ? 0 : nombreArticles(panier); // sur grand écran, le panier est dans le menu
  return (
    <Ecran onglet largeur={1120} bas={n ? <Bouton titre={`Voir le panier (${n})`} onPress={() => router.push('/panier')} /> : undefined}>
      {large && <T g="titre1" style={{ fontSize: 34, lineHeight: 40, marginTop: 20, marginBottom: 14 }}>Qu’est-ce qu’on mange ?</T>}
      <View style={large && { flexDirection: 'row', alignItems: 'center', gap: 28 }}>
      <View style={[s.ligne, { gap: 12 }, large && { maxWidth: 300 }]}>
        {!large && <Image source={require('@assets/logo-rond.png')} accessibilityLabel="Teranga Food" style={{ width: 40, height: 42 }} />}
        <Pressable accessibilityRole="button" onPress={() => router.push('/adresse')} style={{ flex: large ? undefined : 1, minHeight: 44, justifyContent: 'center' }}>
          <T g="aide">Livrer à</T><View style={[s.ligne, { gap: 4 }]}><T g="gras" numberOfLines={1} style={{ flexShrink: 1 }}>{!lieu ? 'Choisir une adresse' : lieu.libelle === lieu.commune ? lieu.commune : `${lieu.libelle}, ${lieu.commune}`}</T><Icone nom="bas" taille={16} /></View>
        </Pressable>
      </View>
      <Pressable accessibilityRole="search" onPress={() => router.navigate('/explorer')} style={[s.ligne, { gap: 10, height: 48, borderRadius: 14, backgroundColor: C.fond, paddingHorizontal: 16, marginTop: large ? 0 : 14 }, large && { flex: 1 }]}><Icone nom="loupe" taille={20} /><T c={C.gris}>Un plat, un restaurant, un quartier</T></Pressable>
      </View>
      <View style={[s.ligne, { gap: large ? 16 : 10, marginTop: 14 }]}>
        {services.map(([titre, icone, service], i) => <Pressable key={service} accessibilityRole="button" onPress={() => router.navigate({ pathname: '/explorer', params: { service } })} style={{ flex: 1, height: 70, borderRadius: 16, flexDirection: large ? 'row' : 'column', alignItems: 'center', justifyContent: 'center', gap: large ? 12 : 5, backgroundColor: i ? C.sable : C.bordeaux }}><Icone nom={icone} couleur={i ? C.bordeaux : C.orange} taille={24} /><T style={{ fontFamily: P.demi }} c={i ? C.bordeaux : C.blanc}>{titre}</T></Pressable>)}
      </View>
      {!!bannieres?.length && <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 18, marginHorizontal: -20, flexGrow: 0 }} contentContainerStyle={{ gap: 12, paddingHorizontal: 20 }}>{bannieres.map((b) => (
        <Pressable key={b.id} accessibilityRole="link" {...anime('photo')} onPress={() => (b.restaurantId ? router.push(`/restaurant/${b.restaurantId}`) : router.navigate('/explorer'))} style={{ width: bannieres.length > 1 ? 326 : 350, height: 128, borderRadius: 20, backgroundColor: C.orange, overflow: 'hidden' }}>
          <Image source={photo(b.image)} resizeMode="cover" style={{ position: 'absolute', right: -30, top: -16, width: 160, height: 160, borderRadius: 80 }} />
          <View style={{ width: 206, padding: 16, gap: 4 }}><T g="titre2" c={C.bordeauxFonce}>{b.titre}</T><T c={C.bordeauxFonce} style={{ fontFamily: P.demi, fontSize: 14 }}>{b.texte}</T>{b.sponsorise && <T c={C.bordeauxFonce} style={{ fontSize: 13 }}>Sponsorisé</T>}</View>
        </Pressable>))}</ScrollView>}
      {annonce && <View style={{ marginTop: 14 }}><Note><T g="gras" c={C.bordeauxFonce}>{annonce.titre}</T><T c={C.bordeauxFonce}>{annonce.message}</T></Note></View>}
      <View style={[s.ligne, { justifyContent: 'space-between', marginTop: large ? 30 : 14 }]}><T g="titre2">{position ? 'Ouverts près de vous' : 'Ouverts maintenant'}</T><Lien titre="Tout voir" onPress={() => router.navigate('/explorer')} /></View>
      {!donnees ? (erreur ? <Attente erreur={erreur} reessayer={recharger} /> : <View style={{ marginTop: 6 }}><Fantomes /></View>) : <View style={{ marginTop: donnees.length ? 6 : 14 }}><ListeRestaurants liste={donnees} />{!donnees.length && <T c={C.gris}>Aucun restaurant ouvert pour le moment. Vous pouvez choisir un créneau plus tard dans « Tout voir ».</T>}</View>}
    </Ecran>
  );
}
