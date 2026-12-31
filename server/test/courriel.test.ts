import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { creerApp } from '../src/app.ts';
import { ouvrirBase, type Base } from '../src/db.ts';
import { installer } from '../src/exemples.ts';

let base: Base, app: Awaited<ReturnType<typeof creerApp>>, heure = new Date('2026-12-31T12:00:00Z'), panne = false;
const envois: { a: string; texte: string }[] = [];
const courriel = { async envoyer(a: string, _s: string, texte: string) { if (panne) throw Object.assign(new Error('panne')); envois.push({ a, texte }); } };
const poster = async (url: string, payload: object) => { const r = await app.inject({ method: 'POST', url: `/api${url}`, payload }); return { statut: r.statusCode, corps: r.json() }; };
const code = () => envois.at(-1)!.texte.match(/\d{6}/)![0];
const client = { nom: 'Awa Diop', telephone: '771112233', email: 'Awa@exemple.sn', motDePasse: 'motdepasse1' };

before(async () => {
  base = await ouvrirBase(process.env.TEST_DATABASE_URL_3); await installer(base, false);
  app = await creerApp({ base, demo: false, courriel, maintenant: () => heure }, { limite: 100000 });
});
after(async () => { await app.close(); await base.fermer(); });

test('le code part par e-mail et n’est jamais dans la réponse', async () => {
  assert.deepEqual((await poster('/comptes', { ...client, email: undefined })).corps.code, 'email');
  const r = await poster('/comptes', client);
  assert.equal(r.statut, 200); assert.deepEqual(Object.keys(r.corps), ['telephone']); assert.equal(envois.at(-1)!.a, 'awa@exemple.sn');
  const v = await poster('/comptes/verifier', { telephone: client.telephone, code: code() });
  assert.equal(v.statut, 200); assert.ok(v.corps.jeton);
});
test('mot de passe oublié : même réponse avec ou sans compte, même en cas de panne', async () => {
  const n = envois.length, connu = await poster('/codes', { telephone: client.telephone, usage: 'mot_de_passe' });
  assert.equal(envois.length, n + 1); assert.deepEqual(Object.keys(connu.corps), ['telephone']);
  assert.equal((await poster('/codes', { telephone: '770009999', usage: 'mot_de_passe' })).statut, 200); assert.equal(envois.length, n + 1);
  const bon = code(); heure = new Date(heure.getTime() + 60_000); panne = true;
  assert.equal((await poster('/codes', { telephone: client.telephone, usage: 'mot_de_passe' })).statut, 200); panne = false;
  assert.notEqual((await poster('/mot-de-passe', { telephone: client.telephone, code: bon, motDePasse: 'nouveaumdp1' })).statut, 200);
  assert.equal((await poster('/codes', { telephone: client.telephone, usage: 'mot_de_passe' })).statut, 200);
  assert.equal((await poster('/mot-de-passe', { telephone: client.telephone, code: code(), motDePasse: 'nouveaumdp1' })).statut, 200);
});
test('une inscription non terminée ne bloque pas l’e-mail, et une boîte n’est pas inondée', async () => {
  const email = 'cible@exemple.sn', essai = (telephone: string) => poster('/comptes', { ...client, telephone, email });
  for (const t of ['770000001', '770000002', '770000003']) assert.equal((await essai(t)).statut, 200);
  assert.equal((await essai('770000004')).statut, 429);
  heure = new Date(heure.getTime() + 11 * 60_000);
  assert.equal((await essai('770000004')).statut, 200);
});
test('restaurant et livreur reçoivent aussi leur code', async () => {
  const r = { nom: 'Chez Awa', cuisines: ['Pizzeria'], commune: 'Dakar-Plateau', adresse: 'Rue 10', responsable: 'Awa Diop', telephone: '772223344', motDePasse: 'motdepasse1' };
  assert.equal((await poster('/pro/restaurant/inscription', r)).corps.code, 'email');
  assert.equal((await poster('/pro/restaurant/inscription', { ...r, email: 'resto@exemple.sn' })).statut, 200); assert.equal(envois.at(-1)!.a, 'resto@exemple.sn');
  assert.equal((await poster('/pro/verifier', { role: 'restaurant', telephone: r.telephone, code: code() })).statut, 200);
  const l = { nom: 'Ibou Fall', telephone: '773334455', email: 'ibou@exemple.sn', motDePasse: 'motdepasse1', moyen: 'Moto', urgence: 'Awa 77', versement: 'Wave', zones: ['Dakar-Plateau'] };
  assert.equal((await poster('/pro/livreur/inscription', l)).statut, 200); assert.equal(envois.at(-1)!.a, 'ibou@exemple.sn');
  assert.equal((await poster('/pro/verifier', { role: 'livreur', telephone: l.telephone, code: code() })).statut, 200);
});
