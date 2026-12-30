import { router } from 'expo-router';
import { createContext, useContext, useRef, useState, type ReactNode } from 'react';
import { Image, Linking, Modal, Platform, Pressable, View } from 'react-native';
import { SERVEUR, useDonnees } from './api';
import { francs } from './format';
import { C } from './theme';
import type { PaiementEnCours } from './types';
import { Bouton, Champ, Icone, Note, s, T, type NomIcone } from './ui';

interface Moyen { nom: string; detail: string; icone: NomIcone; fond: string; logo?: string }
const MOYENS: Moyen[] = [
  { nom: 'Wave', detail: 'Validation dans l’application Wave', icone: 'telephone', fond: '#1B6FA8', logo: 'wave' },
  { nom: 'Orange Money', detail: 'Validation sur votre téléphone', icone: 'telephone', fond: '#2B2B2B', logo: 'orange-money' },
  { nom: 'Carte bancaire', detail: 'Page sécurisée du prestataire', icone: 'carte', fond: '#4A3F8F', logo: 'carte' },
  { nom: 'Espèces', detail: 'À la remise du repas', icone: 'billet', fond: '#1E6B45' },
];
/** Logo officiel s'il est déposé dans server/photos/operateurs, sinon un pictogramme neutre. */
function Vignette({ moyen, logos, taille = 44 }: { moyen: Moyen; logos: string[]; taille?: number }) {
  const logo = moyen.logo && logos.includes(moyen.logo);
  return <View style={{ width: taille, height: taille, borderRadius: 12, overflow: 'hidden', backgroundColor: logo ? C.blanc : moyen.fond, alignItems: 'center', justifyContent: 'center' }}>{logo ? <Image source={{ uri: `${SERVEUR}/api/photos/operateurs/${moyen.logo}.png` }} resizeMode="contain" style={{ width: taille, height: taille }} /> : <Icone nom={moyen.icone} couleur={C.blanc} taille={taille * 0.55} />}</View>;
}
const useLogos = () => useDonnees<string[]>('/operateurs').donnees ?? [];

/** simule : démonstration. en_ligne : page du prestataire. especes : aucun prestataire branché. Vide tant que le serveur n'a pas répondu. */
export const useModePaiement = () => useDonnees<{ paiement: 'simule' | 'en_ligne' | 'especes' }>('/sante').donnees?.paiement;
type AOuvrir = Pick<PaiementEnCours, 'reference' | 'adresse'>;
/** Le serveur répond par une page de paiement au lieu de la commande quand il faut payer d'abord. */
export const estAPayer = (r: object): r is { paiement: AOuvrir } => 'paiement' in r;
/** Sur le Web, la page de paiement remplace l'application puis y ramène. Sur téléphone, elle s'ouvre à côté et l'application attend. */
export function allerPayer({ reference, adresse }: AOuvrir) {
  if (Platform.OS === 'web' && adresse) return window.location.assign(adresse);
  router.replace(`/payer/${reference}`);
  if (adresse) Linking.openURL(adresse).catch(() => {}); // le bouton de l'écran d'attente permet de réessayer
}

export function ChoixMoyen({ valeur, changer, sans, seul }: { valeur: string; changer: (v: string) => void; sans?: string; seul?: string }) {
  const logos = useLogos();
  return (
    <View accessibilityRole="radiogroup" style={{ gap: 10 }}>{MOYENS.filter((m) => m.nom !== sans && (!seul || m.nom === seul)).map((m) => { const on = m.nom === valeur; return (
      <Pressable key={m.nom} accessibilityRole="radio" accessibilityLabel={m.nom} accessibilityState={{ checked: on }} onPress={() => changer(m.nom)} style={[s.ligne, { gap: 14, minHeight: 68, paddingHorizontal: 12, borderRadius: 16, borderWidth: 2, borderColor: on ? C.bordeaux : '#D9CCC7', backgroundColor: on ? C.sable : C.blanc }]}>
        <Vignette moyen={m} logos={logos} /><View style={{ flex: 1 }}><T g="gras">{m.nom}</T><T g="aide">{m.detail}</T></View><View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: on ? 7 : 2, borderColor: on ? C.bordeaux : C.bord }} />
      </Pressable>); })}</View>
  );
}

interface Demande { moyen: string; montant: number; telephone: string }
const Contexte = createContext<(d: Demande) => Promise<boolean>>(null!);
/** Démonstration seulement : joue le prestataire, et répond true si le paiement est « validé ». */
export const usePaiement = () => useContext(Contexte);
export function FournisseurPaiement({ children }: { children: ReactNode }) {
  const [d, setD] = useState<Demande | null>(null), [numero, setNumero] = useState(''), [envoye, setEnvoye] = useState(false), reponse = useRef<(v: boolean) => void>(() => {});
  const fermer = (v: boolean) => { setD(null); reponse.current(v); }, chiffres = numero.replace(/\D/g, ''), valable = /^(221)?7\d{8}$/.test(chiffres), mobile = d?.moyen !== 'Carte bancaire';
  return (
    <Contexte.Provider value={(x) => (x.moyen === 'Espèces' ? Promise.resolve(true) : new Promise((r) => { reponse.current = r; setNumero(x.telephone.replace(/^\+221/, '')); setEnvoye(false); setD(x); }))}>
      {children}
      <Modal visible={!!d} transparent animationType="fade" onRequestClose={() => fermer(false)}>
        <View style={s.voile}>{d && <Contenu d={d}>
          {mobile && !envoye ? <>
            <Champ titre={`Numéro ${d.moyen}`} value={numero} onChangeText={setNumero} keyboardType="phone-pad" placeholder="77 000 00 00" />
            <Bouton titre="Envoyer la demande" inactif={!valable} onPress={() => setEnvoye(true)} />
          </> : <>
            <T>{mobile ? `Demande envoyée au ${numero.trim()}. Dans la vraie version, le client la valide sur son téléphone avec ${d.moyen}.` : 'Dans la vraie version, la page sécurisée du prestataire s’ouvre ici. Teranga Food ne voit jamais le numéro de la carte.'}</T>
            <Bouton titre="Simuler un paiement réussi" onPress={() => fermer(true)} /><Bouton clair titre="Simuler un paiement refusé" onPress={() => fermer(false)} />
          </>}
          <Pressable accessibilityRole="button" onPress={() => fermer(false)} style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}><T c={C.bordeaux} style={{ fontWeight: '600' }}>Changer de moyen de paiement</T></Pressable>
        </Contenu>}</View>
      </Modal>
    </Contexte.Provider>
  );
}
function Contenu({ d, children }: { d: Demande; children: ReactNode }) {
  const logos = useLogos(), m = MOYENS.find((x) => x.nom === d.moyen)!;
  return <View style={s.fenetre}><View style={[s.ligne, { gap: 14 }]}><Vignette moyen={m} logos={logos} taille={52} /><View style={{ flex: 1 }}><T g="titre2">Payer avec {m.nom}</T><T g="titre1" c={C.bordeaux}>{francs(d.montant)}</T></View></View><Note>{`Simulation : aucun lien avec ${m.nom === 'Carte bancaire' ? 'une banque' : m.nom}, rien n’est débité.`}</Note>{children}</View>;
}
