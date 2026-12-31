import '@fontsource/figtree/400.css';
import '@fontsource/figtree/600.css';
import '@fontsource/figtree/700.css';
import '@fontsource/outfit/600.css';
import '../commun/style.css';
import './accueil.css';
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { useApi } from '../commun/api';
import { Page, Tableau, useAdresse } from '../commun/ui';

const BASE = import.meta.env.BASE_URL, photo = (nom: string) => `/api/photos/${nom}.jpg`;
const PLATS = [['thieb', 'Thiéboudienne', '50% 50%'], ['yassa-poulet', 'Yassa poulet', '55% 50%'], ['mafe', 'Mafé', '45% 55%'], ['yassa-poisson', 'Yassa poisson', '40% 50%'], ['fataya', 'Fatayas', '50% 50%']];
const SERVICES = [['Livraison', 'Un livreur vous apporte le repas. Vous suivez chaque étape sur l’écran.'], ['Retrait', 'Commandez à l’avance, puis passez chercher votre plat quand il est prêt.'], ['Table', 'Choisissez la date, l’heure et le nombre de personnes. Le restaurant confirme.']];
const DEMO = [['client', 'Client'], ['restaurant', 'Restaurant'], ['livreur', 'Livreur'], ['admin', 'Administration']];

/** Le choix du plat fait tourner l'assiette. Elle change seule toutes les 4,5 s, jusqu'au premier choix du visiteur. */
function Ouverture() {
  const [choix, setChoix] = useState(0), [seul, setSeul] = useState(() => !matchMedia('(prefers-reduced-motion: reduce)').matches), [image, nom, cadrage] = PLATS[choix];
  useEffect(() => {
    if (!seul) return;
    const suivant = (choix + 1) % PLATS.length;
    new Image().src = photo(PLATS[suivant][0]); // déjà chargée quand son tour vient
    const t = setTimeout(() => setChoix(suivant), 4500);
    return () => clearTimeout(t);
  }, [choix, seul]);
  return (
    <section className="ouverture">
      <div className="promesse">
        <h1>Qu’est-ce qu’on mange&nbsp;?</h1>
        <div className="carte-plats" role="group" aria-label="Voir un plat">{PLATS.map(([cle, titre], i) => <button key={cle} aria-pressed={i === choix} onClick={() => { setSeul(false); setChoix(i); }}>{titre}</button>)}</div>
        <p>Commandez dans les restaurants près de chez vous, ou réservez une table.</p>
        <a className="appel" href="/client/">Commander</a>
      </div>
      <div className="assiette"><img key={image} src={photo(image)} alt={nom} style={{ objectPosition: cadrage }} /></div>
    </section>
  );
}
const Services = () => (
  <section className="services" id="services"><h2>Chez vous, à emporter ou sur place</h2>
    <dl>{SERVICES.map(([nom, texte]) => <div key={nom}><dt>{nom}</dt><dd>{texte}</dd></div>)}</dl></section>
);
const moyens = (paiement?: string) => (paiement === 'especes' ? 'Vous payez en espèces.' : 'Vous payez avec Wave, Orange Money, par carte ou en espèces.');
const Etapes = ({ paiement }: { paiement?: string }) => (
  <section className="etapes" id="fonctionnement">
    <div><h2>De la cuisine à votre porte</h2>
      <ol><li><h3>Choisissez vos plats</h3><p>Le prix total, livraison comprise, s’affiche avant de payer.</p></li><li><h3>Le restaurant accepte et prépare</h3><p>{moyens(paiement)}</p></li><li><h3>Donnez votre code au livreur</h3><p>Seulement quand vous avez le repas en main : il prouve que la livraison est faite.</p></li></ol></div>
    <figure className="ticket"><figcaption>Votre code de livraison</figcaption><div className="chiffres" aria-label="Exemple de code : 4 7 0 2">{['4', '7', '0', '2'].map((c) => <span key={c} aria-hidden="true">{c}</span>)}</div><ul><li>Commande acceptée</li><li>En préparation</li><li>En route</li><li className="ici">Le livreur est arrivé</li></ul><small>Exemple</small></figure>
  </section>
);
/** Tirés de la vraie base. La partie n'apparaît que s'il y a quelque chose à montrer. */
function Restaurants() {
  const liste = useApi<any[]>('/restaurants').d?.slice(0, 4) ?? [];
  if (!liste.length) return null;
  return <section className="restaurants"><div className="tete-partie"><h2>{liste.some((r) => r.ouvert) ? 'Ouverts maintenant' : 'Nos restaurants'}</h2><a href="/client/explorer">Voir tous les restaurants</a></div>
    <div className="liste">{liste.map((r) => <a key={r.id} href={`/client/restaurant/${r.id}`}><span className="visuel"><img src={r.illustration} alt="" loading="lazy" />{r.logo && <img className="logo-carte" src={r.logo} alt="" loading="lazy" />}</span><h3>{r.nom}</h3><p>{r.cuisine}, {r.commune}</p><p className={r.ouvert ? 'ouvert' : ''}>{r.ouvert ? 'Ouvert' : 'Fermé pour le moment'}{r.note ? `, noté ${String(r.note).replace('.', ',')} sur 5` : ''}</p></a>)}</div></section>;
}
const Partenaires = () => (
  <section className="partenaires">
    <div className="resto"><img src={photo('yassa-poulet')} alt="" loading="lazy" /><div><h2>Vous avez un restaurant&nbsp;?</h2><p>Recevez les commandes, tenez votre menu et vos tables à jour, suivez ce qui vous est versé.</p><a className="appel clair" href="/restaurant/?inscription">Inscrire mon restaurant</a></div></div>
    <div className="livreur"><h2>Vous livrez&nbsp;?</h2><p>À pied, à vélo, à moto ou en voiture. Vous choisissez vos communes et vos horaires.</p><a className="appel" href="/livreur/inscription">Devenir livreur</a></div>
  </section>
);
function Questions() {
  const { d } = useApi<any[]>('/questions');
  if (!d?.length) return null;
  return <section className="questions" id="questions"><h2>Questions fréquentes</h2><div>{d.map((q) => <details key={q.id}><summary>{q.question}</summary><p>{q.reponse}</p></details>)}</div></section>;
}
function Accueil() {
  const { d: sante } = useApi('/sante'), contact = sante?.contact ?? {};
  return <div className="vitrine">
    {sante?.demo && <div className="demo"><span>Démonstration : restaurants, comptes et paiements fictifs.</span>{DEMO.map(([lien, nom]) => <a key={lien} href={`/${lien}/`}>{nom}</a>)}</div>}
    <header><a href="/" aria-label="Teranga Food, accueil"><img src={`${BASE}logo.png`} alt="Teranga Food" width="132" height="70" /></a><nav><a href="#fonctionnement">Comment ça marche</a><a href="/restaurant/">Espace restaurant</a><a href="/livreur/">Espace livreur</a></nav><a className="appel petit" href="/client/connexion">Se connecter</a></header>
    <main><Ouverture /><Services /><Etapes paiement={sante?.paiement} /><Restaurants /><Partenaires /><Questions /></main>
    <footer><img src={`${BASE}logo.png`} alt="" width="132" height="70" loading="lazy" /><nav><a href="/client/">Commander</a><a href="/restaurant/">Espace restaurant</a><a href="/livreur/">Espace livreur</a><a href="/client/conditions">Conditions et confidentialité</a><a href="#/credits">Crédits photos</a></nav>{(contact.telephone || contact.email) && <address>{contact.telephone && <a href={`tel:${contact.telephone.replace(/\s/g, '')}`}>{contact.telephone}</a>}{contact.email && <a href={`mailto:${contact.email}`}>{contact.email}</a>}</address>}</footer>
  </div>;
}
function Credits() {
  const { d, erreur } = useApi<any[]>('/photos/credits.json');
  return <div className="portail"><Page titre="Crédits photos" sous="Photos de Wikimedia Commons, recadrées." erreur={erreur} pret={!!d} droite={<a className="b clair" href="#/">Retour</a>}><Tableau tetes={['', 'Plat', 'Auteur', 'Licence', '']} lignes={(d ?? []).map((c) => ({ cle: c.fichier, cases: [<img className="photo" src={`/api/photos/${c.fichier}`} alt="" width="56" height="56" />, c.plat, c.auteur, c.licence, <a href={encodeURI(c.source)} target="_blank" rel="noopener">Voir la source</a>] }))} /></Page></div>;
}
const Racine = () => (useAdresse()[0] === 'credits' ? <Credits /> : <Accueil />);
createRoot(document.getElementById('racine')!).render(<Racine />);
