import { Figtree_400Regular } from '@expo-google-fonts/figtree/400Regular';
import { Figtree_600SemiBold } from '@expo-google-fonts/figtree/600SemiBold';
import { Figtree_700Bold } from '@expo-google-fonts/figtree/700Bold';
import { Outfit_600SemiBold } from '@expo-google-fonts/outfit/600SemiBold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View } from 'react-native';
import { FournisseurEtat, useEtat } from '@/etat';
import '@/barres';
import { FournisseurPaiement } from '@/operateurs';
import { C } from '@/theme';
import { FournisseurQuestion } from '@/ui';

SplashScreen.preventAutoHideAsync();

function Navigation() {
  const { pret } = useEtat(), [polices, erreur] = useFonts({ Figtree_400Regular, Figtree_600SemiBold, Figtree_700Bold, Outfit_600SemiBold });
  const affiche = pret && (polices || !!erreur);
  useEffect(() => { if (affiche) SplashScreen.hideAsync(); }, [affiche]);
  if (!affiche) return null;
  // Sur ordinateur, l'application garde la largeur d'un téléphone.
  return <View style={{ flex: 1, alignItems: 'center', backgroundColor: C.fond }}><View style={{ flex: 1, width: '100%', maxWidth: 480 }}><Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.blanc } }} /></View></View>;
}
export default function Racine() {
  return <FournisseurEtat><FournisseurQuestion><FournisseurPaiement><StatusBar style="dark" /><Navigation /></FournisseurPaiement></FournisseurQuestion></FournisseurEtat>;
}
