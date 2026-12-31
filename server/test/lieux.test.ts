import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { creerApp } from '../src/app.ts';
import { ouvrirBase, type Base } from '../src/db.ts';
import { remplir } from '../src/exemples.ts';
import { centreDe, REGIONS, VILLES } from '../src/lieux.ts';

let app: FastifyInstance, base: Base;
before(async () => { base = await ouvrirBase(process.env.TEST_DATABASE_URL); await remplir(base, true); app = await creerApp({ base, demo: true, maintenant: () => new Date(new Date().toISOString().slice(0, 10) + 'T15:00:00Z') }, { limite: 100000 }); });
after(async () => { await app.close(); await base.fermer(); });
const noms = async (q: string) => (await app.inject({ method: 'GET', url: '/api' + encodeURI(`/restaurants?${q}`) })).json().map((r: any) => r.nom).sort();

test('la liste du pays est complète et chaque commune est unique', () => {
  const departements = Object.values(REGIONS).flatMap((d) => Object.entries(d)), communes = departements.flatMap(([, l]) => l);
  assert.deepEqual([Object.keys(REGIONS).length, departements.length, communes.length, new Set(communes).size], [14, 46, 558, 558]);
  for (const [v, l] of Object.entries(VILLES)) for (const c of [v, ...l]) assert.ok(communes.includes(c), c);
  for (const c of communes) { const [la, lo] = centreDe(c); assert.ok(la > 12 && la < 17 && lo > -18 && lo < -11, c); }
});
test('restaurants filtrés par région, département et ville', async () => {
  const tous = await noms('');
  assert.ok(tous.length >= 5);
  assert.deepEqual(await noms('region=Dakar'), tous); assert.deepEqual(await noms('departement=Dakar'), tous); assert.deepEqual(await noms('ville=Dakar'), tous);
  assert.deepEqual(await noms('ville=Ouakam'), ['Dibiterie Baobab Rouge', 'La Terrasse du 14']);
  assert.deepEqual(await noms('region=Ziguinchor'), []); assert.deepEqual(await noms('departement=Pikine'), []); assert.deepEqual(await noms('region=Thiès&ville=Ouakam'), []);
});
test('un restaurant s’inscrit avec une commune de la liste et part du bon endroit', async () => {
  const inscrire = (commune: string, telephone: string) => app.inject({ method: 'POST', url: '/api/pro/restaurant/inscription', payload: { nom: 'Chez Fanta', cuisines: ['Pizzeria'], commune, adresse: 'Près du marché', responsable: 'Fanta Sané', telephone, email: 'fanta@exemple.sn', motDePasse: 'motdepasse1' } });
  const non = await inscrire('Nulle part', '770009101'); assert.deepEqual([non.statusCode >= 400, non.json().code], [true, 'commune']);
  const oui = await inscrire('Diembéring', '770009102'); assert.ok(oui.statusCode < 300, oui.body);
  const [r] = await base.q(`SELECT latitude, longitude FROM restaurants WHERE nom='Chez Fanta'`); assert.deepEqual([Number(r.latitude), Number(r.longitude)], centreDe('Diembéring'));
});
