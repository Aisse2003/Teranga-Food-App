import { Figtree_400Regular } from '@expo-google-fonts/figtree/400Regular';
import { Figtree_600SemiBold } from '@expo-google-fonts/figtree/600SemiBold';
import { Figtree_700Bold } from '@expo-google-fonts/figtree/700Bold';
import { Outfit_600SemiBold } from '@expo-google-fonts/outfit/600SemiBold';
import { useFonts } from 'expo-font';
import { router, Stack, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Image, Pressable, useWindowDimensions, View } from 'react-native';
import { FournisseurEtat, nombreArticles, useEtat } from '@/etat';
import '@/barres';
import { FournisseurPaiement } from '@/operateurs';
import { C, P } from '@/theme';
import { anime, ContexteLarge, FournisseurQuestion, Icone, s, T } from '@/ui';

SplashScreen.preventAutoHideAsync();

const LIENS = [['/', 'Accueil'], ['/explorer', 'Explorer'], ['/commandes', 'Commandes'], ['/profil', 'Profil']] as const;
/** Menu du haut, sur grand écran seulement. Il remplace la barre d'onglets du téléphone. */
function EnTete() {
  const ici = usePathname(), n = nombreArticles(useEtat().panier);
  return (
    <View accessibilityRole="header" style={{ borderBottomWidth: 1, borderBottomColor: C.ligne, backgroundColor: C.blanc }}>
      <View style={[s.ligne, { width: '100%', maxWidth: 1160, alignSelf: 'center', height: 68, paddingHorizontal: 20, gap: 32 }]}>
        <Pressable accessibilityRole="link" accessibilityLabel="Teranga Food, accueil" onPress={() => router.navigate('/')} style={[s.ligne, { gap: 10 }]}><Image source={require('@assets/logo-rond.png')} style={{ width: 38, height: 40 }} /><T g="titre2">Teranga Food</T></Pressable>
        <View style={[s.ligne, { flex: 1, gap: 6 }]}>{LIENS.map(([vers, nom]) => { const on = ici === vers; return <Pressable key={vers} accessibilityRole="link" aria-current={on ? 'page' : undefined} onPress={() => router.navigate(vers)} style={{ minHeight: 40, borderRadius: 20, paddingHorizontal: 14, justifyContent: 'center', backgroundColor: on ? C.sable : 'transparent' }}><T style={{ fontFamily: P.demi }} c={on ? C.bordeaux : C.texte2}>{nom}</T></Pressable>; })}</View>
        <Pressable accessibilityRole="link" accessibilityLabel={`Panier, ${n} article${n > 1 ? 's' : ''}`} onPress={() => router.navigate('/panier')} style={[s.ligne, { gap: 8, minHeight: 42, borderRadius: 21, paddingHorizontal: 16, backgroundColor: n ? C.bordeaux : C.sable }]}><Icone nom="sac" taille={19} couleur={n ? C.blanc : C.bordeaux} /><T style={{ fontFamily: P.demi }} c={n ? C.blanc : C.bordeaux}>Panier</T>{!!n && <View key={n} {...anime('bond')}><T g="gras" c="#FFC27A">{n}</T></View>}</Pressable>
      </View>
    </View>
  );
}
function Navigation() {
  const large = useWindowDimensions().width >= 900;
  const { pret } = useEtat(), [polices, erreur] = useFonts({ Figtree_400Regular, Figtree_600SemiBold, Figtree_700Bold, Outfit_600SemiBold });
  const affiche = pret && (polices || !!erreur);
  useEffect(() => { if (affiche) SplashScreen.hideAsync(); }, [affiche]);
  if (!affiche) return null;
  return <ContexteLarge.Provider value={large}><View style={{ flex: 1, backgroundColor: C.blanc }}>{large && <EnTete />}<View style={{ flex: 1, width: '100%', maxWidth: large ? undefined : 640, alignSelf: 'center' }}><Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.blanc } }} /></View></View></ContexteLarge.Provider>;
}
export default function Racine() {
  return <FournisseurEtat><FournisseurQuestion><FournisseurPaiement><StatusBar style="dark" /><Navigation /></FournisseurPaiement></FournisseurQuestion></FournisseurEtat>;
}
