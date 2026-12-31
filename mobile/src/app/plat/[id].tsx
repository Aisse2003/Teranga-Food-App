import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Image, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDonnees } from '@/api';
import { useEtat } from '@/etat';
import { francs } from '@/format';
import { C, P, photo } from '@/theme';
import type { FicheRestaurant } from '@/types';
import { Attente, Bouton, BoutonRond, Case, Champ, Ecran, Pastilles, Quantite, revenir, s, T, useConfirmer, useLarge } from '@/ui';

export default function PagePlat() {
  const { id, restaurant } = useLocalSearchParams<{ id: string; restaurant: string }>(), m = useSafeAreaInsets(), { panier, setPanier, lieu } = useEtat(), confirmer = useConfirmer(), large = useLarge();
  const { donnees: r, erreur, recharger } = useDonnees<FicheRestaurant>(`/restaurants/${restaurant}`);
  const [portion, setPortion] = useState('0'), [choix, setChoix] = useState<number[]>([]), [n, setN] = useState(1), [remarque, setRemarque] = useState('');
  const plat = r?.plats.find((p) => p.id === Number(id));
  if (!r || !plat) return <Ecran titre="Plat"><Attente erreur={r ? 'Ce plat n’existe plus.' : erreur} reessayer={recharger} /></Ecran>;
  const groupe = (g: string) => plat.options.filter((o) => o.groupe === g), portions = groupe('portion');
  const ids = [...(portion === '0' ? [] : [Number(portion)]), ...choix], prises = plat.options.filter((o) => ids.includes(o.id)), prix = plat.prix + prises.reduce((t, o) => t + o.prix, 0);
  const basculer = (x: number) => setChoix(choix.includes(x) ? choix.filter((y) => y !== x) : [...choix, x]);
  async function ajouter() {
    const change = panier && panier.lignes.length && panier.restaurantId !== r!.id;
    if (change && !(await confirmer({ titre: 'Changer de restaurant ?', texte: `Votre panier contient des plats de ${panier.restaurant}. Il sera vidé.`, oui: 'Vider et ajouter' }))) return;
    const optionIds = [...ids].sort((a, b) => a - b), cle = `${plat!.id}|${optionIds}|${remarque.trim()}`;
    setPanier((p) => {
      const actuel = p && p.restaurantId === r!.id ? p : { restaurantId: r!.id, restaurant: r!.nom, mode: r!.livraison && (!lieu || r!.zones.some((z) => z.commune === lieu.commune)) ? 'livraison' as const : 'retrait' as const, codePromo: '', lignes: [] };
      const deja = actuel.lignes.some((l) => l.cle === cle);
      return { ...actuel, lignes: deja ? actuel.lignes.map((l) => (l.cle === cle ? { ...l, quantite: Math.min(50, l.quantite + n) } : l)) : [...actuel.lignes, { cle, platId: plat!.id, nom: plat!.nom, illustration: plat!.illustration, options: prises.map((o) => o.nom).join(', '), optionIds, remarque: remarque.trim(), quantite: n }] };
    });
    revenir(`/restaurant/${r!.id}`);
  }
  const titre = (t: string) => <T g="titre2" style={{ marginTop: 20, marginBottom: 6 }}>{t}</T>;
  return (
    <Ecran marges={false} largeur={960} repli={`/restaurant/${restaurant}`} bas={<View style={[s.ligne, { gap: 12 }]}><Quantite n={n} min={1} changer={(x) => setN(Math.min(50, x))} quoi={plat.nom} /><Bouton titre={`Ajouter, ${francs(prix * n)}`} inactif={!plat.disponible} onPress={ajouter} style={{ flex: 1, paddingHorizontal: 8 }} /></View>}>
      <View style={large && { flexDirection: 'row', alignItems: 'flex-start', gap: 20, paddingTop: 24 }}>
      <View style={[{ backgroundColor: C.orangeClair, height: 260 + m.top }, large && { flex: 1, height: 420, marginLeft: 20, borderRadius: 26, overflow: 'hidden' }]}><Image source={photo(plat.illustration)} resizeMode="cover" accessibilityLabel={plat.nom} style={{ width: '100%', height: '100%' }} /><View style={{ position: 'absolute', left: 20, top: m.top + 14 }}><BoutonRond icone="retour" etiquette="Retour" fond={C.blanc} onPress={() => revenir(`/restaurant/${restaurant}`)} /></View></View>
      <View style={[{ padding: 20 }, large && { flex: 1, paddingTop: 4 }]}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}><T g="titre" style={{ flex: 1 }}>{plat.nom}</T><T c={C.bordeaux} style={{ fontFamily: P.gras, fontSize: 18, lineHeight: 27 }}>{francs(plat.prix)}</T></View>
        <T c={C.texte2} style={{ marginTop: 6 }}>{plat.description}. Prêt en {plat.preparationMin} min.</T>
        {!!plat.allergenes && <T style={{ fontFamily: P.demi, marginTop: 8 }}>Allergènes : {plat.allergenes.toLowerCase()}</T>}
        {!!portions.length && <>{titre('Portion')}<Pastilles choix={[{ valeur: '0', titre: 'Normale' }, ...portions.map((o) => ({ valeur: String(o.id), titre: `${o.nom}, + ${francs(o.prix)}` }))]} valeur={portion} changer={setPortion} /></>}
        {!!groupe('supplement').length && titre('Suppléments')}{groupe('supplement').map((o) => <Case key={o.id} coche={choix.includes(o.id)} changer={() => basculer(o.id)} droite={`+ ${francs(o.prix)}`}>{o.nom}</Case>)}
        {!!groupe('retirer').length && titre('À retirer')}{groupe('retirer').map((o) => <Case key={o.id} coche={choix.includes(o.id)} changer={() => basculer(o.id)}>{o.nom}</Case>)}
        <View style={{ marginTop: 16 }}><Champ titre="Remarque pour la cuisine" value={remarque} onChangeText={setRemarque} maxLength={200} placeholder="Exemple : sauce à part" /></View>
      </View>
      </View>
    </Ecran>
  );
}
