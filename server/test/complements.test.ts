import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { creerApp } from '../src/app.ts';
import { ouvrirBase, type Base } from '../src/db.ts';
import { codeDe, periode } from '../src/double.ts';
import { remplir } from '../src/exemples.ts';

let app: FastifyInstance, base: Base, n = 0, maintenant = new Date(new Date().toISOString().slice(0, 10) + 'T15:00:00Z');
const ctx = { get base() { return base; }, demo: true, maintenant: () => maintenant }, JOUR = 86_400_000;
async function api(method: string, url: string, payload?: object, jeton?: string) { const r = await app.inject({ method: method as 'GET', url: '/api' + encodeURI(url), payload, headers: jeton ? { authorization: `Bearer ${jeton}` } : {} }); return { statut: r.statusCode, corps: r.json() }; }
const pro = async (role: string, telephone: string, plus = {}) => api('POST', '/pro/connexion', { role, telephone, motDePasse: 'demo1234', ...plus });
const PIXEL = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
let client: string, awa: string, modou: string, moussa: string, mariama: string, serigne: string, plats: any[];
const code = async (id: number) => (await base.q('SELECT code_remise FROM commandes WHERE id=$1', [id]))[0].code_remise as string;
const dans = (j: number, h: number) => new Date(Date.parse(new Date(maintenant.getTime() + j * JOUR).toISOString().slice(0, 10) + 'T00:00:00Z') + h * 3_600_000).toISOString();

before(async () => {
  base = await ouvrirBase(process.env.TEST_DATABASE_URL); await remplir(base, true); app = await creerApp(ctx, { limite: 100000 });
  client = (await api('POST', '/connexion', { telephone: '770000400', motDePasse: 'demo1234' })).corps.jeton;
  [awa, modou, moussa, mariama, serigne] = (await Promise.all([pro('restaurant', '770000100'), pro('restaurant', '770000110'), pro('livreur', '770000200'), pro('admin', '770000300'), pro('admin', '770000301')])).map((r) => r.corps.jeton);
  await base.q(`UPDATE commandes SET statut='annulee' WHERE statut IN ('en_attente','en_preparation')`); plats = (await api('GET', '/restaurants/1')).corps.plats;
});
after(async () => { await app.close(); await base.fermer(); });
async function commander(lignes: [number, number][], moyenPaiement = 'Wave', codePromo?: string) {
  const [a] = (await api('GET', '/adresses', undefined, client)).corps, l = lignes.map(([i, quantite]) => ({ platId: plats[i].id, quantite, optionIds: [] })), s = lignes.reduce((x, [i, q]) => x + plats[i].prix * q, 0);
  const { statut, corps } = await api('POST', '/commandes', { cle: `cle-complement-${++n}`, restaurantId: 1, mode: 'livraison', lignes: l, moyenPaiement, adresseId: a.id, totalAffiche: s + 1000 - (codePromo ? Math.round(s / 10) : 0), ...(codePromo && { codePromo }) }, client);
  assert.equal(statut, 201, corps.erreur); return corps;
}
const proposer = async (c: any, i: number, platId: number) => { const x = (await api('GET', '/pro/restaurant/commandes', undefined, awa)).corps.find((y: any) => y.id === c.id); return api('POST', `/pro/restaurant/commandes/${c.id}/remplacer`, { ligneId: x.lignes[i].id, platId }, awa); };

test('remplacement accepté : jamais plus cher, différence remboursée, « prête » bloquée en attendant', async () => {
  const c = await commander([[0, 2], [3, 1]]); await api('POST', `/pro/restaurant/commandes/${c.id}/accepter`, { minutes: 20 }, awa);
  assert.equal((await proposer(c, 0, plats[1].id)).statut, 200);
  assert.equal((await proposer(c, 0, plats[2].id)).statut, 409, 'une seule proposition à la fois');
  assert.equal((await api('POST', `/pro/restaurant/commandes/${c.id}/prete`, {}, awa)).corps.code, 'remplacement');
  const r = (await api('GET', `/commandes/${c.id}`, undefined, client)).corps.remplacement; assert.equal(r.nom, 'Yassa poulet');
  const { corps: x } = await api('POST', `/commandes/${c.id}/remplacement`, { remplacementId: r.id, accepter: true }, client);
  assert.deepEqual([x.sousTotal, x.total, x.remboursePartiel, x.lignes[0].nom], [6800, 7800, 1000, 'Yassa poulet']);
  assert.equal((await api('POST', `/commandes/${c.id}/remplacement`, { remplacementId: r.id, accepter: false }, client)).statut, 409, 'une seule réponse');
  // Un plat plus cher est facturé au prix du plat commandé.
  await proposer(c, 1, plats[0].id); const r2 = (await api('GET', `/commandes/${c.id}`, undefined, client)).corps.remplacement;
  assert.equal((await api('POST', `/commandes/${c.id}/remplacement`, { remplacementId: r2.id, accepter: true }, client)).corps.total, 7800);
});
test('remplacement refusé : plat retiré ; dernier plat : commande annulée et remboursée', async () => {
  const c = await commander([[0, 1], [1, 1]]), refuser = async () => api('POST', `/commandes/${c.id}/remplacement`, { remplacementId: (await api('GET', `/commandes/${c.id}`, undefined, client)).corps.remplacement.id, accepter: false }, client);
  await proposer(c, 0, plats[2].id); const { corps: x } = await refuser(); assert.deepEqual([x.total, x.lignes.length, x.remboursePartiel], [4000, 1, 3500]);
  await proposer(c, 0, plats[2].id); const { corps: y } = await refuser(); assert.deepEqual([y.statut, y.statutPaiement], ['annulee', 'rembourse']);
  assert.equal((await api('POST', `/pro/restaurant/commandes/${c.id}/remplacer`, { ligneId: 1, platId: plats[1].id }, modou)).statut, 404);
});
test('fermeture exceptionnelle, créneau bloqué et jours de vente', async () => {
  const j = dans(3, 0).slice(0, 10), libres = async () => (await api('GET', `/restaurants/1/creneaux?pour=reservation&jour=${j}`)).corps as string[];
  assert.ok((await libres()).includes(dans(3, 20)));
  await api('POST', '/pro/restaurant/blocages', { debut: dans(3, 19), fin: dans(3, 21), motif: 'Mariage' }, awa);
  assert.equal((await libres()).includes(dans(3, 20)), false); assert.ok((await libres()).includes(dans(3, 21)));
  assert.equal((await api('POST', '/reservations', { cle: 'cle-bloquee-1', restaurantId: 1, prevueLe: dans(3, 20), personnes: 2, espace: 'Salle', moyenPaiement: 'Wave' }, client)).corps.code, 'creneau');
  await api('POST', '/pro/restaurant/fermetures', { jour: j, motif: 'Travaux' }, awa); assert.equal((await libres()).length, 0);
  await api('DELETE', `/pro/restaurant/fermetures/${j}`, undefined, awa); assert.ok((await libres()).length);
  const p = (await api('GET', '/pro/restaurant/plats', undefined, awa)).corps[1], { id, disponible, ...reste } = p;
  await api('PUT', `/pro/restaurant/plats/${id}`, { ...reste, jours: [(maintenant.getUTCDay() + 1) % 7] }, awa);
  assert.equal((await api('GET', '/restaurants/1')).corps.plats[1].disponible, false);
  assert.match((await api('POST', '/devis', { restaurantId: 1, mode: 'retrait', lignes: [{ platId: id, quantite: 1, optionIds: [] }] })).corps.erreur, /pas vendu ce jour/);
  await api('PUT', `/pro/restaurant/plats/${id}`, reste, awa); assert.equal((await api('GET', '/restaurants/1')).corps.plats[1].disponible, true);
});
test('réservations : autre horaire, saisie à la main, tables sans conflit', async () => {
  const { corps: v } = await api('POST', '/reservations', { cle: 'cle-horaire-1', restaurantId: 1, prevueLe: dans(4, 20), personnes: 4, espace: 'Salle', moyenPaiement: 'Wave' }, client);
  assert.equal((await api('POST', `/pro/restaurant/reservations/${v.id}`, { statut: 'proposee', proposition: dans(4, 4) }, awa)).corps.code, 'creneau', 'restaurant fermé');
  await api('POST', `/pro/restaurant/reservations/${v.id}`, { statut: 'proposee', proposition: dans(4, 21) }, awa);
  const { corps: x } = await api('POST', `/reservations/${v.id}/accepter`, {}, client); assert.deepEqual([x.statut, x.prevueLe], ['confirmee', dans(4, 21)]);
  const { tables } = (await api('GET', '/pro/restaurant/salle', undefined, awa)).corps, t2 = tables.find((t: any) => t.nom === 'Table 2').id, t1 = tables.find((t: any) => t.nom === 'Table 1').id;
  assert.equal((await api('POST', `/pro/restaurant/reservations/${v.id}/table`, { tableId: t1 }, awa)).corps.code, 'table', 'trop petite');
  assert.equal((await api('POST', `/pro/restaurant/reservations/${v.id}/table`, { tableId: t2 }, awa)).statut, 200);
  const main = { client: 'Monsieur Kane', telephone: '775550000', personnes: 2, espace: 'Salle', demande: '', tableId: t2 };
  assert.equal((await api('POST', '/pro/restaurant/reservations', { ...main, prevueLe: dans(4, 22) }, awa)).corps.code, 'table', 'table prise deux heures');
  assert.equal((await api('POST', '/pro/restaurant/reservations', { ...main, prevueLe: dans(4, 18) }, awa)).corps.filter((r: any) => r.manuelle).length, 1);
  assert.equal((await api('POST', `/pro/restaurant/reservations/${v.id}`, { statut: 'honoree' }, awa)).corps.code, 'trop_tot');
  assert.equal((await api('POST', `/reservations/${v.id}/annuler`, {}, client)).corps.statutPaiement, 'rembourse');
});
test('preuve par photo : seulement si déjà payé ; position partagée pendant la livraison', async () => {
  const lancer = async (moyen: string) => { const c = await commander([[0, 1]], moyen); await api('POST', `/pro/restaurant/commandes/${c.id}/accepter`, { minutes: 20 }, awa); await api('POST', `/pro/restaurant/commandes/${c.id}/prete`, {}, awa); assert.equal((await api('POST', `/pro/livreur/missions/${c.id}/accepter`, {}, moussa)).statut, 200); return c.id as number; };
  const a = await lancer('Wave'); await api('POST', '/pro/livreur/position', { latitude: 14.7, longitude: -17.47 }, moussa);
  assert.equal((await api('GET', `/commandes/${a}`, undefined, client)).corps.suivi, null, 'pas avant le départ');
  await api('POST', `/pro/livreur/missions/${a}/recuperer`, {}, moussa);
  const { suivi } = (await api('GET', `/commandes/${a}`, undefined, client)).corps; assert.ok(suivi.distance > 0.5 && suivi.distance < 2);
  assert.equal((await api('POST', `/pro/livreur/missions/${a}/livrer`, { image: PIXEL, especesRecues: false }, moussa)).statut, 200);
  const fin = (await api('GET', `/commandes/${a}`, undefined, client)).corps; assert.deepEqual([fin.statut, fin.preuve, fin.suivi], ['livree', 'photo', null]);
  const l = (await api('POST', '/pro/admin/litiges', { numero: fin.numero, motif: 'Vérification', message: 'Contrôle de la photo.' }, mariama)).corps[0];
  assert.match((await api('GET', `/pro/admin/litiges/${l.id}/photo/preuve`, undefined, mariama)).corps.image, /^data:image\/png/);
  assert.equal((await api('GET', `/pro/admin/litiges/${l.id}/photo/preuve`, undefined, serigne)).statut, 403);
  const b = await lancer('Espèces'); await api('POST', `/pro/livreur/missions/${b}/recuperer`, {}, moussa);
  assert.equal((await api('POST', `/pro/livreur/missions/${b}/livrer`, { image: PIXEL, especesRecues: true }, moussa)).corps.code, 'preuve');
  assert.equal((await api('POST', `/pro/livreur/missions/${b}/livrer`, { code: await code(b), especesRecues: true }, moussa)).statut, 200);
});
test('horaires et rayon du livreur filtrent les missions', async () => {
  const c = await commander([[0, 1]]); await api('POST', `/pro/restaurant/commandes/${c.id}/accepter`, { minutes: 20 }, awa);
  const nb = async () => (await api('GET', '/pro/livreur/missions', undefined, moussa)).corps.disponibles.filter((x: any) => x.id === c.id).length, tous = [0, 1, 2, 3, 4, 5, 6]; assert.equal(await nb(), 1);
  await api('PUT', '/pro/livreur/horaires', { debut: 0, fin: 600, jours: tous, rayon: 0 }, moussa); assert.equal(await nb(), 0);
  await api('PUT', '/pro/livreur/horaires', { debut: 0, fin: 1440, jours: tous, rayon: 2 }, moussa); assert.equal(await nb(), 1);
  await api('POST', '/pro/livreur/position', { latitude: 14.8, longitude: -17.3 }, moussa); assert.equal(await nb(), 0);
  await api('PUT', '/pro/livreur/horaires', { debut: 0, fin: 1440, jours: tous, rayon: 0 }, moussa);
});
test('double connexion : code obligatoire, à usage unique, bloqué après 5 erreurs', async () => {
  const { secret } = (await api('POST', '/pro/double/preparer', { role: 'admin' }, serigne)).corps, bon = () => codeDe(secret, periode(maintenant));
  assert.equal((await api('POST', '/pro/double/activer', { role: 'admin', code: bon() }, serigne)).statut, 200);
  assert.equal((await pro('admin', '770000301')).corps.code, 'double');
  assert.equal((await pro('admin', '770000301', { code: bon() })).corps.code, 'double_faux', 'code déjà utilisé');
  maintenant = new Date(maintenant.getTime() + 60_000); assert.equal((await pro('admin', '770000301', { code: bon() })).statut, 200);
  maintenant = new Date(maintenant.getTime() + 60_000); const faux = bon() === '000000' ? '111111' : '000000';
  for (let i = 0; i < 5; i++) await pro('admin', '770000301', { code: faux });
  assert.equal((await pro('admin', '770000301', { code: bon() })).corps.code, 'double_bloque');
  const m = (await api('GET', '/pro/admin/equipe', undefined, mariama)).corps.membres.find((x: any) => x.nom === 'Serigne Gueye');
  await api('POST', `/pro/admin/equipe/${m.id}/arreter-double`, {}, mariama); assert.equal((await pro('admin', '770000301')).statut, 200);
});
test('gains des livreurs : deux personnes, jamais payés deux fois ; abonnements', async () => {
  const du = (await api('GET', '/pro/livreur/gains', undefined, moussa)).corps.aRecevoir, l = (await api('GET', '/pro/admin/facturation', undefined, serigne)).corps.gains.find((x: any) => x.nom === 'Moussa Sarr');
  assert.equal(l.montant, du);
  const v = (await api('POST', '/pro/admin/versements-livreurs', { livreurId: l.id }, serigne)).corps.versementsLivreurs[0]; assert.equal(v.montant, du);
  assert.equal((await api('POST', '/pro/admin/versements-livreurs', { livreurId: l.id }, serigne)).statut, 409);
  assert.equal((await api('POST', `/pro/admin/versements-livreurs/${v.id}/confirmer`, {}, serigne)).corps.code, 'double_controle');
  assert.equal((await api('POST', `/pro/admin/versements-livreurs/${v.id}/confirmer`, {}, mariama)).corps.versementsLivreurs[0].statut, 'verse');
  assert.equal((await api('POST', '/pro/admin/factures', {}, serigne)).corps.code, 'vide');
  const f = (await api('GET', '/pro/admin/facturation', undefined, serigne)).corps.forfaits[0];
  await api('POST', '/pro/admin/forfaits', { id: f.id, nom: f.nom, prix: 15000, description: '' }, serigne); await api('POST', '/pro/admin/restaurants/1/forfait', { forfaitId: f.id }, serigne);
  const x = (await api('POST', '/pro/admin/factures', {}, serigne)).corps.factures; assert.deepEqual([x.length, x[0].montant], [1, 15000]);
  assert.equal((await api('POST', '/pro/admin/factures', {}, serigne)).statut, 409, 'une facture par mois');
  assert.equal((await api('POST', `/pro/admin/factures/${x[0].id}/payee`, {}, serigne)).corps.factures[0].statut, 'payee');
  const jour = maintenant.toISOString().slice(0, 10); assert.ok((await api('GET', `/pro/admin/rapport?du=${jour}&au=${jour}`, undefined, serigne)).corps.length); assert.ok((await api('GET', `/pro/restaurant/releve?du=${jour}&au=${jour}`, undefined, awa)).corps.length);
});
test('plusieurs adresses : données séparées, accès limité', async () => {
  await api('POST', '/pro/restaurant/etablissements', { nom: 'La Marmite d’Awa, Yoff', commune: 'Yoff', adresse: 'Yoff, marché', copierMenu: true }, awa);
  const { etablissements: e } = (await api('GET', '/pro/restaurant/moi', undefined, awa)).corps.restaurant; assert.equal(e.length, 2);
  assert.equal((await api('POST', '/pro/restaurant/changer', { restaurantId: e[1].id }, modou)).statut, 404);
  await api('POST', '/pro/restaurant/changer', { restaurantId: e[1].id }, awa);
  assert.equal((await api('GET', '/pro/restaurant/plats', undefined, awa)).corps.length, plats.length); assert.equal((await api('GET', '/pro/restaurant/commandes', undefined, awa)).corps.length, 0);
  assert.ok((await api('GET', '/pro/admin/dossiers', undefined, mariama)).corps.restaurants.some((r: any) => r.nom.includes('Yoff')));
  await api('POST', '/pro/restaurant/changer', { restaurantId: 1 }, awa);
});
test('pièces du restaurant privées, photo de réclamation, contenus publics', async () => {
  assert.equal((await api('POST', '/pro/restaurant/documents/registre', { image: PIXEL }, modou)).statut, 200);
  const d = (await api('GET', '/pro/admin/dossiers', undefined, mariama)).corps.restaurants.find((r: any) => r.nom === 'Grill du Phare');
  assert.match((await api('GET', `/pro/admin/documents-restaurant/${d.id}/registre`, undefined, mariama)).corps.image, /^data:/); assert.equal((await api('GET', `/pro/admin/documents-restaurant/${d.id}/registre`, undefined, serigne)).statut, 403);
  const { id } = (await api('POST', '/reclamations', { motif: 'Autre', message: 'Voir la photo.', image: PIXEL }, client)).corps; assert.match((await api('GET', `/pro/admin/litiges/${id}/photo/client`, undefined, mariama)).corps.image, /^data:/);
  const jour = maintenant.toISOString().slice(0, 10), b = { titre: 'Bannière test', texte: '', image: '/api/photos/mafe.jpg', sponsorise: false, commune: 'Yoff', debut: jour, fin: jour, actif: true };
  await api('POST', '/pro/admin/bannieres', b, mariama); assert.ok((await api('GET', '/bannieres?commune=Yoff')).corps.some((x: any) => x.titre === b.titre)); assert.ok(!(await api('GET', '/bannieres?commune=Ouakam')).corps.some((x: any) => x.titre === b.titre));
  assert.equal((await api('POST', '/pro/admin/categories/supprimer', { genre: 'plat', nom: 'Plats' }, mariama)).corps.code, 'utilisee');
  const { conditions, confidentialite } = (await api('GET', '/textes')).corps; assert.match(conditions, /^1\. Qui sommes-nous/); assert.match(confidentialite, /Commission de Protection des Données/); assert.doesNotMatch(conditions + confidentialite, /[[\]]/);
  await base.q(`UPDATE textes SET contenu='[À RÉDIGER, ancien]' WHERE cle='conditions'`); await remplir(base); assert.equal((await api('GET', '/textes')).corps.conditions, conditions);
  await api('PUT', '/pro/admin/textes', { cle: 'conditions', contenu: 'Nouveau texte' }, mariama); assert.equal((await api('GET', '/textes')).corps.conditions, 'Nouveau texte');
  await remplir(base); assert.equal((await api('GET', '/textes')).corps.conditions, 'Nouveau texte');
  assert.ok((await api('GET', '/restaurants?cuisine=Grillades')).corps.every((r: any) => r.cuisine === 'Grillades')); assert.equal((await api('GET', '/questions')).corps.length, 4);
});
test('carte : position du restaurant, supervision réservée, fond remplaçable', async () => {
  assert.equal((await api('PUT', '/pro/restaurant/position', { latitude: 14.7, longitude: -17.4 }, awa)).statut, 200);
  assert.equal((await api('GET', '/restaurants/1')).corps.longitude, -17.4); assert.equal((await api('PUT', '/pro/restaurant/position', { latitude: 200, longitude: 0 }, awa)).statut, 400);
  const c = await commander([[0, 1]]), carte = (await api('GET', '/pro/admin/carte', undefined, mariama)).corps;
  assert.ok(carte.clients.some((x: any) => x.id === c.id && x.latitude)); assert.ok(carte.restaurants.length); assert.equal(carte.livreurs.length, 1);
  assert.equal((await api('GET', '/pro/admin/carte', undefined, awa)).statut, 401); assert.match((await api('GET', '/sante')).corps.carte.mention, /openstreetmap\.org\/copyright/);
});
test('sites : quatre applications séparées, page commune seulement en démonstration', async () => {
  const lire = async (a: FastifyInstance, url: string) => a.inject({ method: 'GET', url }), pages = await Promise.all(['client', 'livreur', 'restaurant', 'admin'].map(async (s) => (await lire(app, `/${s}/`)).body));
  assert.equal(new Set(pages).size, 4); assert.match((await lire(app, '/')).body, /<title>Teranga Food \| Livraison/); assert.equal((await lire(app, '/carte/')).statusCode, 200);
  const reel = await creerApp({ ...ctx, base, demo: false }, { limite: 100000 }), r = await lire(reel, '/'); assert.equal(r.statusCode, 200); assert.match(r.body, /<title>Teranga Food \| Livraison/); await reel.close();
  // Gardée par le navigateur, une page réclamerait après une mise à jour des fichiers qui n’existent plus : écran blanc.
  for (const url of ['/', '/client/', '/client/explorer', '/restaurant/']) assert.equal((await lire(app, url)).headers['cache-control'], 'no-cache', url);
  const disparu = await lire(app, '/accueil/assets/index-ancien.js'); assert.equal(disparu.statusCode, 200); assert.equal(disparu.headers['cache-control'], 'no-store'); assert.match(disparu.body, /location\.reload/);
  for (const url of ['/api/ancien.js', '/accueil/ancienne.png']) assert.equal((await lire(app, url)).statusCode, 404, url);
});
test('opérateurs : aucun logo annoncé tant que le fichier n’est pas déposé', async () => { assert.deepEqual((await api('GET', '/operateurs')).corps, []); });
