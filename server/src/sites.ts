import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import fichiers from '@fastify/static';
import type { FastifyInstance } from 'fastify';

const dossier = (nom: string) => fileURLToPath(new URL(`../${nom}`, import.meta.url));
/** Les sites déjà construits, servis à la même adresse que l'API. */
const SITES = ['client', 'livreur', 'restaurant', 'admin'];

export async function servirSites(app: FastifyInstance, demo: boolean) {
  const sites = dossier('sites');
  await app.register(fichiers, { root: dossier('photos'), prefix: '/api/photos/', maxAge: '1d' });
  if (existsSync(sites)) await app.register(fichiers, { root: sites, prefix: '/', decorateReply: false, redirect: true, setHeaders: (rep, chemin) => { if (chemin.endsWith('.html')) (rep as any).header('Cache-Control', 'no-cache'); } });
  app.setNotFoundHandler((req, rep) => {
    const site = req.url.split(/[/?]/)[1];
    // La page qui regroupe les quatre applications n'existe qu'en démonstration.
    if (req.method === 'GET' && !site) return demo ? rep.header('Cache-Control', 'no-cache').sendFile('index.html', `${sites}/accueil`) : rep.redirect('/client/');
    // Adresse d'un écran (sans extension) : on renvoie l'application, qui affiche le bon écran.
    if (req.method === 'GET' && SITES.includes(site) && existsSync(`${sites}/${site}/index.html`) && !/\.\w+(\?|$)/.test(req.url)) return rep.header('Cache-Control', 'no-cache').sendFile('index.html', `${sites}/${site}`);
    return rep.code(404).send({ erreur: 'Page introuvable.', code: 'introuvable' });
  });
}
