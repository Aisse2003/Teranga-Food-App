import { Figtree_400Regular } from '@expo-google-fonts/figtree/400Regular';
import { Figtree_600SemiBold } from '@expo-google-fonts/figtree/600SemiBold';
import { Figtree_700Bold } from '@expo-google-fonts/figtree/700Bold';
import { Outfit_600SemiBold } from '@expo-google-fonts/outfit/600SemiBold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { usePartagePosition } from '@/position';
import { FournisseurSession, useSession } from '@/session-livreur';
import '@/barres';
import { C } from '@/theme';
import { FournisseurQuestion } from '@/ui';

function Navigation() {
  const { pret, connecte } = useSession(), [polices, erreur] = useFonts({ Figtree_400Regular, Figtree_600SemiBold, Figtree_700Bold, Outfit_600SemiBold });
  usePartagePosition(connecte);
  if (!pret || !(polices || erreur)) return null;
  return (
    <View style={{ flex: 1, alignItems: 'center', backgroundColor: C.fond }}><View style={{ flex: 1, width: '100%', maxWidth: 480 }}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.blanc } }}>
        <Stack.Protected guard={connecte}><Stack.Screen name="(tabs)" /><Stack.Screen name="mission/[id]" /><Stack.Screen name="zones" /><Stack.Screen name="horaires" /></Stack.Protected>
        <Stack.Protected guard={!connecte}><Stack.Screen name="connexion" /><Stack.Screen name="inscription" /><Stack.Screen name="verifier" /></Stack.Protected>
      </Stack>
    </View></View>
  );
}
export default function Racine() { return <FournisseurSession><FournisseurQuestion><StatusBar style="dark" /><Navigation /></FournisseurQuestion></FournisseurSession>; }
