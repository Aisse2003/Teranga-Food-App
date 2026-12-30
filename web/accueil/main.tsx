import '@fontsource/figtree/400.css';
import '@fontsource/figtree/600.css';
import '@fontsource/figtree/700.css';
import '@fontsource/outfit/600.css';
import '../commun/style.css';
import { createRoot } from 'react-dom/client';
import { useApi } from '../commun/api';
import { Page, Tableau, useAdresse } from '../commun/ui';

const BASE = import.meta.env.BASE_URL;
const ESPACES = [['client', 'mafe', 'Application client', 'Trouver un plat, commander, réserver une table, suivre sa livraison.'], ['restaurant', 'yassa-poulet', 'Espace restaurant', 'Recevoir les commandes, gérer le menu, les tables et les versements.'], ['livreur', 'dibi', 'Application livreur', 'Accepter une mission, récupérer le repas, livrer avec le code du client.'], ['admin', 'thieb', 'Administration', 'Superviser les commandes, valider les comptes, traiter les litiges et les finances.']];
const Portail = () => (
  <div className="portail"><img src={`${BASE}logo.png`} alt="Teranga Food" style={{ width: 260 }} /><div className="pile serre"><h1>Quatre applications, une seule plateforme</h1><p>Chaque application est séparée. Elles partagent les mêmes données. Cette page n’existe que dans la démonstration.</p></div>
    <div className="espaces">{ESPACES.map(([lien, image, titre, texte]) => <a key={lien} className="espace" href={`/${lien}`} target="_blank" rel="noopener"><img src={`/api/photos/${image}.jpg`} alt="" /><div><h2>{titre}</h2><p>{texte}</p></div></a>)}</div>
    <p className="aide">Démonstration : restaurants, comptes et paiements fictifs. <a href="#/credits">Crédits photos</a></p></div>
);
function Credits() {
  const { d, erreur } = useApi<any[]>('/photos/credits.json');
  return <div className="portail"><Page titre="Crédits photos" sous="Photos de Wikimedia Commons, recadrées. À remplacer par celles des restaurants partenaires." erreur={erreur} pret={!!d} droite={<a className="b clair" href="#/">Retour</a>}><Tableau tetes={['', 'Plat', 'Auteur', 'Licence', '']} lignes={(d ?? []).map((c) => ({ cle: c.fichier, cases: [<img className="photo" src={`/api/photos/${c.fichier}`} alt="" width="56" height="56" />, c.plat, c.auteur, c.licence, <a href={encodeURI(c.source)} target="_blank" rel="noopener">Voir la source</a>] }))} /></Page></div>;
}
const Accueil = () => (useAdresse()[0] === 'credits' ? <Credits /> : <Portail />);
createRoot(document.getElementById('racine')!).render(<Accueil />);
