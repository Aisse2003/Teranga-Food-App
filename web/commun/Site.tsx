import '@fontsource/figtree/400.css';
import '@fontsource/figtree/600.css';
import '@fontsource/figtree/700.css';
import '@fontsource/outfit/600.css';
import './style.css';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { api, role, session, surExpiration, useApi } from './api';
import { ChoixCommune } from './lieux';
import { ChampLogo, ChoixCuisines } from './partage';
import { Bouton, Champ, Erreur } from './ui';

const BASE = import.meta.env.BASE_URL;
function Connexion({ entrer }: { entrer: () => void }) {
  const [erreur, setErreur] = useState(''), [neuf, setNeuf] = useState(role === 'restaurant' && location.search === '?inscription'), [sms, setSms] = useState<{ telephone: string; email?: string; codeDemo?: string } | null>(null), [double, setDouble] = useState<{ telephone: string; motDePasse: string } | null>(null), sante = useApi('/sante'), [cuisines, setCuisines] = useState<string[]>([]), [logoResto, setLogoResto] = useState('');
  const ouvrir = (r: any) => { session.ecrire(r.jeton); entrer(); };
  const essayer = async (f: () => Promise<void>) => { setErreur(''); try { await f(); } catch (e: any) { setErreur(e.message); } };
  const connecter = (c: { telephone: string; motDePasse: string }, code?: string) => essayer(async () => { try { ouvrir(await api('POST', '/pro/connexion', { role, ...c, ...(code && { code }) })); } catch (e: any) { if (e.code !== 'double') throw e; setDouble(c); } });
  const lire = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); return Object.fromEntries(new FormData(e.currentTarget)) as any; };
  const comptes = sante.d?.comptes.filter((c: any) => c.role === role) ?? [], logo = <img className="logo" src={`${BASE}logo.png`} alt="Teranga Food" />;
  const champCode = <Champ titre="Code à 6 chiffres" name="code" required pattern="[0-9]{6}" maxLength={6} inputMode="numeric" autoComplete="one-time-code" autoFocus />;
  if (sms) return <div className="entree"><form onSubmit={(e) => { const { code } = lire(e); essayer(async () => ouvrir(await api('POST', '/pro/verifier', { role, telephone: sms.telephone, code }))); }}>{logo}<h1>Vérifiez votre e-mail</h1><p>Entrez le code envoyé à {sms.email}. Pensez à regarder dans les spams.</p>{champCode}{sms.codeDemo && <p className="note">Version de démonstration, aucun e-mail n’est envoyé. Votre code : <b>{sms.codeDemo}</b></p>}<Erreur>{erreur}</Erreur><Bouton type="submit">Valider</Bouton></form></div>;
  if (double) return <div className="entree"><form onSubmit={(e) => connecter(double, lire(e).code)}>{logo}<h1>Double connexion</h1><p>Entrez le code affiché par votre application d’authentification.</p>{champCode}<Erreur>{erreur}</Erreur><Bouton type="submit">Se connecter</Bouton><Bouton clair onClick={() => { setErreur(''); setDouble(null); }}>Retour</Bouton></form></div>;
  if (neuf) return (
    <div className="entree"><form onSubmit={(e) => { const c = lire(e); essayer(async () => { if (!cuisines.length) throw new Error('Choisissez au moins un type de cuisine.'); const r = await api<{ telephone: string; codeDemo?: string }>('POST', '/pro/restaurant/inscription', { ...c, cuisines, ...(logoResto && { logo: logoResto }) }); setSms({ ...r, email: c.email }); }); }}>{logo}<h1>Inscrire mon restaurant</h1>
      <Champ titre="Nom du restaurant" name="nom" required minLength={2} /><ChampLogo valeur={logoResto} changer={setLogoResto} /><ChoixCuisines valeur={cuisines} changer={setCuisines} /><ChoixCommune /><Champ titre="Adresse et repère" name="adresse" required minLength={3} /><Champ titre="Responsable" name="responsable" required minLength={2} autoComplete="name" /><Champ titre="Téléphone" name="telephone" required type="tel" placeholder="77 000 00 00" /><Champ titre="E-mail, pour recevoir votre code" name="email" required type="email" autoComplete="email" /><Champ titre="Mot de passe" name="motDePasse" type="password" required minLength={8} autoComplete="new-password" />
      <p className="aide">Vous ajouterez ensuite vos pièces justificatives et votre menu.</p><Erreur>{erreur}</Erreur><Bouton type="submit">Continuer</Bouton><Bouton clair onClick={() => setNeuf(false)}>J’ai déjà un compte</Bouton></form></div>
  );
  return (
    <div className="entree"><form onSubmit={(e) => connecter(lire(e))}>{logo}<h1>{role === 'admin' ? 'Administration' : 'Espace restaurant'}</h1>
      <Champ titre="Téléphone" name="telephone" type="tel" required autoComplete="tel" placeholder="77 000 00 00" /><Champ titre="Mot de passe" name="motDePasse" type="password" required autoComplete="current-password" /><Erreur>{erreur || sante.erreur}</Erreur><Bouton type="submit">Se connecter</Bouton>{role === 'restaurant' && <Bouton clair onClick={() => { setErreur(''); setNeuf(true); }}>Inscrire mon restaurant</Bouton>}
      {!!comptes.length && <div className="boite sable"><h2>Comptes de démonstration</h2>{comptes.map((c: any) => <button type="button" key={c.telephone} className="choix" onClick={() => connecter({ telephone: c.telephone, motDePasse: c.motDePasse })}><span><b>{c.nom}</b><br /><span className="aide">{c.detail}</span></span></button>)}</div>}</form></div>
  );
}
/** Affiche la connexion, puis l'espace demandé. */
function Site({ espace }: { espace: (sortir: () => void) => ReactNode }) {
  const [connecte, setConnecte] = useState(!!session.lire());
  useEffect(() => surExpiration(() => setConnecte(false)), []);
  return connecte ? espace(() => setConnecte(false)) : <Connexion entrer={() => setConnecte(true)} />;
}
export const lancer = (espace: (sortir: () => void) => ReactNode) => createRoot(document.getElementById('racine')!).render(<Site espace={espace} />);
