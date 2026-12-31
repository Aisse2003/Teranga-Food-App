import type { FastifyInstance } from 'fastify';
import type { Base } from './db.ts';
import { avecId, corps, enregistrerImage, envoiImage, exigerPro, noter, texte } from './pro.ts';
import { refuser, type Contexte } from './outils.ts';

export const jourTexte = (d: Date) => d.toISOString().slice(0, 10);
const JOUR = { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' } as const;
/** Un restaurant peut avoir plusieurs cuisines, gardées dans une seule colonne : « Pizzeria · Grillades ». */
export const ENTRE_CUISINES = ' · ', A_LA_CUISINE = (valeur: string) => `${valeur} = ANY(string_to_array(cuisine, '${ENTRE_CUISINES}'))`;
export async function categories(base: Base, genre: string) { return (await base.q<{ nom: string }>('SELECT nom FROM categories WHERE genre=$1 ORDER BY ordre, nom', [genre])).map((c) => c.nom); }

/** Bannières, catégories, questions fréquentes et textes légaux : lecture publique, écriture par le rôle Contenus. */
export function routesContenus(app: FastifyInstance, ctx: Contexte) {
  const { base } = ctx, A = 'admin' as const;
  app.get<{ Querystring: { commune?: string } }>('/bannieres', { schema: { querystring: { type: 'object', properties: { commune: { type: 'string', maxLength: 60 } } } } }, async (req) =>
    base.q(`SELECT b.id, b.titre, b.texte, b.image, b.restaurant_id AS "restaurantId", b.sponsorise FROM bannieres b LEFT JOIN restaurants r ON r.id=b.restaurant_id WHERE b.actif AND $1 BETWEEN b.debut AND b.fin AND (b.commune IS NULL OR b.commune=$2) AND (b.restaurant_id IS NULL OR r.actif) ORDER BY b.id`, [jourTexte(ctx.maintenant()), req.query.commune ?? null]));
  app.get('/categories', async () => ({ restaurants: await categories(base, 'restaurant'), plats: await categories(base, 'plat') }));
  app.get('/questions', async () => base.q('SELECT id, question, reponse FROM questions ORDER BY id'));
  app.get('/textes', async () => Object.fromEntries((await base.q('SELECT cle, contenu FROM textes')).map((t) => [t.cle, t.contenu])));

  const tout = async () => ({
    bannieres: await base.q('SELECT b.id, b.titre, b.texte, b.image, b.restaurant_id AS "restaurantId", b.sponsorise, b.commune, b.debut, b.fin, b.actif, r.nom AS restaurant FROM bannieres b LEFT JOIN restaurants r ON r.id=b.restaurant_id ORDER BY b.id DESC'),
    categories: await base.q(`SELECT genre, nom, (CASE genre WHEN 'plat' THEN (SELECT count(*) FROM plats WHERE categorie=c.nom AND NOT supprime) ELSE (SELECT count(*) FROM restaurants WHERE ${A_LA_CUISINE('c.nom')}) END)::int AS nombre FROM categories c ORDER BY genre, ordre, nom`),
    questions: await base.q('SELECT id, question, reponse FROM questions ORDER BY id'), textes: await base.q('SELECT cle, contenu FROM textes ORDER BY cle'),
    restaurants: await base.q('SELECT id, nom FROM restaurants WHERE actif ORDER BY nom'),
  });
  app.post<{ Body: { image: string } }>('/pro/admin/photos', envoiImage, async (req) => ({ illustration: `/api/images/${await enregistrerImage(base, await exigerPro(ctx, req, A, 'contenus'), req.body.image, false)}` }));
  app.get('/pro/admin/pages', async (req) => { await exigerPro(ctx, req, A, 'contenus'); return tout(); });
  app.post<{ Body: any }>('/pro/admin/bannieres', corps({ id: { type: 'integer' }, titre: texte(3, 60), texte: texte(0, 80), image: { type: 'string', pattern: '^/api/(images|photos)/[\\w.-]+$' }, restaurantId: { type: 'integer' }, sponsorise: { type: 'boolean' }, commune: texte(0, 60), debut: JOUR, fin: JOUR, actif: { type: 'boolean' } }, ['titre', 'texte', 'image', 'sponsorise', 'commune', 'debut', 'fin', 'actif']), async (req) => {
    const c = await exigerPro(ctx, req, A, 'contenus'), b = req.body as any;
    if (b.fin < b.debut) refuser('La date de fin doit suivre la date de début.', 'saisie');
    if (b.sponsorise && !b.restaurantId) refuser('Une bannière sponsorisée doit indiquer son restaurant.', 'saisie');
    const v = [b.titre.trim(), b.texte.trim(), b.image, b.restaurantId ?? null, b.sponsorise, b.commune || null, b.debut, b.fin, b.actif];
    if (b.id) await base.q('UPDATE bannieres SET titre=$1,texte=$2,image=$3,restaurant_id=$4,sponsorise=$5,commune=$6,debut=$7,fin=$8,actif=$9 WHERE id=$10', [...v, b.id]);
    else await base.q('INSERT INTO bannieres (titre,texte,image,restaurant_id,sponsorise,commune,debut,fin,actif) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)', v);
    await noter(base, ctx, c, b.id ? 'A modifié une bannière' : 'A ajouté une bannière', b.titre);
    return tout();
  });
  app.delete<{ Params: { id: number } }>('/pro/admin/bannieres/:id', avecId(), async (req) => { const c = await exigerPro(ctx, req, A, 'contenus'), [b] = await base.q('DELETE FROM bannieres WHERE id=$1 RETURNING titre', [req.params.id]); if (b) await noter(base, ctx, c, 'A supprimé une bannière', b.titre); return tout(); });
  app.post<{ Body: { genre: string; nom: string } }>('/pro/admin/categories', corps({ genre: { enum: ['restaurant', 'plat'] }, nom: texte(2, 40) }), async (req) => {
    const c = await exigerPro(ctx, req, A, 'contenus'), { genre, nom } = req.body;
    if (nom.includes('·')) refuser('Le nom ne peut pas contenir « · ».', 'saisie');
    await base.q('INSERT INTO categories (genre,nom,ordre) VALUES ($1,$2,(SELECT coalesce(max(ordre),0)+1 FROM categories WHERE genre=$1)) ON CONFLICT DO NOTHING', [genre, nom.trim()]);
    await noter(base, ctx, c, 'A ajouté une catégorie', nom);
    return tout();
  });
  app.post<{ Body: { genre: string; nom: string } }>('/pro/admin/categories/supprimer', corps({ genre: { enum: ['restaurant', 'plat'] }, nom: texte(2, 40) }), async (req) => {
    const c = await exigerPro(ctx, req, A, 'contenus'), { genre, nom } = req.body;
    if ((await base.q(genre === 'plat' ? 'SELECT 1 FROM plats WHERE categorie=$1 AND NOT supprime LIMIT 1' : `SELECT 1 FROM restaurants WHERE ${A_LA_CUISINE('$1')} LIMIT 1`, [nom])).length) refuser('Cette catégorie est encore utilisée.', 'utilisee', 409);
    await base.q('DELETE FROM categories WHERE genre=$1 AND nom=$2', [genre, nom]); await noter(base, ctx, c, 'A supprimé une catégorie', nom);
    return tout();
  });
  app.post<{ Body: { id?: number; question: string; reponse: string } }>('/pro/admin/questions', corps({ id: { type: 'integer' }, question: texte(5, 200), reponse: texte(5, 1500) }, ['question', 'reponse']), async (req) => {
    const c = await exigerPro(ctx, req, A, 'contenus'), { id, question, reponse } = req.body;
    if (id) await base.q('UPDATE questions SET question=$2, reponse=$3 WHERE id=$1', [id, question.trim(), reponse.trim()]); else await base.q('INSERT INTO questions (question,reponse) VALUES ($1,$2)', [question.trim(), reponse.trim()]);
    await noter(base, ctx, c, 'A modifié les questions fréquentes', question.slice(0, 60));
    return tout();
  });
  app.delete<{ Params: { id: number } }>('/pro/admin/questions/:id', avecId(), async (req) => { const c = await exigerPro(ctx, req, A, 'contenus'); await base.q('DELETE FROM questions WHERE id=$1', [req.params.id]); await noter(base, ctx, c, 'A supprimé une question fréquente', String(req.params.id)); return tout(); });
  app.put<{ Body: { cle: string; contenu: string } }>('/pro/admin/textes', corps({ cle: { enum: ['conditions', 'confidentialite'] }, contenu: texte(5, 60_000) }), async (req) => {
    const c = await exigerPro(ctx, req, A, 'contenus');
    await base.q('INSERT INTO textes VALUES ($1,$2) ON CONFLICT (cle) DO UPDATE SET contenu=$2', [req.body.cle, req.body.contenu.trim()]);
    await noter(base, ctx, c, 'A modifié un texte légal', req.body.cle === 'conditions' ? 'Conditions générales' : 'Confidentialité');
    return tout();
  });
}
