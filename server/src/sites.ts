import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import fichiers from '@fastify/static';
import type { FastifyInstance } from 'fastify';

const dossier = (nom: string) => fileURLToPath(new URL(`../${nom}`, import.meta.url));
/** Les sites déjà construits, servis à la même adresse que l'API. */
const SITES = ['client', 'livreur', 'restaurant', 'admin'];

/** Sinon la page hérite de la durée de garde des photos et réclame, après une mise à jour, des fichiers qui n'existent plus. */
const SANS_CACHE = { cacheControl: false };

/**
 * Une page gardée d'avant une mise à jour réclame un script disparu et resterait blanche : elle se recharge.
 * Une fois par minute au plus, pour ne jamais tourner en boucle.
 */
const RECHARGER = "const n='tf-recharge';if(Date.now()-Number(sessionStorage.getItem(n))>60000){sessionStorage.setItem(n,String(Date.now()));location.reload()}";

export async function servirSites(app: FastifyInstance) {
  const sites = dossier('sites');
  await app.register(fichiers, { root: dossier('photos'), prefix: '/api/photos/', maxAge: '1d' });
  if (existsSync(sites)) await app.register(fichiers, { root: sites, prefix: '/', decorateReply: false, redirect: true, setHeaders: (rep, chemin) => { if (chemin.endsWith('.html')) (rep as any).header('Cache-Control', 'no-cache'); } });
  app.setNotFoundHandler((req, rep) => {
    const site = req.url.split(/[/?]/)[1];
    if (req.method === 'GET' && !site) return rep.header('Cache-Control', 'no-cache').sendFile('index.html', `${sites}/accueil`, SANS_CACHE);
    // Adresse d'un écran (sans extension) : on renvoie l'application, qui affiche le bon écran.
    if (req.method === 'GET' && SITES.includes(site) && existsSync(`${sites}/${site}/index.html`) && !/\.\w+(\?|$)/.test(req.url)) return rep.header('Cache-Control', 'no-cache').sendFile('index.html', `${sites}/${site}`, SANS_CACHE);
    if (req.method === 'GET' && /^\/(?!api\/)[a-z]+\/.+\.js(\?|$)/.test(req.url)) return rep.header('Cache-Control', 'no-store').type('text/javascript; charset=utf-8').send(RECHARGER);
    return rep.code(404).send({ erreur: 'Page introuvable.', code: 'introuvable' });
  });
}
