import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { contientComptesDemo } from '../src/activite.ts';
import { creerApp } from '../src/app.ts';
import { ouvrirBase, type Base } from '../src/db.ts';
import { installer, remplir } from '../src/exemples.ts';
import { creerComptePro } from '../src/pro.ts';

const JOUR = 86_400_000, depart = new Date(new Date().toISOString().slice(0, 10) + 'T15:00:00Z');
let app: FastifyInstance, base: Base, heure = depart, n = 0, client: string, awa: string, mariama: string, serigne: string;
const ctx = { get base() { return base; }, demo: true, maintenant: () => heure };
const appel = (a: () => FastifyInstance) => async (method: string, url: string, payload?: object, jeton?: string) => {
  const r = await a().inject({ method: method as 'GET', url: '/api' + encodeURI(url), payload, headers: jeton ? { authorization: `Bearer ${jeton}` } : {} });
  return { statut: r.statusCode, corps: r.json() };
};
const api = appel(() => app);
const connexion = (telephone: string, motDePasse = 'demo1234') => api('POST', '/connexion', { telephone, motDePasse });
const pro = async (role: string, telephone: string) => (await api('POST', '/pro/connexion', { role, telephone, motDePasse: 'demo1234' })).corps.jeton as string;
const dans = (j: number, h: number) => new Date(Date.parse(depart.toISOString().slice(0, 10)) + j * JOUR + h * 3_600_000);

before(async () => {
  base = await ouvrirBase(process.env.TEST_DATABASE_URL); await remplir(base, true); app = await creerApp(ctx, { limite: 100000 });
  client = (await connexion('770000400')).corps.jeton;
  [awa, mariama, serigne] = [await pro('restaurant', '770000100'), await pro('admin', '770000300'), await pro('admin', '770000301')];
  await base.q('DELETE FROM reservations');
});
after(async () => { await app.close(); await base.fermer(); });

test('client suspendu : aucune porte de retour, puis réactivation par l’administration', async () => {
  const c = (await connexion('770000401')).corps, id = c.utilisateur.id, tel = { telephone: '770000401' };
  const suspendre = (actif: boolean) => api('POST', `/pro/admin/comptes/client/${id}`, { actif }, mariama);
  // Un code demandé avant la suspension ne doit pas servir après.
  const { codeDemo } = (await api('POST', '/codes', { ...tel, usage: 'mot_de_passe' })).corps;
  assert.equal((await suspendre(false)).statut, 200);
  assert.equal((await api('GET', '/moi', undefined, c.jeton)).statut, 401);
  assert.equal((await connexion('770000401')).corps.code, 'suspendu');
  assert.equal((await connexion('770000401', 'mauvais-mdp')).corps.code, 'identifiants', 'ne révèle rien sans le bon mot de passe');
  assert.equal((await api('POST', '/comptes', { nom: 'Fatou Ndour', ...tel, motDePasse: 'nouveau-mdp' })).corps.code, 'existe');
  for (const usage of ['inscription', 'mot_de_passe']) assert.equal((await api('POST', '/codes', { ...tel, usage })).corps.codeDemo, undefined);
  assert.equal((await api('POST', '/mot-de-passe', { ...tel, code: codeDemo, motDePasse: 'nouveau-mdp' })).statut, 400);
  const liste = (await api('GET', '/pro/admin/comptes?q=Fatou', undefined, mariama)).corps;
  assert.equal(liste.find((x: any) => x.id === id && x.type === 'client').actif, false);
  await suspendre(true);
  assert.equal((await connexion('770000401')).statut, 200, 'ancien mot de passe conservé');
});

test('inscription non terminée : ni « suspendue » ni validée par l’administration', async () => {
  await api('POST', '/comptes', { nom: 'Jamais Vérifié', telephone: '770009001', motDePasse: 'motdepasse' });
  assert.equal((await api('GET', '/pro/admin/comptes?q=Jamais', undefined, mariama)).corps.length, 0);
  const [u] = await base.q(`SELECT id FROM utilisateurs WHERE telephone='+221770009001'`);
  assert.equal((await api('POST', `/pro/admin/comptes/client/${u.id}`, { actif: true }, mariama)).statut, 404);
});

test('avances : dues si venu, absent ou annulé trop tard, versées une seule fois', async () => {
  const finances = async () => (await api('GET', '/pro/restaurant/finances', undefined, awa)).corps, avant = await finances();
  const reserver = async (j: number, h: number) => (await api('POST', '/reservations', { cle: `cle-avance-${++n}`, restaurantId: 1, prevueLe: dans(j, h).toISOString(), personnes: 2, espace: 'Salle', moyenPaiement: 'Wave' }, client)).corps;
  const repondre = (id: number, statut: string) => api('POST', `/pro/restaurant/reservations/${id}`, { statut }, awa);
  const annuler = (id: number) => api('POST', `/reservations/${id}/annuler`, {}, client);
  const [venu, absent, tardive, atemps, refusee, oubliee] = await Promise.all([reserver(2, 12), reserver(2, 13), reserver(2, 14), reserver(5, 12), reserver(2, 15), reserver(1, 20)]);
  for (const v of [venu, absent, tardive, atemps, oubliee]) assert.equal((await repondre(v.id, 'confirmee')).statut, 200);
  await repondre(refusee.id, 'refusee');
  assert.equal((await finances()).avances, 0, 'rien n’est dû avant la visite');
  assert.equal((await api('GET', '/pro/admin/finances', undefined, serigne)).corps.avancesDetenues, 25_000);
  heure = dans(2, 11);
  await annuler(tardive.id); await annuler(atemps.id); await repondre(venu.id, 'honoree'); await repondre(absent.id, 'absente');
  // Le restaurant a oublié de noter l'arrivée de la veille : l'avance lui revient quand même.
  const f = await finances();
  assert.equal(f.avances, 20_000); assert.equal(f.aVerser, avant.aVerser + 20_000);
  const admin = (await api('GET', '/pro/admin/finances', undefined, serigne)).corps, ligne = admin.aVerser.find((x: any) => x.id === 1);
  assert.deepEqual([ligne.avances, ligne.net, admin.avancesDetenues], [20_000, f.aVerser, 20_000]);
  assert.deepEqual(admin.remboursements.filter((r: any) => r.motif === 'Avance de réservation').map((r: any) => r.montant), [5000, 5000]);

  const essais = await Promise.all([1, 2, 3].map(() => api('POST', '/pro/admin/versements', { restaurantId: 1 }, serigne)));
  assert.deepEqual(essais.map((r) => r.statut).sort(), [200, 409, 409]);
  const v = (await finances()).versements[0]; assert.deepEqual([v.montant, v.avances], [f.aVerser, 20_000]);
  assert.deepEqual([(await finances()).avances, (await finances()).aVerser], [0, 0]);
  assert.equal((await repondre(oubliee.id, 'annulee')).corps.code, 'verse', 'pas remboursée au client après versement');
  const periode = `du=${dans(0, 0).toISOString().slice(0, 10)}&au=${dans(6, 0).toISOString().slice(0, 10)}`;
  const releve = (await api('GET', `/pro/restaurant/releve?${periode}`, undefined, awa)).corps.filter((x: any) => x.avance);
  assert.deepEqual(releve.map((x: any) => [x.net, x.commission, x.versement]), Array(4).fill([5000, 0, 'En préparation']));
  assert.equal((await api('GET', `/pro/admin/rapport?${periode}`, undefined, serigne)).corps.filter((x: any) => x.mode === 'reservation').length, 6);
});

test('versement composé seulement d’avances', async () => {
  const [{ id }] = await base.q(`SELECT id FROM restaurants WHERE nom='La Terrasse du 14'`), [u] = await base.q(`SELECT id FROM utilisateurs WHERE telephone='+221770000400'`);
  await base.q('DELETE FROM reclamations WHERE commande_id IN (SELECT id FROM commandes WHERE restaurant_id=$1)', [id]);
  await base.q(`UPDATE commandes SET statut='annulee' WHERE restaurant_id=$1`, [id]);
  await base.q(`INSERT INTO reservations (numero,cle,utilisateur_id,restaurant_id,prevue_le,personnes,espace,avance,statut,statut_paiement,cree_le) VALUES ('R-T1','cle-terrasse',$1,$2,$3,2,'Salle',3000,'honoree','paye',$3)`, [u.id, id, heure]);
  const r = await api('POST', '/pro/admin/versements', { restaurantId: id }, serigne);
  assert.deepEqual([r.statut, r.corps.versements[0].montant, r.corps.versements[0].nombre], [200, 3000, 0]);
});

test('hors démonstration : base prête, administrateur, aucun compte public', async () => {
  const vraie = await ouvrirBase(process.env.TEST_DATABASE_URL_2), site = await creerApp({ base: vraie, demo: false, maintenant: () => new Date() }, { limite: 100000 }), v = appel(() => site);
  try {
    await installer(vraie, false); await installer(vraie, false);
    const compte = async (t: string) => (await vraie.q(`SELECT count(*)::int AS n FROM ${t}`))[0].n;
    assert.deepEqual([await compte('restaurants'), await compte('utilisateurs'), await compte('comptes_pro'), await compte('codes_promo'), await compte('questions')], [0, 0, 0, 0, 4]);
    assert.equal((await vraie.q(`SELECT valeur FROM reglages WHERE cle='commission_pourcent'`))[0].valeur, 10);
    assert.equal((await vraie.q(`SELECT 1 FROM reglages WHERE cle='avance_automatique'`)).length, 0);
    await creerComptePro(vraie, 'admin', 'Première Admin', '770008001', 'un-mot-de-passe', 'Administrateur');
    const { jeton } = (await v('POST', '/pro/connexion', { role: 'admin', telephone: '770008001', motDePasse: 'un-mot-de-passe' })).corps;
    for (const page of ['vue', 'finances', 'comptes', 'contenus', 'equipe', 'facturation']) assert.equal((await v('GET', `/pro/admin/${page}`, undefined, jeton)).statut, 200, page);
    const r = await v('POST', '/comptes', { nom: 'Omar Fall', telephone: '770008002', email: 'omar@exemple.sn', motDePasse: 'motdepasse' });
    assert.deepEqual([r.statut, r.corps.code], [503, 'envoi']);
    assert.deepEqual([await contientComptesDemo(vraie), await contientComptesDemo(base)], [false, true]);
  } finally { await site.close(); await vraie.fermer(); }
});

test('mise à jour : un client suspendu avant la correction le reste', async () => {
  const ancienne = await ouvrirBase();
  try {
    await remplir(ancienne, true);
    await ancienne.script(`ALTER TABLE utilisateurs DROP COLUMN suspendu; UPDATE utilisateurs SET verifie=false WHERE telephone='+221770000401'; INSERT INTO utilisateurs (nom,telephone,mot_de_passe) VALUES ('Non Vérifié','+221770009009','x')`);
    const { readFileSync } = await import('node:fs');
    await ancienne.script(readFileSync(new URL('../src/schema.sql', import.meta.url), 'utf8'));
    assert.deepEqual((await ancienne.q(`SELECT verifie, suspendu FROM utilisateurs WHERE telephone IN ('+221770000400','+221770000401','+221770009009') ORDER BY telephone`)).map((u) => [u.verifie, u.suspendu]), [[true, false], [true, true], [false, false]]);
  } finally { await ancienne.fermer(); }
});
