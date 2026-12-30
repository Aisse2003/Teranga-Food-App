import { existsSync } from 'node:fs';
import { connect } from 'node:net';
import { creerApp } from './app.ts';
import { dossierDonnees, ouvrirBase } from './db.ts';
import { avancerDemo } from './demo.ts';
import { remplir } from './exemples.ts';

if (existsSync('.env')) process.loadEnvFile('.env');
const { PORT = '4000', DATABASE_URL, MODE_DEMO = 'true', DEMO_SECONDES = '8', ORIGINES_WEB = '', NODE_ENV } = process.env;
const demo = MODE_DEMO === 'true';
if (demo && NODE_ENV === 'production') throw new Error('MODE_DEMO doit être à false en production.');

// Deux serveurs ne doivent jamais ouvrir la même base intégrée : on vérifie le port avant de l'ouvrir.
const occupe = await new Promise<boolean>((fini) => { const s = connect(Number(PORT), '127.0.0.1').on('connect', () => { s.destroy(); fini(true); }).on('error', () => fini(false)); });
if (occupe) { console.error(`Teranga Food est déjà lancé (port ${PORT}). Fermez l'autre fenêtre, puis relancez.`); process.exit(1); }

const base = await ouvrirBase(DATABASE_URL || undefined, dossierDonnees);
if (demo) await remplir(base, true);
const ctx = { base, demo, maintenant: () => new Date() };
const app = await creerApp(ctx, { journal: true, origines: ORIGINES_WEB.split(',').filter(Boolean) });
await app.listen({ port: Number(PORT), host: '0.0.0.0' });
console.log(`Serveur Teranga Food prêt : http://localhost:${PORT}${demo ? ' (mode démo, paiements simulés)' : ''}`);
if (demo) {
  let occupe = false;
  setInterval(async () => {
    if (occupe) return;
    occupe = true;
    try { await avancerDemo(ctx, Number(DEMO_SECONDES)); } catch (e) { console.error(e); } finally { occupe = false; }
  }, 2000);
}
