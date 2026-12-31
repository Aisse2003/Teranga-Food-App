import { router, type Href } from 'expo-router';
import { createContext, useContext, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type TextProps, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { C, P, photo } from './theme';

/** Nom du mouvement joué par barres.web.ts. Sans effet dans une application installée. */
export const anime = (nom: string): object => ({ dataSet: { a: nom } });
/** Vrai sur un grand écran : les pages s'étalent au lieu de garder la largeur d'un téléphone. */
export const ContexteLarge = createContext(false);
export const useLarge = () => useContext(ContexteLarge);

const TRACES = {
  retour: 'M15 5l-7 7 7 7', suite: 'M9 6l6 6-6 6', bas: 'M6 9l6 6 6-6', coeur: 'M12 20S4 15 4 9a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 6-8 11-8 11z', repere: 'M12 21s7-6 7-11a7 7 0 0 0-14 0c0 5 7 11 7 11zM12 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  loupe: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16.5 16.5L21 21', coche: 'M5 12l5 5 9-10', croix: 'M6 6l12 12M18 6L6 18', carte: 'M3 6h18v12H3zM3 10h18', telephone: 'M7 3h10v18H7zM11 18h2', billet: 'M3 6h18v12H3zM12 9.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5zM6 12h.01M18 12h.01', aide: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9.5 9.5a2.5 2.5 0 1 1 3.500 2.300c-1 .5-1 1-1 1.700M12 17h.01',
  recu: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6', accueil: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', profil: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 21c0-9 16-9 16 0', moto: 'M9 17a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM21 17a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM9 17h6l2-9h-3M3 13c1-3 6-3 8 0l2 4M4 9h6',
  sac: 'M5 8h14l1 13H4zM8.5 10V7a3.5 3.5 0 0 1 7 0v3', table: 'M3 9h18M12 9v11M8 20h8M5 13v7M19 13v7', promo: 'M3 12V4h8l10 10-7 7zM7.5 8h.01', viser: 'M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM12 2v3M12 19v3M2 12h3M19 12h3', etoile: 'M12 3l2.700 5.800 6.300.800-4.600 4.400 1.200 6.300L12 17.200 6.400 20.300l1.200-6.300L3 9.600l6.300-.800z',
} as const;
export type NomIcone = keyof typeof TRACES;
export const Icone = ({ nom, couleur = C.bordeaux, taille = 22, plein }: { nom: NomIcone; couleur?: string; taille?: number; plein?: string }) => (
  <Svg width={taille} height={taille} viewBox="0 0 24 24" fill={plein ?? 'none'} stroke={couleur} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><Path d={TRACES[nom]} /></Svg>
);

type Genre = 'normal' | 'aide' | 'gras' | 'titre' | 'titre1' | 'titre2';
const genres = StyleSheet.create({
  normal: { fontFamily: P.normal, fontSize: 15, lineHeight: 21, color: C.texte }, aide: { fontFamily: P.normal, fontSize: 14, lineHeight: 19, color: C.gris }, gras: { fontFamily: P.gras, fontSize: 16, lineHeight: 22, color: C.texte },
  titre: { fontFamily: P.titre, fontSize: 22, lineHeight: 27, color: C.texte }, titre1: { fontFamily: P.titre, fontSize: 25, lineHeight: 30, color: C.texte }, titre2: { fontFamily: P.titre, fontSize: 18, lineHeight: 24, color: C.texte },
});
export const T = ({ g = 'normal', c, style, ...r }: TextProps & { g?: Genre; c?: string }) => <Text accessibilityRole={g.startsWith('titre') ? 'header' : undefined} {...r} style={[genres[g], c ? { color: c } : null, style]} />;

export function Bouton({ titre, onPress, clair, occupe, inactif, style, droite }: { titre: string; onPress: () => void; clair?: boolean; occupe?: boolean; inactif?: boolean; style?: StyleProp<ViewStyle>; droite?: string }) {
  const bloque = !!(occupe || inactif), couleur = inactif ? C.texte2 : clair ? C.bordeaux : C.blanc;
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: bloque, busy: !!occupe }} disabled={bloque} onPress={onPress} style={({ pressed }) => [s.bouton, { backgroundColor: inactif ? '#E6DCD8' : clair ? C.sable : C.bordeaux, opacity: pressed ? 0.85 : 1 }, droite ? { justifyContent: 'space-between' } : null, style]}>
      {occupe ? <ActivityIndicator color={couleur} /> : <><Text style={[s.boutonTexte, { color: couleur }]}>{titre}</Text>{droite && <Text style={[s.boutonTexte, { color: couleur }]}>{droite}</Text>}</>}
    </Pressable>
  );
}
export const Lien = ({ titre, onPress, couleur = C.bordeaux }: { titre: string; onPress: () => void; couleur?: string }) => <Pressable accessibilityRole="button" onPress={onPress} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ fontFamily: P.demi, fontSize: 15, color: couleur }}>{titre}</Text></Pressable>;
export const BoutonRond = ({ icone, etiquette, onPress, fond = C.sable, plein }: { icone: NomIcone; etiquette: string; onPress: () => void; fond?: string; plein?: string }) => <Pressable accessibilityRole="button" accessibilityLabel={etiquette} onPress={onPress} style={[s.rond, { backgroundColor: fond }]}><Icone nom={icone} plein={plein} /></Pressable>;
export function Quantite({ n, changer, min = 0, quoi }: { n: number; changer: (n: number) => void; min?: number; quoi: string }) {
  const bouton = (signe: string, valeur: number, nom: string) => <Pressable accessibilityRole="button" accessibilityLabel={`${nom}, ${quoi}`} disabled={valeur < min} onPress={() => changer(valeur)} style={[s.rond, { backgroundColor: C.sable, opacity: valeur < min ? 0.45 : 1 }]}><Text style={{ fontFamily: P.gras, fontSize: 21, color: C.bordeaux }}>{signe}</Text></Pressable>;
  return <View style={[s.ligne, { gap: 8 }]}>{bouton('−', n - 1, 'Retirer un')}<View key={n} {...anime('bond')}><T g="gras" style={{ minWidth: 22, textAlign: 'center' }}>{n}</T></View>{bouton('+', n + 1, 'Ajouter un')}</View>;
}
export function Pastilles<V extends string>({ choix, valeur, changer, defiler }: { choix: readonly (V | { valeur: V; titre: string })[]; valeur: V | null; changer: (v: V) => void; defiler?: boolean }) {
  const boutons = choix.map((x) => {
    const o = typeof x === 'string' ? { valeur: x, titre: x as string } : x, on = o.valeur === valeur;
    return <Pressable key={o.valeur} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => changer(o.valeur)} style={[s.pastille, on && { backgroundColor: C.bordeaux, borderColor: C.bordeaux }]}><Text style={{ fontFamily: P.demi, fontSize: 15, color: on ? C.blanc : C.texte }}>{o.titre}</Text></Pressable>;
  });
  return defiler ? <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }}>{boutons}</ScrollView> : <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{boutons}</View>;
}
export const Champ = ({ titre, style, ...r }: TextInputProps & { titre: string }) => <View style={{ gap: 6 }}><T style={{ fontFamily: P.demi }}>{titre}</T><TextInput accessibilityLabel={titre} placeholderTextColor={C.gris} {...r} style={[s.champ, r.multiline && { height: 100, paddingTop: 12, textAlignVertical: 'top' }, style]} /></View>;
export const Case = ({ coche, changer, children, droite, rond }: { coche: boolean; changer: () => void; children: ReactNode; droite?: string; rond?: boolean }) => (
  <Pressable accessibilityRole={rond ? 'radio' : 'checkbox'} accessibilityState={{ checked: coche }} onPress={changer} style={[s.ligne, { gap: 12, minHeight: 46 }]}>
    <View style={[s.case, rond && { borderRadius: 12 }, coche && { backgroundColor: C.bordeaux, borderColor: C.bordeaux }]}>{coche && <View {...anime('coche')}><Icone nom="coche" couleur={C.blanc} taille={15} /></View>}</View>
    <View style={{ flex: 1 }}>{typeof children === 'string' ? <T style={{ fontSize: 16 }}>{children}</T> : children}</View>
    {droite && <T style={{ fontFamily: P.demi, color: C.texte2 }}>{droite}</T>}
  </Pressable>
);
export const Note = ({ children, ton = 'info' }: { children: ReactNode; ton?: 'info' | 'erreur' }) => <View {...anime('monter')} accessibilityLiveRegion="polite" style={[s.note, ton === 'erreur' && { backgroundColor: '#F6DAD5' }]}>{typeof children === 'string' ? <T c={C.bordeauxFonce} style={{ fontSize: 14 }}>{children}</T> : children}</View>;
export const Vignette = ({ nom, taille = 84, fond = C.orangeClair }: { nom: string; taille?: number; fond?: string }) => <View {...anime('photo')} style={{ width: taille, height: taille, borderRadius: 18, backgroundColor: fond, overflow: 'hidden' }}><Image source={photo(nom)} resizeMode="cover" style={{ width: taille, height: taille }} /></View>;
/** Logo entier sur fond blanc, posé sur la photo ou à côté du nom. */
export const Logo = ({ chemin, taille, style }: { chemin: string; taille: number; style?: object }) => <View style={[{ width: taille, height: taille, borderRadius: taille * 0.28, backgroundColor: C.blanc, borderWidth: 1, borderColor: C.sable, overflow: 'hidden' }, style]}><Image source={photo(chemin)} resizeMode="contain" style={{ width: '100%', height: '100%' }} /></View>;
export const Montant = ({ titre, valeur, total }: { titre: string; valeur: string; total?: boolean }) => <View style={[s.ligne, { justifyContent: 'space-between' }, total && s.total]}><T style={total && { fontFamily: P.gras, fontSize: 19 }}>{titre}</T><T style={total && { fontFamily: P.gras, fontSize: 19 }}>{valeur}</T></View>;
export const LigneMenu = ({ icone, titre, detail, vers }: { icone: NomIcone; titre: string; detail?: string; vers: Href }) => <Pressable accessibilityRole="link" onPress={() => router.push(vers)} style={[s.ligne, s.menu]}><Icone nom={icone} /><T style={{ flex: 1, fontFamily: P.demi, fontSize: 16 }}>{titre}</T>{detail && <T g="aide">{detail}</T>}<Icone nom="suite" couleur={C.gris} taille={18} /></Pressable>;

export const revenir = (repli: Href = '/') => (router.canGoBack() ? router.back() : router.replace(repli));
/** Structure commune : titre avec retour, contenu qui défile, bas fixe. */
export function Ecran({ titre, children, bas, retour = true, repli, marges = true, onglet, largeur = 620 }: { largeur?: number; titre?: string; children: ReactNode; bas?: ReactNode; retour?: boolean; repli?: Href; marges?: boolean; onglet?: boolean }) {
  // Dans un onglet, la barre du bas gère déjà la marge du téléphone.
  const insets = useSafeAreaInsets(), m = { top: insets.top, bottom: onglet ? 0 : insets.bottom }, large = useLarge();
  const cadre: ViewStyle | null = large ? { width: '100%', maxWidth: largeur + 40, alignSelf: 'center' } : null;
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: C.blanc }}>
      {titre != null && <View style={[s.ligne, { gap: 12, paddingTop: m.top + 14, paddingHorizontal: 20, paddingBottom: 10 }, cadre, large && { paddingTop: 28 }]}>{retour && <BoutonRond icone="retour" etiquette="Retour" onPress={() => revenir(repli)} />}<T g="titre" style={{ flex: 1 }}>{titre}</T></View>}
      <ScrollView {...anime('ecran')} keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, ...cadre, paddingHorizontal: marges ? 20 : 0, paddingTop: titre != null ? 8 : marges ? m.top + 16 : 0, paddingBottom: (large ? 56 : 24) + (bas ? 0 : m.bottom) }}>{children}</ScrollView>
      {bas && <View {...anime('tiroir')} style={[s.bas, { paddingBottom: m.bottom + 16 }]}><View style={[{ gap: 10 }, large && { width: '100%', maxWidth: largeur, alignSelf: 'center' }]}>{bas}</View></View>}
    </KeyboardAvoidingView>
  );
}
export const Attente = ({ erreur, reessayer }: { erreur?: string; reessayer: () => void }) => <View style={{ flex: 1, minHeight: 220, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24 }}>{erreur ? <><T style={{ textAlign: 'center' }}>{erreur}</T><Bouton clair titre="Réessayer" onPress={reessayer} /></> : <ActivityIndicator size="large" color={C.bordeaux} accessibilityLabel="Chargement" />}</View>;

/** Forme grise affichée pendant le chargement d'une liste de restaurants. */
export const Fantomes = () => { const large = useLarge(); return <View accessibilityLabel="Chargement" style={{ flexDirection: 'row', flexWrap: 'wrap', margin: large ? -12 : 0, rowGap: 14 }}>{[0, 1, 2, 3].map((i) => <View key={i} {...anime('os')} style={large ? { width: '25%', padding: 12, gap: 12 } : [s.ligne, { width: '100%', gap: 14 }]}><View style={large ? { aspectRatio: 1.35, borderRadius: 20, backgroundColor: C.fond } : { width: 80, height: 80, borderRadius: 18, backgroundColor: C.fond }} /><View style={[{ gap: 8 }, !large && { flex: 1 }]}><View style={{ height: 16, width: '60%', borderRadius: 8, backgroundColor: C.fond }} /><View style={{ height: 13, width: '85%', borderRadius: 7, backgroundColor: C.fond }} /></View></View>)}</View>; };

interface Question { titre: string; texte: string; oui: string; non?: string }
const ContexteQuestion = createContext<(q: Question) => Promise<boolean>>(async () => false);
export const useConfirmer = () => useContext(ContexteQuestion);
export function FournisseurQuestion({ children }: { children: ReactNode }) {
  const [q, setQ] = useState<Question | null>(null), reponse = useRef<(v: boolean) => void>(() => {});
  const fermer = (v: boolean) => { setQ(null); reponse.current(v); };
  return (
    <ContexteQuestion.Provider value={(x) => new Promise((r) => { reponse.current = r; setQ(x); })}>
      {children}
      <Modal visible={!!q} transparent animationType="fade" onRequestClose={() => fermer(false)}>
        <View style={s.voile}><View {...anime('fenetre')} style={s.fenetre}><T g="titre">{q?.titre}</T><T>{q?.texte}</T><Bouton titre={q?.oui ?? ''} onPress={() => fermer(true)} /><Bouton clair titre={q?.non ?? 'Annuler'} onPress={() => fermer(false)} /></View></View>
      </Modal>
    </ContexteQuestion.Provider>
  );
}
export const s = StyleSheet.create({
  ligne: { flexDirection: 'row', alignItems: 'center' }, bouton: { minHeight: 50, borderRadius: 14, paddingHorizontal: 20, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 }, boutonTexte: { fontFamily: P.gras, fontSize: 16, textAlign: 'center' },
  rond: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' }, pastille: { minHeight: 44, borderRadius: 22, borderWidth: 1.5, borderColor: C.bord, paddingHorizontal: 16, justifyContent: 'center', backgroundColor: C.blanc },
  champ: { height: 50, borderWidth: 1.5, borderColor: C.bord, borderRadius: 14, paddingHorizontal: 14, fontFamily: P.normal, fontSize: 16, color: C.texte, backgroundColor: C.blanc }, case: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: C.bord, alignItems: 'center', justifyContent: 'center' },
  note: { borderRadius: 14, backgroundColor: C.sable, paddingHorizontal: 14, paddingVertical: 12 }, total: { borderTopWidth: 1, borderTopColor: C.ligne, paddingTop: 10, marginTop: 4 }, menu: { gap: 14, minHeight: 52, borderBottomWidth: 1, borderBottomColor: C.ligne },
  bas: { paddingHorizontal: 20, paddingTop: 14, gap: 10, borderTopWidth: 1, borderTopColor: C.ligne, backgroundColor: C.blanc }, voile: { flex: 1, backgroundColor: 'rgba(43,21,18,.5)', justifyContent: 'center', padding: 24, alignItems: 'center' }, fenetre: { backgroundColor: C.blanc, borderRadius: 24, padding: 22, gap: 14, width: '100%', maxWidth: 420 },
  separe: { borderBottomWidth: 1, borderBottomColor: C.ligne },
});
