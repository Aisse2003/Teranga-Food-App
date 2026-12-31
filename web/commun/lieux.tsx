import { useState } from 'react';
import { useApi } from './api';

interface Lieux { regions: Record<string, Record<string, string[]>>; villes: string[]; }
const options = (l: string[]) => l.map((x) => <option key={x}>{x}</option>);

/** Région, département, puis commune : le champ « commune » vient toujours de la liste officielle. */
export function ChoixCommune({ changer }: { changer?: (commune: string) => void }) {
  const { d, erreur } = useApi<Lieux>('/lieux'), [region, setRegion] = useState(''), [departement, setDepartement] = useState(''), [commune, setCommune] = useState('');
  const departements = d?.regions[region] ?? {}, mettre = (c: string) => { setCommune(c); changer?.(c); };
  return <>
    <label className="champ">Région<select required value={region} onChange={(e) => { setRegion(e.target.value); setDepartement(''); mettre(''); }}><option value="">{erreur || 'Choisir'}</option>{options(Object.keys(d?.regions ?? {}))}</select></label>
    <label className="champ">Département<select required disabled={!region} value={departement} onChange={(e) => { setDepartement(e.target.value); mettre(''); }}><option value="">Choisir</option>{options(Object.keys(departements))}</select></label>
    <label className="champ">Commune<select name="commune" required disabled={!departement} value={commune} onChange={(e) => mettre(e.target.value)}><option value="">Choisir</option>{options((departements[departement] ?? []).filter((c) => !d!.villes.includes(c)))}</select></label>
  </>;
}
export function ListeCommunes({ id }: { id: string }) {
  const { d } = useApi<Lieux>('/lieux');
  return <datalist id={id}>{Object.values(d?.regions ?? {}).flatMap((x) => Object.entries(x)).flatMap(([dep, l]) => l.filter((c) => !d!.villes.includes(c)).map((c) => <option key={c} value={c}>{dep}</option>))}</datalist>;
}
