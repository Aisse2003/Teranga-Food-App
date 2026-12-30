import { useEffect, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react';
import { api, role, session, STATUTS, ton } from './api';

const TRACES: Record<string, string> = {
  accueil: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', liste: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01', menu: 'M6 3v7a2 2 0 0 0 4 0V3M8 12v9M17 3c-3 2-3 8 0 9v9', table: 'M3 9h18M12 9v11M8 20h8M5 13v7M19 13v7', heure: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2',
  argent: 'M3 6h18v12H3zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z', equipe: 'M9 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM3 20c0-7 12-7 12 0M16 5a3 3 0 0 1 0 6M17 14c3 0 4 3 4 6', direct: 'M12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM7 7a7 7 0 0 0 0 10M17 7a7 7 0 0 1 0 10', carte: 'M12 21s7-6 7-11a7 7 0 0 0-14 0c0 5 7 11 7 11zM12 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z', valide: 'M5 12l5 5 9-10', aide: 'M4 5h16v11H9l-5 4z', contenu: 'M3 12V4h8l10 10-7 7zM7.500 8h.01', journal: 'M6 3h12v18H6zM9 8h6M9 12h6M9 16h4',
};
export const Icone = ({ nom }: { nom: string }) => <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={TRACES[nom]} /></svg>;
export const Bouton = ({ clair, petit, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { clair?: boolean; petit?: boolean }) => <button type="button" {...p} className={`b${clair ? ' clair' : ''}${petit ? ' petit' : ''}`} />;
export const Champ = ({ titre, ...p }: InputHTMLAttributes<HTMLInputElement> & { titre: string }) => <label className="champ">{titre}<input {...p} /></label>;
export const Liste = ({ titre, choix, valeur, changer }: { titre: string; choix: string[]; valeur: string; changer: (v: string) => void }) => <label className="champ">{titre}<select value={valeur} onChange={(e) => changer(e.target.value)}>{choix.map((c) => <option key={c}>{c}</option>)}</select></label>;
export const Pastilles = ({ choix, valeur, changer }: { choix: string[]; valeur: string; changer: (v: string) => void }) => <div className="pastilles">{choix.map((c) => <button type="button" key={c} aria-pressed={c === valeur} onClick={() => changer(c)}>{c}</button>)}</div>;
export const Bascule = ({ oui, changer, children, etiquette }: { oui: boolean; changer: (v: boolean) => void; children?: ReactNode; etiquette?: string }) => <button type="button" className="bascule" role="switch" aria-checked={oui} aria-label={etiquette} onClick={() => changer(!oui)}><i />{children}</button>;
export const Etat = ({ s }: { s: string }) => <span className={`etat ${ton(s)}`}>{STATUTS[s] ?? s}</span>;
export const Stat = ({ titre, valeur, detail }: { titre: string; valeur: ReactNode; detail?: string }) => <div className="stat"><p>{titre}</p><p className="chiffre">{valeur}</p><p>{detail}</p></div>;
export const Erreur = ({ children }: { children?: string }) => (children ? <p className="note erreur" role="alert" style={{ marginBottom: 16 }}>{children}</p> : null);
export const Page = ({ titre, sous, droite, erreur, pret = true, children }: { titre: string; sous?: string; droite?: ReactNode; erreur?: string; pret?: boolean; children?: ReactNode }) => <><div className="tete"><div><h1>{titre}</h1>{sous && <p>{sous}</p>}</div>{droite}</div><Erreur>{erreur}</Erreur>{pret ? children : !erreur && <p className="aide">Chargement…</p>}</>;
export function Tableau({ tetes, lignes, vide = 'Rien à afficher pour le moment.', nombres = [] }: { tetes: string[]; lignes: { cle: string | number; cases: ReactNode[]; choisie?: boolean }[]; vide?: string; nombres?: number[] }) {
  if (!lignes.length) return <p className="aide">{vide}</p>;
  const c = (i: number) => (nombres.includes(i) ? 'n' : undefined);
  return <div className="tableau"><table><thead><tr>{tetes.map((t, i) => <th key={i} className={c(i)}>{t}</th>)}</tr></thead><tbody>{lignes.map((l) => <tr key={l.cle} className={l.choisie ? 'choisie' : undefined}>{l.cases.map((x, i) => <td key={i} className={c(i)}>{x}</td>)}</tr>)}</tbody></table></div>;
}
export function Fenetre({ titre, fermer, children }: { titre: string; fermer: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return <dialog ref={ref} onCancel={(e) => { e.preventDefault(); fermer(); }} aria-label={titre}><div className="pile"><div className="rang entre"><h2>{titre}</h2><Bouton clair petit className="sans-impression" onClick={fermer}>Fermer</Bouton></div>{children}</div></dialog>;
}
/** Bouton qui demande une confirmation avant une action importante. */
export function Confirmer({ titre, texte, oui, action, ...p }: { titre: string; texte: string; oui: string; action: () => void } & ButtonHTMLAttributes<HTMLButtonElement> & { clair?: boolean; petit?: boolean }) {
  const [ouvert, setOuvert] = useState(false);
  return <><Bouton {...p} onClick={() => setOuvert(true)} />{ouvert && <Fenetre titre={titre} fermer={() => setOuvert(false)}><p>{texte}</p><Bouton onClick={() => { setOuvert(false); action(); }}>{oui}</Bouton></Fenetre>}</>;
}
export function useAdresse() {
  const lire = () => window.location.hash.replace(/^#\/?/, '').split('/'), [a, setA] = useState(lire);
  useEffect(() => { const f = () => { setA(lire()); window.scrollTo(0, 0); }; window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f); }, []);
  return a;
}
export interface Onglet { cle: string; titre: string; icone: string; droit?: string; nombre?: number }
export function Cadre({ nom, sous, compte, onglets, actif, sortir, children }: { nom: string; sous: string; compte: { nom: string; fonction: string; droits: string[] }; onglets: Onglet[]; actif: string; sortir: () => void; children: ReactNode }) {
  const quitter = async () => { await api('POST', '/pro/deconnexion').catch(() => {}); session.effacer(); sortir(); };
  return (
    <div className={`cadre ${role}`}>
      <div className="menu"><div className="marque"><img src={`${import.meta.env.BASE_URL}icone.png`} alt="Teranga Food" /><span><b>{nom}</b><small>{sous}</small></span></div>
        <nav aria-label="Menu principal">{onglets.filter((o) => peut(compte.droits, o.droit)).map((o) => <a key={o.cle} href={`#/${o.cle}`} aria-current={o.cle === actif ? 'page' : undefined}><Icone nom={o.icone} />{o.titre}{!!o.nombre && <span>{o.nombre}</span>}</a>)}</nav>
        <div className="compte"><span>{compte.nom}, {compte.fonction.toLowerCase()}</span><button type="button" onClick={quitter}>Se déconnecter</button></div></div>
      <main>{children}</main>
    </div>
  );
}
export const peut = (droits: string[], d?: string) => !d || droits.includes('*') || droits.includes(d);
