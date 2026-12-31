import { useState, type ChangeEvent } from 'react';
import qrcode from 'qrcode-generator';
import { api, aujourdhui, photo, reduirePhoto, role, telecharger, useApi } from './api';
import { Bouton, Champ, Erreur, Fenetre } from './ui';

/** Choix d'une période, puis téléchargement d'un fichier Excel (CSV). */
export function Telechargement({ titre, url, nom, tetes, ligne }: { titre: string; url: string; nom: string; tetes: string[]; ligne: (x: any) => unknown[] }) {
  const [ouvert, setOuvert] = useState(false), [du, setDu] = useState(aujourdhui(-6)), [au, setAu] = useState(aujourdhui()), [erreur, setErreur] = useState('');
  const lancer = async () => { setErreur(''); try { const l = await api<any[]>('GET', `${url}?du=${du}&au=${au}`); if (!l.length) return setErreur('Aucune commande sur cette période.'); telecharger(`${nom} ${du} au ${au}`, tetes, l.map(ligne)); setOuvert(false); } catch (e: any) { setErreur(e.message); } };
  return <><Bouton clair onClick={() => setOuvert(true)}>{titre}</Bouton>{ouvert && <Fenetre titre={titre} fermer={() => setOuvert(false)}><div className="grille" style={{ gridTemplateColumns: '1fr 1fr' }}><Champ titre="Du" type="date" value={du} max={au} onChange={(e) => setDu(e.target.value)} /><Champ titre="Au" type="date" value={au} min={du} onChange={(e) => setAu(e.target.value)} /></div><p className="aide">Le fichier s’ouvre dans Excel.</p><Erreur>{erreur}</Erreur><Bouton disabled={!du || !au} onClick={lancer}>Télécharger</Bouton></Fenetre>}</>;
}
export function ChampPhoto({ valeur, changer }: { valeur: string; changer: (v: string) => void }) {
  const [etat, setEtat] = useState('');
  const envoyer = async (f?: File) => { if (!f) return; setEtat('Envoi en cours…'); try { changer((await api('POST', '/pro/admin/photos', { image: await reduirePhoto(f) })).illustration); setEtat(''); } catch (e: any) { setEtat(e.message); } };
  return <div className="pile serre"><img className="photo" src={photo(valeur)} alt="" style={{ width: '100%', height: 150 }} /><label className="champ">{etat || 'Changer la photo'}<input type="file" accept="image/jpeg,image/png,image/webp" style={{ paddingTop: 9 }} onChange={(e) => envoyer(e.target.files?.[0])} /></label></div>;
}
const qr = (texte: string) => { const q = qrcode(0, 'M'); q.addData(texte); q.make(); return q.createDataURL(5, 8); };
export function DoubleConnexion({ active, apres }: { active: boolean; apres: () => void }) {
  const [d, setD] = useState<{ secret: string; lien: string } | null>(null), [arret, setArret] = useState(false), [saisie, setSaisie] = useState(''), [erreur, setErreur] = useState('');
  const faire = async (f: () => Promise<any>) => { setErreur(''); try { await f(); } catch (e: any) { setErreur(e.message); } }, fin = () => { setD(null); setArret(false); setSaisie(''); apres(); };
  return <section className="boite"><div className="rang entre enroule"><div><h2>Double connexion</h2><p className="aide">{active ? 'Activée : un code de votre téléphone est demandé en plus du mot de passe.' : 'Protégez votre compte avec un code de votre téléphone, en plus du mot de passe.'}</p></div>{active ? <Bouton clair onClick={() => { setErreur(''); setArret(true); }}>Arrêter</Bouton> : <Bouton onClick={() => faire(async () => setD(await api('POST', '/pro/double/preparer', { role })))}>Activer</Bouton>}</div>{!d && !arret && <Erreur>{erreur}</Erreur>}
    {d && <Fenetre titre="Activer la double connexion" fermer={() => { setD(null); setErreur(''); }}><p>1. Installez Google Authenticator ou une application semblable sur votre téléphone.</p><p>2. Dans cette application, scannez ce QR code.</p><img src={qr(d.lien)} alt="QR code de la double connexion" style={{ width: 210, justifySelf: 'center' }} /><p className="aide">Ou saisissez cette clé : <b style={{ wordBreak: 'break-all' }}>{d.secret}</b></p><Champ titre="3. Entrez le code à 6 chiffres affiché" inputMode="numeric" value={saisie} onChange={(e) => setSaisie(e.target.value.replace(/\D/g, '').slice(0, 6))} /><Erreur>{erreur}</Erreur><Bouton disabled={saisie.length !== 6} onClick={() => faire(async () => { await api('POST', '/pro/double/activer', { role, code: saisie }); fin(); })}>Activer</Bouton></Fenetre>}
    {arret && <Fenetre titre="Arrêter la double connexion ?" fermer={() => setArret(false)}><Champ titre="Votre mot de passe" type="password" autoComplete="current-password" value={saisie} onChange={(e) => setSaisie(e.target.value)} /><Erreur>{erreur}</Erreur><Bouton disabled={!saisie} onClick={() => faire(async () => { await api('POST', '/pro/double/arreter', { role, motDePasse: saisie }); fin(); })}>Arrêter</Bouton></Fenetre>}</section>;
}
/** Plusieurs cuisines au choix, cinq au plus. La première choisie s'affiche en premier. */
export function ChoixCuisines({ valeur, changer }: { valeur: string[]; changer: (v: string[]) => void }) {
  const liste: string[] = useApi('/categories').d?.restaurants ?? [];
  return <fieldset className="groupe"><legend>Types de cuisine</legend><p className="aide">Choisissez-en un ou plusieurs, cinq au plus.</p><div className="pastilles">{liste.map((c) => { const on = valeur.includes(c); return <button type="button" key={c} aria-pressed={on} disabled={!on && valeur.length >= 5} onClick={() => changer(on ? valeur.filter((x) => x !== c) : [...valeur, c])}>{c}</button>; })}</div></fieldset>;
}
/** Rend l'image déjà réduite, ou '' si elle est retirée. */
export function ChampLogo({ valeur, changer }: { valeur: string; changer: (v: string) => void }) {
  const [erreur, setErreur] = useState('');
  const lire = async (e: ChangeEvent<HTMLInputElement>) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; setErreur(''); try { changer(await reduirePhoto(f, 512)); } catch (x: any) { setErreur(x.message); } };
  return <div className="champ-logo"><label><span className="cadre-logo">{valeur ? <img key={valeur} src={valeur} alt="Logo choisi" /> : <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>}</span><span><b>{valeur ? 'Changer le logo' : 'Ajouter le logo du restaurant'}</b><small>{erreur || 'Facultatif. Image JPEG, PNG ou WebP, carrée de préférence.'}</small></span><input type="file" accept="image/jpeg,image/png,image/webp" onChange={lire} /></label>{valeur && <button type="button" className="lien" onClick={() => changer('')}>Retirer</button>}</div>;
}
