// Crée un administrateur, hors démonstration : npm run admin -- "Prénom Nom" "77 123 45 67"
import { randomBytes } from 'node:crypto';
import { DATABASE_URL, demo, portOccupe, preparerBase } from './installation.ts';
import { creerComptePro } from './pro.ts';

const arreter = (message: string): never => { console.error(message); process.exit(1); };
const [nom, telephone] = process.argv.slice(2);
if (!nom || nom.trim().length < 2 || !telephone) arreter('Indiquez un nom et un téléphone : npm run admin -- "Prénom Nom" "77 123 45 67"');
if (demo) arreter('La démonstration a déjà ses administrateurs. Mettez MODE_DEMO=false dans server/.env, puis recommencez.');
// La base intégrée ne peut être ouverte que par un seul programme.
if (!DATABASE_URL && (await portOccupe())) arreter('Arrêtez d’abord le serveur Teranga Food, puis recommencez.');

try {
  const base = await preparerBase(), motDePasse = randomBytes(12).toString('base64url');
  try { await creerComptePro(base, 'admin', nom, telephone, motDePasse, 'Administrateur'); } finally { await base.fermer(); }
  console.log(`Administrateur créé : ${nom.trim()}, ${telephone}\nMot de passe, affiché une seule fois : ${motDePasse}\nActivez la double connexion dès la première visite de /admin/.`);
} catch (e) { arreter((e as Error).message); }
