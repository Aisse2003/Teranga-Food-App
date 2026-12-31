import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { creerApp } from '../src/app.ts';
import { ouvrirBase, type Base } from '../src/db.ts';
import { remplir } from '../src/exemples.ts';

let app: FastifyInstance, base: Base, n = 0;
const maintenant = new Date(new Date().toISOString().slice(0, 10) + 'T15:00:00Z');
const ctx = { get base() { return base; }, demo: true, maintenant: () => maintenant };
async function api(method: string, url: string, payload?: object, jeton?: string) {
  const r = await app.inject({ method: method as 'GET', url: '/api' + encodeURI(url), payload, headers: jeton ? { authorization: `Bearer ${jeton}` } : {} });
  return { statut: r.statusCode, corps: r.json() };
}
const pro = async (role: string, telephone: string, motDePasse = 'demo1234') => (await api('POST', '/pro/connexion', { role, telephone, motDePasse })).corps.jeton as string;
let client: string, awa: string, khady: string, modou: string, moussa: string, ousmane: string, mariama: string, serigne: string;
async function inscrire(role: string, corps: any) {
  const r = await api('POST', `/pro/${role}/inscription`, corps);
  assert.equal((await api('POST', '/pro/connexion', { role, telephone: corps.telephone, motDePasse: corps.motDePasse })).corps.code, 'non_verifie');
  return (await api('POST', '/pro/verifier', { role, telephone: corps.telephone, code: r.corps.codeDemo })).corps;
}
const PIXEL = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

before(async () => {
  base = await ouvrirBase(process.env.TEST_DATABASE_URL); await remplir(base, true); app = await creerApp(ctx, { limite: 100000 });
  client = (await api('POST', '/connexion', { telephone: '770000400', motDePasse: 'demo1234' })).corps.jeton;
  [awa, khady, modou, moussa, ousmane, mariama, serigne] = await Promise.all([pro('restaurant', '770000100'), pro('restaurant', '770000101'), pro('restaurant', '770000110'), pro('livreur', '770000200'), pro('livreur', '770000201'), pro('admin', '770000300'), pro('admin', '770000301')]);
  // Les commandes d'exemple en cours sont mises de côté pour que chaque test parte de zéro.
  await base.q(`UPDATE commandes SET statut='annulee' WHERE statut IN ('en_attente','en_preparation')`);
});
after(async () => { await app.close(); await base.fermer(); });

async function commander(moyenPaiement = 'Wave', mode = 'livraison') {
  const r = (await api('GET', '/restaurants/1')).corps, [a] = (await api('GET', '/adresses', undefined, client)).corps, p = r.plats[0];
  const { statut, corps } = await api('POST', '/commandes', { cle: `cle-espace-${++n}`, restaurantId: 1, mode, lignes: [{ platId: p.id, quantite: 2, optionIds: [] }], moyenPaiement, totalAffiche: 7000 + (mode === 'livraison' ? 1000 : 0), ...(mode === 'livraison' && { adresseId: a.id }) }, client);
  assert.equal(statut, 201, corps.erreur);
  return corps;
}
const prete = async (id: number) => { await api('POST', `/pro/restaurant/commandes/${id}/accepter`, { minutes: 20 }, khady); return api('POST', `/pro/restaurant/commandes/${id}/prete`, {}, khady); };

test('une commande traverse les quatre espaces', async () => {
  const c = await commander('Espèces');
  assert.equal((await api('GET', '/pro/livreur/missions', undefined, moussa)).corps.disponibles.length, 0, 'rien avant l’accord du restaurant');
  assert.equal((await api('POST', `/pro/restaurant/commandes/${c.id}/accepter`, { minutes: 20 }, khady)).corps.statut, 'en_preparation');
  const vue = (await api('GET', '/pro/livreur/missions', undefined, moussa)).corps.disponibles[0];
  assert.equal(vue.gain, 800); assert.equal(vue.adresse, undefined); assert.equal(vue.client, undefined);
  const [x, y] = await Promise.all([api('POST', `/pro/livreur/missions/${c.id}/accepter`, {}, moussa), api('POST', `/pro/livreur/missions/${c.id}/accepter`, {}, ousmane)]);
  assert.deepEqual([x.statut, y.statut].sort(), [200, 409], 'un seul livreur obtient la mission');
  const l = x.statut === 200 ? moussa : ousmane, autre = l === moussa ? ousmane : moussa;
  assert.equal((await api('POST', `/pro/livreur/missions/${c.id}/recuperer`, {}, l)).corps.code, 'etape', 'pas encore prête');
  await api('POST', `/pro/restaurant/commandes/${c.id}/prete`, {}, khady);
  assert.equal((await api('POST', `/pro/livreur/missions/${c.id}/recuperer`, {}, autre)).statut, 404);
  assert.match((await api('POST', `/pro/livreur/missions/${c.id}/recuperer`, {}, l)).corps.miennes[0].adresse, /Portail bleu/);
  const code = (await api('GET', `/commandes/${c.id}`, undefined, client)).corps.codeRemise;
  assert.equal(JSON.stringify((await api('GET', '/pro/livreur/missions', undefined, l)).corps).includes('codeRemise'), false, 'le livreur ne voit pas le code');
  assert.equal((await api('POST', `/pro/livreur/missions/${c.id}/livrer`, { code: code === '0000' ? '1111' : '0000', especesRecues: true }, l)).corps.code, 'code');
  assert.equal((await api('POST', `/pro/livreur/missions/${c.id}/livrer`, { code, especesRecues: false }, l)).corps.code, 'especes');
  const avant = (await api('GET', '/pro/livreur/gains', undefined, l)).corps.especes;
  assert.equal((await api('POST', `/pro/livreur/missions/${c.id}/livrer`, { code, especesRecues: true }, l)).statut, 200);
  assert.equal((await api('GET', '/pro/livreur/gains', undefined, l)).corps.especes, avant + 8000);
  assert.equal((await api('GET', `/commandes/${c.id}`, undefined, client)).corps.statut, 'livree');
  const [e] = await base.q('SELECT commission, statut_paiement FROM commandes WHERE id=$1', [c.id]);
  assert.deepEqual([e.commission, e.statut_paiement], [700, 'paye']);
});
test('le code de remise se bloque après 5 essais', async () => {
  const c = await commander('Wave', 'retrait'); await prete(c.id);
  const bon = c.codeRemise, faux = bon === '0000' ? '1111' : '0000';
  for (let i = 0; i < 5; i++) await api('POST', `/pro/restaurant/commandes/${c.id}/remise`, { code: faux }, khady);
  assert.equal((await api('POST', `/pro/restaurant/commandes/${c.id}/remise`, { code: bon }, khady)).corps.code, 'code_bloque');
});
test('chacun reste dans son espace', async () => {
  const c = await commander();
  assert.equal((await api('POST', `/pro/restaurant/commandes/${c.id}/accepter`, { minutes: 20 }, modou)).statut, 404, 'autre restaurant');
  assert.equal((await api('GET', '/pro/restaurant/finances', undefined, khady)).statut, 403, 'rôle Commandes');
  assert.equal((await api('GET', '/pro/admin/vue', undefined, awa)).statut, 401);
  assert.equal((await api('GET', '/pro/restaurant/commandes', undefined, client)).statut, 401);
  assert.equal((await api('GET', '/pro/admin/litiges', undefined, serigne)).statut, 403, 'rôle Finances');
  assert.equal((await api('POST', `/pro/restaurant/commandes/${c.id}/refuser`, { motif: 'Plat épuisé' }, khady)).corps.statutPaiement, 'rembourse');
});
test('dossier livreur : document privé, validation, puis disponibilité', async () => {
  const s = await inscrire('livreur', { nom: 'Ndèye Faye', telephone: '770000250', motDePasse: 'motdepasse', moyen: 'Vélo', urgence: 'Sa sœur', versement: 'Wave', zones: ['Yoff', 'Ouakam'] });
  assert.equal((await api('POST', '/pro/livreur/disponible', { disponible: true }, s.jeton)).statut, 403);
  assert.equal((await api('POST', '/pro/livreur/documents/identite', { image: Buffer.from('<script>').toString('base64') }, s.jeton)).corps.code, 'image');
  assert.equal((await api('POST', '/pro/livreur/documents/identite', { image: PIXEL }, s.jeton)).corps.documents[0].fourni, true);
  const [d] = await base.q('SELECT image_id, compte_id FROM documents d JOIN comptes_pro p ON p.id=d.compte_id WHERE p.nom=\'Ndèye Faye\'');
  assert.equal((await api('GET', `/images/${d.image_id}`)).statut, 404, 'une pièce d’identité n’est jamais publique');
  assert.match((await api('GET', `/pro/admin/documents/${d.compte_id}/identite`, undefined, mariama)).corps.image, /^data:image\/png/);
  assert.equal((await api('POST', `/pro/admin/dossiers/livreurs/${d.compte_id}`, { statut: 'refuse' }, mariama)).statut, 400, 'un refus doit être expliqué');
  assert.equal((await api('POST', `/pro/admin/dossiers/livreurs/${d.compte_id}`, { statut: 'valide' }, mariama)).statut, 200);
  assert.equal((await api('POST', '/pro/livreur/disponible', { disponible: true }, s.jeton)).corps.disponible, true);
});
test('nouveau restaurant : invisible jusqu’à la validation', async () => {
  const s = await inscrire('restaurant', { nom: 'Chez Fatim', cuisines: ['Cuisine sénégalaise', 'Grillades'], logo: `data:image/png;base64,${PIXEL}`, commune: 'Yoff', adresse: 'Yoff, plage', responsable: 'Fatim Seck', telephone: '770000150', motDePasse: 'motdepasse' });
  assert.match((await api('GET', '/pro/restaurant/moi', undefined, s.jeton)).corps.restaurant.logo, /^\/api\/images\//);
  const plat = { nom: 'Domoda', description: 'Sauce tomate', categorie: 'Plats', prix: 2500, preparationMin: 20, illustration: 'thieb', allergenes: '', options: [{ groupe: 'portion', nom: 'Grande', prix: 500 }] };
  const [p] = (await api('POST', '/pro/restaurant/plats', plat, s.jeton)).corps;
  const voir = async () => (await api('GET', '/restaurants?q=domoda')).corps.length;
  assert.equal(await voir(), 0);
  const d = (await api('GET', '/pro/admin/dossiers', undefined, mariama)).corps.restaurants.find((r: any) => r.nom === 'Chez Fatim');
  await api('POST', `/pro/admin/dossiers/restaurants/${d.id}`, { statut: 'valide' }, mariama);
  assert.equal(await voir(), 1);
  assert.equal((await api('PUT', `/pro/restaurant/plats/${p.id}`, { ...plat, prix: 1 }, awa)).statut, 404, 'plat d’un autre restaurant');
  const modifie = (await api('PUT', `/pro/restaurant/plats/${p.id}`, { ...plat, prix: 2700, options: p.options }, s.jeton)).corps[0];
  assert.deepEqual([modifie.prix, modifie.options[0].id], [2700, p.options[0].id]);
});
test('plusieurs cuisines et logo : inscription, filtre, modification', async () => {
  const fiche = async () => (await api('GET', '/restaurants?q=chez fatim')).corps[0], jeton = await pro('restaurant', '770000150', 'motdepasse'), r = await fiche();
  assert.equal(r.cuisine, 'Cuisine sénégalaise · Grillades');
  assert.equal((await app.inject({ url: r.logo })).headers['content-type'], 'image/png');
  for (const [cuisine, attendu] of [['Grillades', true], ['Cuisine sénégalaise', true], ['Pizzeria', false]] as const) assert.equal((await api('GET', `/restaurants?cuisine=${cuisine}`)).corps.some((x: any) => x.id === r.id), attendu, cuisine);
  const changer = (corps: object, qui = jeton) => api('PUT', '/pro/restaurant/identite', corps, qui);
  for (const cuisines of [[], ['Inconnue'], ['Pizzeria', 'Pizzeria']]) assert.equal((await changer({ cuisines })).statut, 400);
  assert.equal((await changer({ cuisines: ['Pizzeria'], logo: 'bm9u' })).statut, 400, 'un fichier qui n’est pas une image est refusé');
  assert.equal((await changer({ cuisines: ['Pizzeria'] }, khady)).statut, 403, 'réservé au gérant');
  assert.equal((await fiche()).logo, r.logo);
  assert.equal((await changer({ cuisines: ['Pizzeria', 'Traiteur'] })).statut, 200);
  assert.deepEqual([(await fiche()).cuisine, (await fiche()).logo], ['Pizzeria · Traiteur', r.logo], 'sans logo envoyé, il reste');
  assert.equal((await api('POST', '/pro/admin/categories/supprimer', { genre: 'restaurant', nom: 'Traiteur' }, await pro('admin', '770000300'))).statut, 409, 'une cuisine choisie en second est utilisée');
  // Une deuxième adresse partage le logo : l'image reste tant qu'une adresse l'utilise.
  assert.equal((await api('POST', '/pro/restaurant/etablissements', { nom: 'Chez Fatim 2', commune: 'Yoff', adresse: 'Yoff, gare', copierMenu: false }, jeton)).statut, 200);
  await changer({ cuisines: ['Pizzeria'], logo: '' });
  assert.equal((await fiche()).logo, null); assert.equal((await app.inject({ url: r.logo })).statusCode, 200);
  await base.q(`DELETE FROM acces_restaurants WHERE restaurant_id=(SELECT id FROM restaurants WHERE nom='Chez Fatim 2')`); await base.q(`DELETE FROM restaurants WHERE nom='Chez Fatim 2'`);
  await changer({ cuisines: ['Pizzeria'], logo: PIXEL }); const nouveau = (await fiche()).logo;
  await changer({ cuisines: ['Pizzeria'], logo: '' }); assert.equal((await app.inject({ url: nouveau })).statusCode, 404, 'l’ancien logo est effacé');
});
test('attribution manuelle, prime et suspension de zone', async () => {
  const c = await commander(); await api('POST', `/pro/restaurant/commandes/${c.id}/accepter`, { minutes: 15 }, khady);
  await api('POST', '/pro/admin/couverture', { commune: 'Mermoz-Sacré-Cœur', prime: 500, suspendue: false, renfort: false }, mariama);
  const [l] = (await api('GET', `/pro/admin/commandes/${c.id}/livreurs`, undefined, mariama)).corps;
  assert.equal((await api('POST', `/pro/admin/commandes/${c.id}/attribuer`, { livreurId: l.id }, mariama)).statut, 200);
  assert.equal((await base.q('SELECT gain_livreur FROM commandes WHERE id=$1', [c.id]))[0].gain_livreur, 1300);
  await api('POST', '/pro/admin/couverture', { commune: 'Mermoz-Sacré-Cœur', prime: 0, suspendue: true, renfort: false }, mariama);
  const p = (await api('GET', '/restaurants/1')).corps.plats[0];
  assert.match((await api('POST', '/devis', { restaurantId: 1, mode: 'livraison', commune: 'Mermoz-Sacré-Cœur', lignes: [{ platId: p.id, quantite: 2, optionIds: [] }] })).corps.empechement, /suspendue/);
  await api('POST', '/pro/admin/couverture', { commune: 'Mermoz-Sacré-Cœur', prime: 0, suspendue: false, renfort: false }, mariama);
});
test('litige à la charge du restaurant, retenu sur un versement à double contrôle', async () => {
  const l = (await api('GET', '/pro/admin/litiges', undefined, mariama)).corps.find((x: any) => x.motif === 'Commande incomplète');
  assert.equal((await api('POST', `/pro/admin/litiges/${l.id}/clore`, { montant: l.total + 1, aCharge: 'Restaurant', decision: 'Boissons oubliées' }, mariama)).corps.code, 'montant');
  assert.equal((await api('POST', `/pro/admin/litiges/${l.id}/clore`, { montant: 1600, aCharge: 'Restaurant', decision: 'Boissons oubliées' }, mariama)).statut, 200);
  const f = (await api('GET', '/pro/restaurant/finances', undefined, awa)).corps;
  assert.equal(f.retenues, 1600);
  const v = (await api('POST', '/pro/admin/versements', { restaurantId: 1 }, serigne)).corps.versements[0];
  assert.equal(v.montant, f.aVerser);
  assert.equal((await api('POST', '/pro/admin/versements', { restaurantId: 1 }, serigne)).statut, 409, 'jamais payé deux fois');
  assert.equal((await api('POST', `/pro/admin/versements/${v.id}/confirmer`, {}, serigne)).corps.code, 'double_controle');
  assert.equal((await api('POST', `/pro/admin/versements/${v.id}/confirmer`, {}, mariama)).corps.versements[0].statut, 'verse');
});
test('espèces : pas plus que le solde, confirmées par les finances ; plafond respecté', async () => {
  const s = (await api('GET', '/pro/livreur/gains', undefined, moussa)).corps;
  assert.equal((await api('POST', '/pro/livreur/reversements', { montant: s.especes + 100, moyen: 'Wave' }, moussa)).corps.code, 'montant');
  await base.q(`UPDATE reglages SET valeur=$1 WHERE cle='plafond_especes'`, [s.especes + 7999]);
  await base.q(`UPDATE commandes SET statut='annulee' WHERE statut IN ('en_preparation','prete','en_livraison')`);
  const c = await commander('Espèces'); await prete(c.id);
  assert.equal((await api('GET', '/pro/livreur/missions', undefined, moussa)).corps.disponibles.length, 0);
  await base.q(`UPDATE reglages SET valeur=50000000 WHERE cle='plafond_especes'`);
  assert.equal((await api('GET', '/pro/livreur/missions', undefined, moussa)).corps.disponibles.length, 1);
  if (s.especes) {
    await api('POST', '/pro/livreur/reversements', { montant: s.especes, moyen: 'Wave' }, moussa);
    const [r] = (await api('GET', '/pro/admin/finances', undefined, serigne)).corps.reversements;
    await api('POST', `/pro/admin/reversements/${r.id}`, { recu: true }, serigne);
    assert.equal((await api('GET', '/pro/livreur/gains', undefined, moussa)).corps.especes, 0);
  }
});
test('livraison impossible : ouvre un dossier pour l’assistance, caché au client', async () => {
  const c = (await api('GET', '/pro/livreur/missions', undefined, moussa)).corps.disponibles[0];
  await api('POST', `/pro/livreur/missions/${c.id}/accepter`, {}, moussa); await api('POST', `/pro/livreur/missions/${c.id}/recuperer`, {}, moussa);
  await api('POST', `/pro/livreur/missions/${c.id}/echec`, { motif: 'Client absent ou injoignable' }, moussa);
  assert.equal((await api('GET', `/commandes/${c.id}`, undefined, client)).corps.statut, 'echec');
  assert.match((await api('GET', '/pro/admin/litiges', undefined, mariama)).corps[0].motif, /Livraison impossible/);
  assert.equal((await api('GET', '/reclamations', undefined, client)).corps.length, 0);
});
test('un membre suspendu perd l’accès aussitôt ; tous les écrans se chargent', async () => {
  for (const u of ['moi', 'tableau', 'commandes', 'plats', 'reservations', 'reglages', 'finances', 'equipe']) assert.equal((await api('GET', `/pro/restaurant/${u}`, undefined, awa)).statut, 200, u);
  for (const u of ['moi', 'vue', 'commandes', 'couverture', 'dossiers', 'comptes', 'litiges', 'finances', 'contenus', 'equipe']) assert.equal((await api('GET', `/pro/admin/${u}`, undefined, mariama)).statut, 200, u);
  const m = (await api('GET', '/pro/restaurant/equipe', undefined, awa)).corps.membres.find((x: any) => x.nom === 'Khady Sow');
  await api('POST', `/pro/restaurant/equipe/${m.id}`, { actif: false }, awa);
  assert.equal((await api('GET', '/pro/restaurant/commandes', undefined, khady)).statut, 401);
});
