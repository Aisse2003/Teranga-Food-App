import { Tabs } from 'expo-router/js-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, P } from '@/theme';
import { Icone, type NomIcone } from '@/ui';

const onglets: [string, string, NomIcone][] = [['index', 'Accueil', 'accueil'], ['explorer', 'Explorer', 'repere'], ['commandes', 'Commandes', 'recu'], ['profil', 'Profil', 'profil']];
export default function Onglets() {
  const { bottom } = useSafeAreaInsets();
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: C.bordeaux, tabBarInactiveTintColor: C.gris, tabBarLabelStyle: { fontFamily: P.demi, fontSize: 12 }, tabBarStyle: { height: 66 + bottom, paddingTop: 6, paddingBottom: 8 + bottom, backgroundColor: C.blanc, borderTopColor: C.ligne } }}>
      {onglets.map(([name, title, icone]) => <Tabs.Screen key={name} name={name} options={{ title, tabBarIcon: ({ focused, color }) => <Icone nom={icone} couleur={color as string} plein={focused ? C.orange : 'none'} taille={24} /> }} />)}
    </Tabs>
  );
}
