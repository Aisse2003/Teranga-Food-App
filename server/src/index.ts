import { creerApp } from './app.ts';
import { creerCourriel } from './courriel.ts';
import { avancerDemo } from './demo.ts';
import { creerDexpay } from './dexpay.ts';
import { demo, DEMO_SECONDES, NODE_ENV, ORIGINES_WEB, PORT, portOccupe, preparerBase } from './installation.ts';
import { verifierPaiements } from './paiements.ts';
import { creerComptePro } from './pro.ts';

if (demo && NODE_ENV === 'production') throw new Error('MODE_DEMO doit être à false en production.');

// Une démonstration n'encaisse jamais, même si des clés sont renseignées. Sinon, un mauvais réglage arrête le serveur ici.
const dexpay = demo ? null : creerDexpay(process.env), courriel = demo ? null : creerCourriel(process.env);

// Deux serveurs ne doivent jamais ouvrir la même base intégrée : on vérifie le port avant de l'ouvrir.
if (await portOccupe()) { console.error(`Teranga Food est déjà lancé (port ${PORT}). Fermez l'autre fenêtre, puis relancez.`); process.exit(1); }

const base = await preparerBase();
const ctx = { base, demo, dexpay, courriel, maintenant: () => new Date() };
const app = await creerApp(ctx, { journal: true, origines: ORIGINES_WEB.split(',').filter(Boolean), proxys: Number(process.env.NOMBRE_PROXYS) || 0 });
await app.listen({ port: Number(PORT), host: '0.0.0.0' });
console.log(`Serveur Teranga Food prêt : http://localhost:${PORT}${demo ? ' (mode démo, paiements simulés)' : ''}`);
if (!demo) {
  // Premier administrateur, à partir de l'environnement (Dokploy). Changer ces valeurs ensuite ne change pas le compte.
  const { ADMIN_TELEPHONE, ADMIN_MOT_DE_PASSE } = process.env;
  if (ADMIN_TELEPHONE && ADMIN_MOT_DE_PASSE && !(await base.q(`SELECT 1 FROM comptes_pro WHERE role='admin' LIMIT 1`)).length) {
    if (ADMIN_MOT_DE_PASSE.length < 12) throw new Error('ADMIN_MOT_DE_PASSE doit avoir au moins 12 caractères.');
    await creerComptePro(base, 'admin', 'Administrateur', ADMIN_TELEPHONE, ADMIN_MOT_DE_PASSE, 'Administrateur');
  }
  if (!(await base.q(`SELECT 1 FROM comptes_pro WHERE role='admin' AND actif LIMIT 1`)).length) console.warn('Aucun administrateur. Créez le premier : npm run admin -- "Prénom Nom" "77 123 45 67" (serveur arrêté si la base est intégrée).');
  if (!dexpay) console.warn('Paiement en ligne non branché : seules les espèces sont acceptées (voir DEXPAY dans .env.example).');
  else if (dexpay.essai) console.warn('Clés DEXPAY de test : les paiements sont fictifs, aucun argent n’est encaissé.');
  if (!courriel) console.warn('Envoi des e-mails non branché : personne ne peut encore s’inscrire (voir RESEND_API_KEY dans .env.example).');
}
if (demo) {
  let occupe = false;
  setInterval(async () => {
    if (occupe) return;
    occupe = true;
    try { await avancerDemo(ctx, Number(DEMO_SECONDES)); } catch (e) { console.error(e); } finally { occupe = false; }
  }, 2000);
}
if (dexpay) {
  await dexpay.controler();
  let occupe = false;
  setInterval(async () => {
    if (occupe) return;
    occupe = true;
    try { if (!dexpay.pret()) await dexpay.controler(); await verifierPaiements(ctx); } catch (e) { console.error(e); } finally { occupe = false; }
  }, 60_000);
}
