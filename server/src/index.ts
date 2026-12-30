import { creerApp } from './app.ts';
import { avancerDemo } from './demo.ts';
import { demo, DEMO_SECONDES, NODE_ENV, ORIGINES_WEB, PORT, portOccupe, preparerBase } from './installation.ts';

if (demo && NODE_ENV === 'production') throw new Error('MODE_DEMO doit être à false en production.');

// Deux serveurs ne doivent jamais ouvrir la même base intégrée : on vérifie le port avant de l'ouvrir.
if (await portOccupe()) { console.error(`Teranga Food est déjà lancé (port ${PORT}). Fermez l'autre fenêtre, puis relancez.`); process.exit(1); }

const base = await preparerBase();
const ctx = { base, demo, maintenant: () => new Date() };
const app = await creerApp(ctx, { journal: true, origines: ORIGINES_WEB.split(',').filter(Boolean) });
await app.listen({ port: Number(PORT), host: '0.0.0.0' });
console.log(`Serveur Teranga Food prêt : http://localhost:${PORT}${demo ? ' (mode démo, paiements simulés)' : ''}`);
if (!demo) {
  if (!(await base.q(`SELECT 1 FROM comptes_pro WHERE role='admin' AND actif LIMIT 1`)).length) console.warn('Aucun administrateur. Créez le premier : npm run admin -- "Prénom Nom" "77 123 45 67" (serveur arrêté si la base est intégrée).');
  console.warn('Envoi de SMS non branché : personne ne peut encore s’inscrire (voir envoyerCodeA dans src/comptes.ts).');
}
if (demo) {
  let occupe = false;
  setInterval(async () => {
    if (occupe) return;
    occupe = true;
    try { await avancerDemo(ctx, Number(DEMO_SECONDES)); } catch (e) { console.error(e); } finally { occupe = false; }
  }, 2000);
}
