import * as Location from 'expo-location';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { params, useDonnees } from '@/api';
import { Carte } from '@/Carte';
import type { PointCarte } from '@/carte-types';
import { CarteRestaurant, ListeRestaurants } from '@/composants';
import { useEtat } from '@/etat';
import { ChoixLieu, PARTOUT } from '@/lieux';
import { C } from '@/theme';
import type { Restaurant } from '@/types';
import { anime, Attente, Bouton, BoutonRond, Fantomes, Icone, Note, Pastilles, s, T, useLarge } from '@/ui';

const SERVICES = [{ valeur: '', titre: 'Tous' }, { valeur: 'livraison', titre: 'Livraison' }, { valeur: 'retrait', titre: 'Retrait' }, { valeur: 'reservation', titre: 'Table' }];
const TRIS = [{ valeur: 'distance', titre: 'Distance' }, { valeur: 'note', titre: 'Note' }, { valeur: 'prix', titre: 'Prix' }, { valeur: 'delai', titre: 'Délai' }];
export default function Explorer() {
  const recu = useLocalSearchParams<{ service?: string; favoris?: string }>(), m = useSafeAreaInsets(), { lieu, position, setPosition } = useEtat(), large = useLarge();
  const [saisie, setSaisie] = useState(''), [q, setQ] = useState(''), [service, setService] = useState(recu.service ?? ''), [tri, setTri] = useState('distance'), [carte, setCarte] = useState(false), [cuisine, setCuisine] = useState(''), cuisines = useDonnees<{ restaurants: string[] }>('/categories').donnees?.restaurants ?? [], [choisi, setChoisi] = useState(0), [info, setInfo] = useState(''), [ou, setOu] = useState(PARTOUT), [choixOu, setChoixOu] = useState(false), zone = ou.ville || ou.departement || ou.region;
  useEffect(() => { if (recu.service) setService(recu.service); }, [recu.service]);
  useEffect(() => { const t = setTimeout(() => setQ(saisie.trim()), 300); return () => clearTimeout(t); }, [saisie]);
  const { donnees, erreur, recharger } = useDonnees<Restaurant[]>(`/restaurants${params({ q, tri, service, cuisine, commune: lieu?.commune, favoris: !!recu.favoris, ...ou, ...position })}`);
  const r = donnees?.find((x) => x.id === choisi) ?? donnees?.[0];
  const points: PointCarte[] = (donnees ?? []).map((x) => ({ id: String(x.id), latitude: x.latitude, longitude: x.longitude, genre: 'restaurant', titre: x.nom, image: x.illustration, choisi: x.id === r?.id }));
  if (position) points.push({ id: 'moi', latitude: position.lat, longitude: position.lng, genre: 'client', titre: 'Vous' });
  async function localiser() {
    setInfo('');
    try {
      const { granted } = await Location.requestForegroundPermissionsAsync();
      if (!granted) return setInfo('Position refusée. Vous pouvez choisir une commune à la place.');
      const { coords } = await Location.getCurrentPositionAsync({});
      setPosition({ lat: coords.latitude, lng: coords.longitude });
      setTri('distance');
    } catch { setInfo('Position introuvable. Vérifiez que la localisation est activée.'); }
  }
  return (
    <View style={[{ flex: 1, backgroundColor: C.blanc, paddingTop: m.top + 14 }, large && { width: '100%', maxWidth: 1160, alignSelf: 'center' }]}>
      <View style={[s.ligne, { gap: 10, paddingHorizontal: 20 }]}>
        <View style={{ flex: 1 }}><View style={{ position: 'absolute', left: 14, top: 14, zIndex: 1 }}><Icone nom="loupe" /></View><TextInput accessibilityLabel="Rechercher" value={saisie} onChangeText={setSaisie} placeholder="Plat, restaurant, quartier" placeholderTextColor={C.gris} returnKeyType="search" style={[s.champ, { paddingLeft: 46 }]} /></View>
        <BoutonRond icone="viser" etiquette="Utiliser ma position" onPress={localiser} />
      </View>
      {!!info && <View style={{ paddingHorizontal: 20, paddingTop: 10 }}><Note>{info}</Note></View>}
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: choixOu }} onPress={() => setChoixOu(!choixOu)} style={[s.ligne, { gap: 8, minHeight: 48, paddingHorizontal: 20, marginTop: 6 }]}><Icone nom="repere" /><T g="gras" style={{ flex: 1 }}>{zone || 'Tout le Sénégal'}</T><T style={{ color: C.bordeaux }}>{choixOu ? 'Fermer' : 'Choisir une région'}</T></Pressable>
      {choixOu && <View {...anime('monter')} style={{ paddingBottom: 12 }}><ChoixLieu filtre valeur={ou} changer={setOu} /></View>}
      <View style={{ paddingTop: 6 }}><Pastilles defiler choix={SERVICES} valeur={service} changer={setService} /></View>
      {!!cuisines.length && <View style={{ paddingTop: 8 }}><Pastilles defiler choix={[{ valeur: '', titre: 'Toutes les cuisines' }, ...cuisines.map((c) => ({ valeur: c, titre: c }))]} valeur={cuisine} changer={setCuisine} /></View>}
      <View style={[s.ligne, { justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 10, gap: 10 }]}><T g="titre2" style={{ flex: 1 }}>{recu.favoris ? 'Mes favoris' : zone ? `Restaurants, ${zone}` : lieu ? `Autour de ${lieu.commune}` : 'Restaurants'}</T>{!large && <Bouton clair titre={carte ? 'Voir la liste' : 'Voir la carte'} onPress={() => setCarte(!carte)} style={{ minHeight: 44 }} />}</View>
      {!donnees ? (erreur ? <Attente erreur={erreur} reessayer={recharger} /> : <View style={{ paddingHorizontal: 20, paddingTop: 6 }}><Fantomes /></View>) : !donnees.length ? <View {...anime('cascade')} style={{ padding: 20, gap: 14, maxWidth: 560 }}><T>{recu.favoris ? 'Vous n’avez pas encore de favori.' : 'Aucun restaurant ne correspond. Essayez un autre lieu, un autre mot ou un autre service.'}</T><Bouton clair titre="Effacer la recherche" onPress={() => { setSaisie(''); setService(''); setCuisine(''); setOu(PARTOUT); router.setParams({ favoris: undefined, service: undefined }); }} /></View> : large ? (
        <View style={{ flex: 1, flexDirection: 'row', gap: 24, paddingHorizontal: 20, paddingBottom: 20 }}>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 24 }}><View style={{ marginHorizontal: -20, paddingBottom: 14 }}><Pastilles defiler choix={TRIS} valeur={tri} changer={setTri} /></View><View {...anime('cascade')} style={{ gap: 6 }}>{donnees.map((x) => <View key={x.id} style={{ borderRadius: 22, padding: 10, backgroundColor: x.id === r?.id ? C.sable : 'transparent' }}><CarteRestaurant r={x} /></View>)}</View></ScrollView>
          <View style={{ flex: 1.1, borderRadius: 24, overflow: 'hidden' }}><Carte etiquette="Carte des restaurants" points={points} toucher={(id) => id !== 'moi' && setChoisi(Number(id))} /></View>
        </View>
      ) : carte ? (
        <View style={{ flex: 1, overflow: 'hidden' }}><Carte etiquette="Carte des restaurants" bas={130} points={points} toucher={(id) => id !== 'moi' && setChoisi(Number(id))} />
          {r && <View key={r.id} {...anime('monter')} style={{ position: 'absolute', left: 16, right: 16, bottom: 30, backgroundColor: C.blanc, borderRadius: 22, padding: 12, zIndex: 3 }}><CarteRestaurant r={r} /></View>}
        </View>
      ) : <ScrollView contentContainerStyle={{ paddingBottom: 24 }}><View style={{ paddingBottom: 14 }}><Pastilles defiler choix={TRIS} valeur={tri} changer={setTri} /></View><View style={{ paddingHorizontal: 20 }}><ListeRestaurants liste={donnees} /></View></ScrollView>}
    </View>
  );
}
