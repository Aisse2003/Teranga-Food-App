import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { after, before, beforeEach, mock, test } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { creerApp } from '../src/app.ts';
import { ouvrirBase, type Base } from '../src/db.ts';
import { creerDexpay } from '../src/dexpay.ts';
import { remplir } from '../src/exemples.ts';
import { verifierPaiements } from '../src/paiements.ts';

/** DEXPAY est imité, avec les réponses relevées sur son environnement de test. */
const SECRET = 'sk_test_secret', REGLAGES = { DEXPAY_API_URL: 'https://dexpay.test/api/v1', DEXPAY_PUBLIC_KEY: 'pk_test_x', DEXPAY_API_SECRET: SECRET, ADRESSE_PUBLIQUE: 'https://teranga.example.com' };
const JOUR = 86_400_000, depart = new Date(new Date().toISOString().slice(0, 10) + 'T15:00:00Z');
const sessions = new Map<string, any>();
let app: FastifyInstance, base: Base, heure = depart, n = 0, panne = false, client: string, awa: string, serigne: string, compte: number;
const ctx = { get base() { return base; }, demo: false, dexpay: creerDexpay(REGLAGES), maintenant: () => heure };
const api = async (method: string, url: string, payload?: object, jeton?: string) => {
  const r = await app.inject({ method: method as 'GET', url: '/api' + encodeURI(url), payload, headers: jeton ? { authorization: `Bearer ${jeton}` } : {} });
  return { statut: r.statusCode, corps: r.json() };
};
const minutes = (m: number) => { heure = new Date(heure.getTime() + m * 60_000); };
const notifier = async (reference: string, secret = SECRET) => {
  const payload = JSON.stringify({ event: 'checkout.completed', reference, status: 'completed' });
  return (await app.inject({ method: 'POST', url: '/api/paiements/dexpay', payload, headers: { 'content-type': 'application/json', 'x-webhook-signature': createHmac('sha256', secret).update(payload).digest('hex') } })).statusCode;
};
const panier = async (extra: object = {}) => {
  const p = (await api('GET', '/restaurants/1')).corps.plats.find((x: any) => x.nom === 'Yassa poulet');
  const lignes = [{ platId: p.id, quantite: 1, optionIds: [] }];
  const { corps: d } = await api('POST', '/devis', { restaurantId: 1, mode: 'retrait', lignes, ...((extra as any).codePromo && { codePromo: (extra as any).codePromo }) }, client);
  return { restaurantId: 1, mode: 'retrait', lignes, cle: `paiement-${++n}`, moyenPaiement: 'Wave', totalAffiche: d.total, ...extra };
};
const commander = async (extra: object = {}) => api('POST', '/commandes', await panier(extra), client);
const nombre = async () => (await base.q<{ n: number }>('SELECT count(*)::int AS n FROM commandes'))[0].n;
const etat = async (reference: string) => (await api('GET', `/paiements/${reference}`, undefined, client)).corps;
const payee = async (extra: object = {}) => { const { reference } = (await commander(extra)).corps.paiement; sessions.get(reference).status = 'completed'; await notifier(reference); return { reference, ...(await etat(reference)) }; };
const aRendre = async (reference: string) => (await api('GET', '/pro/admin/finances', undefined, serigne)).corps.aRembourser.find((x: any) => x.reference === reference);

before(async () => {
  mock.method(globalThis, 'fetch', async (adresse: any, o: any) => {
    if (panne) throw new TypeError('fetch failed');
    assert.equal(o.headers['x-api-secret'], SECRET);
    if (o.method === 'POST') {
      const s = JSON.parse(o.body);
      sessions.set(s.reference, { ...s, status: 'initiated', isSandbox: true, payment_url: `https://checkout.dexpay.africa/sandbox/${s.reference}` });
      return Response.json({ status: 201, data: sessions.get(s.reference) }, { status: 201 });
    }
    const s = sessions.get(decodeURIComponent(String(adresse).split('/').pop()!));
    return s ? Response.json(s) : Response.json({ statusCode: 404 }, { status: 404 });
  });
  base = await ouvrirBase(process.env.TEST_DATABASE_URL); await remplir(base, true); app = await creerApp(ctx, { limite: 100000 });
  const c = (await api('POST', '/connexion', { telephone: '770000400', motDePasse: 'demo1234' })).corps;
  client = c.jeton; compte = c.utilisateur.id;
  [awa, serigne] = await Promise.all([['restaurant', '770000100'], ['admin', '770000301']].map(async ([role, telephone]) => (await api('POST', '/pro/connexion', { role, telephone, motDePasse: 'demo1234' })).corps.jeton));
});
beforeEach(() => { heure = depart; panne = false; });
after(async () => { mock.restoreAll(); await app.close(); await base.fermer(); });

test('le serveur dit si DEXPAY accepte nos clés, sans créer de paiement', async () => {
  const avant = sessions.size, imite = globalThis.fetch, pret = async () => (await api('GET', '/sante')).corps.paiementPret;
  globalThis.fetch = (async () => Response.json({ message: 'Adresse IP non autorisée' }, { status: 403 })) as typeof fetch;
  try { await ctx.dexpay!.controler(); } finally { globalThis.fetch = imite; }
  assert.equal(await pret(), false);
  await ctx.dexpay!.controler();
  assert.deepEqual([await pret(), sessions.size], [true, avant]);
});
test('la commande n’existe qu’une fois l’argent confirmé par DEXPAY, et une seule fois', async () => {
  const avant = await nombre(), r = await commander(), { reference, adresse, montant } = r.corps.paiement, s = sessions.get(reference);
  assert.deepEqual([r.statut, adresse, await nombre()], [202, `https://checkout.dexpay.africa/sandbox/${reference}`, avant]);
  assert.deepEqual([s.amount, s.currency, s.success_url, s.webhook_url, s.client_support_fee], [montant, 'XOF', `https://teranga.example.com/client/payer/${reference}`, 'https://teranga.example.com/api/paiements/dexpay', false]);
  assert.equal(await notifier(reference, 'autre'), 401);
  assert.equal(await notifier(reference), 200); // annonce « completed », mais DEXPAY dit encore « initiated »
  assert.deepEqual([(await etat(reference)).statut, await nombre()], ['en_attente', avant]);
  s.status = 'completed';
  assert.deepEqual(await Promise.all([notifier(reference), notifier(reference), notifier(reference)]), [200, 200, 200]);
  const p = await etat(reference);
  assert.deepEqual([p.statut, await nombre()], ['paye', avant + 1]);
  const { corps: c } = await api('GET', `/commandes/${p.commandeId}`, undefined, client);
  assert.deepEqual([c.statut, c.statutPaiement, c.total, c.lignes.length, c.aRembourser], ['en_attente', 'paye', montant, 1, 0]);
});
test('le même envoi répété garde la même page de paiement, puis rend la commande', async () => {
  const corps = await panier(), [a, b] = [await api('POST', '/commandes', corps, client), await api('POST', '/commandes', corps, client)];
  assert.equal(a.corps.paiement.reference, b.corps.paiement.reference);
  sessions.get(a.corps.paiement.reference).status = 'completed';
  const { commandeId } = await etat(a.corps.paiement.reference); // sans notification : relu au retour du client
  assert.equal((await api('POST', '/commandes', corps, client)).corps.id, commandeId);
});
test('montant, devise ou environnement différent : rien n’est attribué', async () => {
  for (const ecart of [{ amount: 100 }, { currency: 'GNF' }, { isSandbox: false }]) {
    const avant = await nombre(), { reference } = (await commander()).corps.paiement;
    Object.assign(sessions.get(reference), { status: 'completed', ...ecart });
    await notifier(reference);
    assert.deepEqual([(await etat(reference)).statut, await nombre()], ['en_attente', avant]);
    await base.q('DELETE FROM paiements WHERE reference=$1', [reference]);
  }
});
test('DEXPAY en panne, paiement refusé, puis nouvel essai avec le même panier', async () => {
  const corps = await panier();
  panne = true;
  assert.equal((await api('POST', '/commandes', corps, client)).statut, 503);
  panne = false;
  const { reference } = (await api('POST', '/commandes', corps, client)).corps.paiement;
  panne = true;
  assert.equal((await etat(reference)).statut, 'en_attente');
  panne = false; sessions.get(reference).status = 'failed';
  assert.equal((await etat(reference)).statut, 'echoue');
  const encore = (await api('POST', '/commandes', corps, client)).corps.paiement.reference;
  assert.notEqual(encore, reference);
  for (const r of [reference, encore]) sessions.get(r).status = 'completed'; // les deux pages finissent payées
  await verifierPaiements(ctx);
  const etats = [await etat(reference), await etat(encore)];
  assert.deepEqual(etats.map((x) => x.statut), ['paye', 'paye']);
  assert.equal(etats.filter((x) => x.commandeId).length, 1);
  assert.equal(etats.find((x) => !x.commandeId)!.motif, 'Commande déjà payée');
  assert.ok(await aRendre(etats.find((x) => !x.commandeId)!.reference));
});
test('notification perdue : rattrapée, et un paiement abandonné se ferme', async () => {
  const [a, b] = [(await commander()).corps.paiement.reference, (await commander()).corps.paiement.reference];
  sessions.get(a).status = 'completed'; minutes(21);
  await verifierPaiements(ctx);
  assert.ok((await etat(a)).commandeId);
  assert.equal((await etat(b)).statut, 'echoue');
});
test('payé trop tard, ou code de première commande déjà servi : à rembourser, sans commande', async () => {
  const { reference } = (await commander()).corps.paiement;
  sessions.get(reference).status = 'completed'; minutes(41);
  await notifier(reference);
  assert.deepEqual([(await etat(reference)).motif, (await etat(reference)).commandeId], ['Paiement reçu trop tard', null]);
  assert.equal((await aRendre(reference)).montant, sessions.get(reference).amount);
  heure = depart;
  await base.q(`INSERT INTO codes_promo (code,pourcentage,premiere_commande) VALUES ('ESSAIPREMIERE',20,true)`);
  await base.q(`UPDATE commandes SET statut='annulee' WHERE utilisateur_id=$1`, [compte]);
  const promo = { codePromo: 'ESSAIPREMIERE' }, [x, y] = [(await commander(promo)).corps.paiement.reference, (await commander(promo)).corps.paiement.reference];
  for (const r of [x, y]) { sessions.get(r).status = 'completed'; await notifier(r); }
  assert.ok((await etat(x)).commandeId);
  assert.match((await etat(y)).motif, /première commande/);
});
test('commande refusée : remboursement à faire, noté une seule fois par les finances', async () => {
  const p = await payee(), { corps: refus } = await api('POST', `/commandes/${p.commandeId}/annuler`, {}, client);
  assert.deepEqual([refus.statutPaiement, refus.aRembourser], ['rembourse', p.montant]);
  const noter = (montant: number, jeton = serigne) => api('POST', `/pro/admin/remboursements/${p.reference}`, { montant, note: 'Envoi 123' }, jeton);
  assert.equal((await noter(p.montant, awa)).statut, 401);
  assert.equal((await noter(p.montant - 1)).statut, 409);
  assert.deepEqual((await Promise.all([noter(p.montant), noter(p.montant)])).map((r) => r.statut).sort(), [200, 409]);
  assert.equal(await aRendre(p.reference), undefined);
  assert.equal((await api('GET', `/commandes/${p.commandeId}`, undefined, client)).corps.aRembourser, 0);
});
test('avance de réservation : la demande part après le paiement, et se rembourse', async () => {
  await base.q('UPDATE restaurants SET avance_reservation=5000, reservation=true WHERE id=1');
  const creneau = new Date(depart.getTime() + 3 * JOUR).toISOString().slice(0, 10), [prevueLe] = (await api('GET', `/restaurants/1/creneaux?pour=reservation&jour=${creneau}`)).corps.slice(-1);
  const corps = { cle: `table-${++n}-abc`, restaurantId: 1, prevueLe, personnes: 2, espace: 'Salle', moyenPaiement: 'Orange Money' }, r = await api('POST', '/reservations', corps, client), { reference, montant } = r.corps.paiement;
  assert.deepEqual([r.statut, montant], [202, 5000]);
  sessions.get(reference).status = 'completed';
  const { reservationId } = await etat(reference), v = (await api('GET', `/reservations/${reservationId}`, undefined, client)).corps;
  assert.deepEqual([v.statut, v.statutPaiement, v.avance, v.moyenPaiement], ['demandee', 'paye', 5000, 'Orange Money']);
  assert.equal((await api('POST', `/reservations/${reservationId}/annuler`, {}, client)).corps.aRembourser, 5000);
});
test('chacun ne voit que ses paiements ; les espèces ne passent pas par DEXPAY', async () => {
  const { reference } = (await commander()).corps.paiement;
  assert.equal((await api('GET', `/paiements/${reference}`)).statut, 401);
  await base.q('UPDATE paiements SET utilisateur_id=(SELECT min(id) FROM utilisateurs WHERE id <> $2) WHERE reference=$1', [reference, compte]);
  assert.equal((await api('GET', `/paiements/${reference}`, undefined, client)).statut, 404);
  const avant = sessions.size, r = await commander({ moyenPaiement: 'Espèces' });
  assert.deepEqual([r.statut, r.corps.statutPaiement, sessions.size], [201, 'a_encaisser', avant]);
});
test('sans DEXPAY : espèces seulement ; mauvais réglages : refus au démarrage', async () => {
  const seul = await creerApp({ ...ctx, base, dexpay: null }, { limite: 100000 });
  const appel = async (method: 'GET' | 'POST', url: string, payload?: object) => seul.inject({ method, url: '/api' + url, payload, headers: { authorization: `Bearer ${client}` } });
  assert.equal((await appel('GET', '/sante')).json().paiement, 'especes');
  assert.equal((await appel('POST', '/commandes', await panier())).statusCode, 503);
  assert.equal((await appel('POST', '/paiements/dexpay', {})).statusCode, 503);
  await seul.close();
  assert.equal(creerDexpay({}), null);
  const reel = { ...REGLAGES, DEXPAY_PUBLIC_KEY: 'pk_live_x', DEXPAY_API_SECRET: 'sk_live_x' };
  assert.throws(() => creerDexpay(reel), /hors production/);
  assert.equal(creerDexpay({ ...reel, NODE_ENV: 'production' })!.essai, false);
  assert.throws(() => creerDexpay({ ...REGLAGES, DEXPAY_API_SECRET: 'sk_live_x' }), /même environnement/);
  assert.throws(() => creerDexpay({ ...REGLAGES, DEXPAY_PUBLIC_KEY: '' }), /vont ensemble/);
  assert.throws(() => creerDexpay({ ...REGLAGES, ADRESSE_PUBLIQUE: 'http://localhost:4000' }), /ADRESSE_PUBLIQUE/);
});
