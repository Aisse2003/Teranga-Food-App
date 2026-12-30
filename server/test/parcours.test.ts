import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { creerApp } from '../src/app.ts';
import { ouvrirBase, type Base } from '../src/db.ts';
import { avancerDemo } from '../src/demo.ts';
import { remplir } from '../src/exemples.ts';

let app: FastifyInstance, base: Base, heure = new Date('2026-12-28T12:00:00Z'), cle = 0;
const ctx = { get base() { return base; }, demo: true, maintenant: () => heure };
const plus = (s: number) => { heure = new Date(heure.getTime() + s * 1000); };
async function api(method: string, url: string, payload?: object, jeton?: string) {
  const r = await app.inject({ method: method as 'GET', url: '/api' + encodeURI(url), payload, headers: jeton ? { authorization: `Bearer ${jeton}` } : {} });
  return { statut: r.statusCode, corps: r.json() };
}
async function inscrire(telephone: string) {
  const { corps } = await api('POST', '/comptes', { nom: 'Aïssatou Diop', telephone, motDePasse: 'motdepasse' });
  const { corps: s } = await api('POST', '/comptes/verifier', { telephone, code: corps.codeDemo });
  await api('POST', '/adresses', { libelle: 'Maison', commune: 'Mermoz-Sacré-Cœur', repere: 'Portail bleu' }, s.jeton);
  return s.jeton as string;
}
const commande = async (restaurantId = 1) => {
  const { corps: r } = await api('GET', `/restaurants/${restaurantId}`);
  const p = (n: string) => r.plats.find((x: any) => x.nom === n);
  return { restaurantId, mode: 'livraison', lignes: [
    { platId: p('Thiéboudienne rouge').id, quantite: 1, optionIds: [p('Thiéboudienne rouge').options.find((o: any) => o.nom === 'Légumes en plus').id] },
    { platId: p('Yassa poulet').id, quantite: 1, optionIds: [] }, { platId: p('Jus de bissap').id, quantite: 2, optionIds: [] }] };
};
const passer = async (jeton: string, extra: object = {}) => {
  const [a] = (await api('GET', '/adresses', undefined, jeton)).corps;
  return api('POST', '/commandes', { ...(await commande()), cle: `cle-test-${++cle}`, adresseId: a.id, moyenPaiement: 'Wave', totalAffiche: 9600, ...extra }, jeton);
};

before(async () => { base = await ouvrirBase(process.env.TEST_DATABASE_URL); await remplir(base); await base.q(`UPDATE reglages SET valeur=1 WHERE cle='avance_automatique'`); app = await creerApp(ctx, { limite: 100000 }); });
after(async () => { await app.close(); await base.fermer(); });

test('inscription, code faux, code bon, connexion', async () => {
  const { corps } = await api('POST', '/comptes', { nom: 'Omar Fall', telephone: '77 000 00 01', motDePasse: 'motdepasse' });
  assert.equal(corps.telephone, '+221770000001');
  const faux = corps.codeDemo === '000000' ? '111111' : '000000';
  assert.equal((await api('POST', '/comptes/verifier', { telephone: '770000001', code: faux })).corps.code, 'code');
  assert.equal((await api('POST', '/connexion', { telephone: '770000001', motDePasse: 'motdepasse' })).statut, 403);
  assert.equal((await api('POST', '/comptes/verifier', { telephone: '770000001', code: corps.codeDemo })).statut, 200);
  assert.equal((await api('POST', '/connexion', { telephone: '770000001', motDePasse: 'mauvais-mdp' })).statut, 401);
  assert.equal((await api('POST', '/connexion', { telephone: '770000001', motDePasse: 'motdepasse' })).statut, 200);
  assert.equal((await api('POST', '/comptes', { nom: 'Pirate', telephone: '770000001', motDePasse: 'autrechose' })).statut, 409);
});
test('le code est bloqué après 5 essais', async () => {
  const { corps } = await api('POST', '/comptes', { nom: 'Test', telephone: '770000002', motDePasse: 'motdepasse' });
  const faux = corps.codeDemo === '000000' ? '111111' : '000000';
  for (let i = 0; i < 5; i++) await api('POST', '/comptes/verifier', { telephone: '770000002', code: faux });
  assert.equal((await api('POST', '/comptes/verifier', { telephone: '770000002', code: corps.codeDemo })).corps.code, 'code_expire');
});
test('mot de passe oublié : change le mot de passe et ferme les sessions', async () => {
  const j = await inscrire('770000003');
  const { corps } = await api('POST', '/codes', { telephone: '770000003', usage: 'mot_de_passe' });
  assert.equal((await api('POST', '/mot-de-passe', { telephone: '770000003', code: corps.codeDemo, motDePasse: 'nouveau-mdp' })).statut, 200);
  assert.equal((await api('GET', '/moi', undefined, j)).statut, 401);
  assert.equal((await api('POST', '/codes', { telephone: '779999999', usage: 'mot_de_passe' })).corps.codeDemo, undefined);
});
test('recherche par plat, tri par note, commune non desservie', async () => {
  assert.deepEqual((await api('GET', '/restaurants?q=thieboudienne')).corps.map((r: any) => r.nom), ['La Marmite d’Awa']);
  assert.equal((await api('GET', '/restaurants?tri=note')).corps[0].nom, 'Pâtisserie Kandia');
  assert.equal((await api('GET', '/restaurants')).corps[0].distance, null);
  assert.equal((await api('GET', '/restaurants?lat=14.7125&lng=-17.4655')).corps.find((r: any) => r.nom === 'Pâtisserie Kandia').distance, 0);
  assert.equal((await api('GET', '/restaurants?commune=Yoff&service=livraison')).corps.some((r: any) => r.nom === 'Pâtisserie Kandia'), false);
});
test('devis : montants des maquettes (8 600, −860, +1 000 = 8 740)', async () => {
  const { corps: d } = await api('POST', '/devis', { ...(await commande()), commune: 'Mermoz-Sacré-Cœur', codePromo: 'bienvenue' });
  assert.deepEqual([d.sousTotal, d.reduction, d.frais, d.total], [8600, 860, 1000, 8740]);
  const loin = (await api('POST', '/devis', { ...(await commande()), commune: 'Pikine' })).corps;
  assert.match(loin.empechement, /ne livre pas/);
});
test('commande livrée de bout en bout, puis un seul avis', async () => {
  const j = await inscrire('770000004'), { statut, corps: c } = await passer(j, { codePromo: 'BIENVENUE', totalAffiche: 8740 });
  assert.equal(statut, 201); assert.equal(c.total, 8740); assert.equal(c.statutPaiement, 'paye');
  assert.equal((await api('POST', `/commandes/${c.id}/avis`, { repas: 5, service: 4 }, j)).statut, 409);
  for (let i = 0; i < 6; i++) { plus(10); await avancerDemo(ctx, 8); }
  const fin = (await api('GET', `/commandes/${c.id}`, undefined, j)).corps;
  assert.deepEqual(fin.evenements.map((e: any) => e.statut), ['en_attente', 'confirmee', 'en_preparation', 'prete', 'recuperee', 'en_livraison', 'livree']);
  assert.equal((await api('POST', `/commandes/${c.id}/avis`, { repas: 5, service: 4 }, j)).statut, 200);
  assert.equal((await api('POST', `/commandes/${c.id}/avis`, { repas: 5, service: 4 }, j)).statut, 409);
  assert.equal((await passer(j, { codePromo: 'BIENVENUE', totalAffiche: 8740 })).corps.code, 'promo');
});
test('un double appui ne crée qu’une commande', async () => {
  const j = await inscrire('770000005');
  const [a, b] = await Promise.all([passer(j, { cle: 'meme-cle-1' }), passer(j, { cle: 'meme-cle-1' })]);
  assert.equal(a.corps.id, b.corps.id);
  assert.equal((await api('GET', '/commandes', undefined, j)).corps.length, 1);
});
test('un total modifié, une adresse d’autrui ou un plat épuisé sont refusés', async () => {
  const j = await inscrire('770000006'), k = await inscrire('770000007');
  assert.equal((await passer(j, { totalAffiche: 1 })).corps.code, 'total');
  const [autre] = (await api('GET', '/adresses', undefined, k)).corps;
  assert.equal((await passer(j, { adresseId: autre.id })).statut, 400);
  const c = (await passer(k)).corps;
  assert.equal((await api('GET', `/commandes/${c.id}`, undefined, j)).statut, 404);
  assert.equal((await api('POST', `/commandes/${c.id}/annuler`, {}, j)).statut, 404);
  const r = (await api('GET', '/restaurants/1')).corps, gateau = r.plats.find((p: any) => !p.disponible);
  assert.equal((await api('POST', '/devis', { restaurantId: 1, mode: 'retrait', lignes: [{ platId: gateau.id, quantite: 1, optionIds: [] }] })).corps.code, 'plat');
});
test('refus du restaurant : remboursement ; annulation possible avant réponse seulement', async () => {
  const j = await inscrire('770000008'), base0 = await commande();
  base0.lignes[0] = { ...base0.lignes[0], remarque: 'test refus' } as any;
  const c = (await passer(j, { lignes: base0.lignes })).corps;
  plus(10); await avancerDemo(ctx, 8);
  const refusee = (await api('GET', `/commandes/${c.id}`, undefined, j)).corps;
  assert.deepEqual([refusee.statut, refusee.statutPaiement], ['refusee', 'rembourse']);
  const d = (await passer(j)).corps;
  assert.equal((await api('POST', `/commandes/${d.id}/annuler`, {}, j)).corps.statutPaiement, 'rembourse');
  const e = (await passer(j)).corps; plus(10); await avancerDemo(ctx, 8);
  assert.equal((await api('POST', `/commandes/${e.id}/annuler`, {}, j)).corps.code, 'trop_tard');
});
test('restaurant fermé : créneau obligatoire', async () => {
  const j = await inscrire('770000009'), avant = heure;
  heure = new Date('2026-12-29T03:00:00Z');
  assert.equal((await passer(j)).corps.code, 'ferme');
  const [creneau] = (await api('GET', '/restaurants/1/creneaux?pour=commande')).corps;
  assert.equal(creneau, '2026-12-29T08:30:00.000Z');
  assert.equal((await passer(j, { creneau })).statut, 201);
  assert.equal((await passer(j, { creneau: '2026-12-29T04:00:00Z' })).corps.code, 'creneau');
  heure = avant;
});
test('réservation avec avance, puis annulation selon le délai', async () => {
  const j = await inscrire('770000010');
  const demande = { cle: 'resa-0001', restaurantId: 1, prevueLe: '2026-12-31T20:00:00Z', personnes: 4, espace: 'Terrasse' };
  assert.equal((await api('POST', '/reservations', demande, j)).corps.code, 'paiement');
  const { corps: v } = await api('POST', '/reservations', { ...demande, moyenPaiement: 'Wave' }, j);
  assert.equal(v.avance, 5000);
  plus(10); await avancerDemo(ctx, 8);
  assert.equal((await api('GET', `/reservations/${v.id}`, undefined, j)).corps.statut, 'confirmee');
  const avant = heure; heure = new Date('2026-12-31T10:00:00Z');
  const { corps: w } = await api('POST', '/reservations', { ...demande, cle: 'resa-0002', moyenPaiement: 'Wave' }, j);
  plus(10); await avancerDemo(ctx, 8);
  assert.equal((await api('POST', `/reservations/${w.id}/annuler`, {}, j)).corps.statutPaiement, 'avance_perdue');
  heure = avant;
  assert.equal((await api('POST', `/reservations/${v.id}/annuler`, {}, j)).corps.statutPaiement, 'rembourse');
});
test('suppression du compte : bloquée si commande en cours, puis données effacées', async () => {
  const j = await inscrire('770000011'), c = (await passer(j)).corps;
  assert.equal((await api('DELETE', '/moi', { motDePasse: 'motdepasse' }, j)).statut, 409);
  await api('POST', `/commandes/${c.id}/annuler`, {}, j);
  assert.equal((await api('DELETE', '/moi', { motDePasse: 'faux' }, j)).statut, 403);
  assert.equal((await api('DELETE', '/moi', { motDePasse: 'motdepasse' }, j)).statut, 200);
  assert.equal((await base.q('SELECT adresse FROM commandes WHERE id=$1', [c.id]))[0].adresse, null);
  assert.ok(await inscrire('770000011'));
});
