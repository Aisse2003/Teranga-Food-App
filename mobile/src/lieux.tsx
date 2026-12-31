import { useState } from 'react';
import { View } from 'react-native';
import { useDonnees } from './api';
import { CENTRES } from './carte-types';
import { Attente, Pastilles, T } from './ui';

type Point = [number, number];
interface Lieux { regions: Record<string, Record<string, string[]>>; villes: string[]; centres: Record<string, Point>; }
export interface Lieu3 { region: string; departement: string; ville: string }
export const PARTOUT: Lieu3 = { region: '', departement: '', ville: '' };
export const useLieux = () => useDonnees<Lieux>('/lieux');

/** Centre d'une commune sur la carte, sinon celui du chef-lieu de son département. */
export function centreDe(l: Lieux | undefined, commune: string | null) {
  if (!commune) return undefined;
  const c = l?.centres[commune] ?? l?.centres[Object.values(l.regions).flatMap((d) => Object.entries(d)).find(([, x]) => x.includes(commune))?.[0] ?? ''];
  return CENTRES[commune] ?? (c && { latitude: c[0], longitude: c[1] });
}
/** Région, puis département, puis commune. « filtre » garde les grandes villes entières et permet de s'arrêter avant la commune. */
export function ChoixLieu({ valeur, changer, filtre }: { valeur: Lieu3; changer: (l: Lieu3) => void; filtre?: boolean }) {
  const { donnees: l, erreur, recharger } = useLieux();
  if (!l) return <Attente erreur={erreur} reessayer={recharger} />;
  const departements = l.regions[valeur.region] ?? {}, communes = (departements[valeur.departement] ?? []).filter((c) => filtre || !l.villes.includes(c));
  const rang = (titre: string, choix: string[], v: string, mettre: (x: string) => void, tout?: string) => !!choix.length && (
    <View style={{ gap: 6 }}><T g="aide" style={filtre && { paddingHorizontal: 20 }}>{titre}</T>
      <Pastilles defiler={filtre} choix={[...(filtre && tout ? [{ valeur: '', titre: tout }] : []), ...choix.map((c) => ({ valeur: c, titre: filtre && titre === 'Commune' && l.villes.includes(c) ? `${c}, toute la ville` : c }))]} valeur={v} changer={mettre} /></View>);
  return (
    <View style={{ gap: 12 }}>
      {rang('Région', Object.keys(l.regions), valeur.region, (region) => changer({ ...PARTOUT, region }), 'Tout le Sénégal')}
      {rang('Département', Object.keys(departements), valeur.departement, (departement) => changer({ ...valeur, departement, ville: '' }), 'Tous')}
      {rang('Commune', communes, valeur.ville, (ville) => changer({ ...valeur, ville }), 'Toutes')}
    </View>
  );
}
/** Choix d'une seule commune : celles déjà desservies d'abord, puis tout le pays. */
export function ChoixCommune({ valeur, changer }: { valeur: string | null; changer: (c: string) => void }) {
  const servies = useDonnees<string[]>('/communes'), [autre, setAutre] = useState(false), [l, setL] = useState(PARTOUT);
  if (!servies.donnees) return <Attente erreur={servies.erreur} reessayer={servies.recharger} />;
  const liste = servies.donnees.slice(0, 12), ouvert = autre || !liste.length;
  return (
    <View style={{ gap: 14 }}>
      {!!liste.length && <Pastilles choix={[...liste.map((c) => ({ valeur: c, titre: c })), { valeur: '', titre: 'Une autre commune' }]} valeur={ouvert ? '' : valeur} changer={(c) => { setAutre(!c); changer(c); }} />}
      {ouvert && <ChoixLieu valeur={l} changer={(x) => { setL(x); changer(x.ville); }} />}
    </View>
  );
}
