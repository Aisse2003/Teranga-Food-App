import { existsSync } from 'node:fs';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import { routesCommandes } from './commandes.ts';
import { routesComptes } from './comptes.ts';
import { ErreurMetier, type Contexte } from './outils.ts';
import { routesPaiements } from './paiements.ts';
import { routesReservations } from './reservations.ts';
import { routesRestaurants } from './restaurants.ts';
import { COMPTES_DEMO } from './activite.ts';
import { routesEspaceAdmin } from './espace-admin.ts';
import { routesEspaceLivreur } from './espace-livreur.ts';
import { routesEspaceRestaurant } from './espace-restaurant.ts';
import { routesContenus } from './contenus.ts';
import { routesFacturation } from './facturation.ts';
import { routesSalle } from './espace-salle.ts';
import { routesPro } from './pro.ts';
import { servirSites } from './sites.ts';
import { adresseVisiteur } from './visiteur.ts';

export async function creerApp(ctx: Contexte, options: { origines?: string[]; journal?: boolean; limite?: number; proxys?: number } = {}) {
  const app = Fastify({ logger: options.journal ? { level: 'warn' } : false, bodyLimit: 100_000, trustProxy: (_adresse, saut) => saut < (options.proxys ?? 0) });
  await app.register(cors, { origin: ctx.demo ? true : options.origines ?? [], methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] });
  // Les fichiers du site ne comptent pas. En démonstration, les quatre espaces partagent le même ordinateur.
  await app.register(rateLimit, { max: options.limite ?? (ctx.demo ? 3000 : 300), timeWindow: '1 minute', keyGenerator: adresseVisiteur, allowList: (req: any) => !req.url.startsWith('/api/') || req.url.startsWith('/api/photos/') });
  app.setErrorHandler((erreur: any, _req, rep) => {
    if (erreur instanceof ErreurMetier) return rep.code(erreur.statut).send({ erreur: erreur.message, code: erreur.code });
    if (erreur.validation) return rep.code(400).send({ erreur: 'Vérifiez les informations saisies.', code: 'saisie', detail: erreur.message });
    if (erreur.statusCode === 429) return rep.code(429).send({ erreur: 'Trop de tentatives. Réessayez dans une minute.', code: 'limite' });
    if (erreur.statusCode && erreur.statusCode < 500) return rep.code(erreur.statusCode).send({ erreur: 'Demande invalide.', code: 'saisie' });
    app.log.error(erreur);
    return rep.code(500).send({ erreur: 'Une erreur est survenue. Réessayez.', code: 'serveur' });
  });
  await app.register(async (api) => {
    api.get('/operateurs', async () => ['wave', 'orange-money', 'carte'].filter((n) => existsSync(new URL(`../photos/operateurs/${n}.png`, import.meta.url))));
    api.get('/sante', async () => ({ ok: true, demo: ctx.demo, paiement: ctx.demo ? 'simule' : ctx.dexpay ? 'en_ligne' : 'especes', paiementPret: ctx.dexpay?.pret?.() ?? null, carte: { url: process.env.CARTE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', mention: process.env.CARTE_MENTION || '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' }, contact: { telephone: process.env.CONTACT_TELEPHONE || null, email: process.env.CONTACT_EMAIL || null }, comptes: ctx.demo ? COMPTES_DEMO : [] }));
    for (const routes of [routesComptes, routesRestaurants, routesCommandes, routesReservations, routesPaiements, routesPro, routesContenus, routesEspaceRestaurant, routesSalle, routesEspaceLivreur, routesEspaceAdmin, routesFacturation]) routes(api, ctx);
  }, { prefix: '/api' });
  await servirSites(app);
  return app;
}
