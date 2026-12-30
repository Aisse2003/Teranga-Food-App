import type { FastifyInstance } from 'fastify';
import { avecId, corps, exigerPro, noter, texte } from './pro.ts';
import { refuser, type Contexte } from './outils.ts';

/** Abonnements des restaurants, versement des gains aux livreurs et rapport comptable. */
export function routesFacturation(app: FastifyInstance, ctx: Contexte) {
  const { base } = ctx, A = 'admin' as const, mois = () => ctx.maintenant().toISOString().slice(0, 7);
  const tout = async () => ({
    mois: mois(), forfaits: await base.q('SELECT f.id, f.nom, f.prix, f.description, (SELECT count(*) FROM restaurants WHERE forfait_id=f.id)::int AS nombre FROM forfaits f ORDER BY f.prix NULLS FIRST, f.nom'),
    restaurants: await base.q(`SELECT id, nom, forfait_id AS "forfaitId" FROM restaurants WHERE statut='valide' ORDER BY nom`),
    factures: await base.q('SELECT f.id, r.nom AS restaurant, f.forfait, f.montant, f.mois, f.statut FROM factures f JOIN restaurants r ON r.id=f.restaurant_id ORDER BY f.id DESC LIMIT 50'),
    gains: await base.q(`SELECT p.id, p.nom, l.versement AS moyen, count(*)::int AS nombre, sum(c.gain_livreur)::int AS montant FROM commandes c JOIN comptes_pro p ON p.id=c.livreur_id JOIN livreurs l ON l.compte_id=p.id WHERE c.statut='livree' AND c.versement_livreur_id IS NULL AND c.gain_livreur > 0 GROUP BY p.id, l.versement ORDER BY 5 DESC`),
    versementsLivreurs: await base.q('SELECT v.id, p.nom AS livreur, v.montant, v.nombre, v.statut, v.cree_le AS "creeLe", a.nom AS "preparePar", b.nom AS "confirmePar" FROM versements_livreurs v JOIN comptes_pro p ON p.id=v.livreur_id JOIN comptes_pro a ON a.id=v.prepare_par LEFT JOIN comptes_pro b ON b.id=v.confirme_par ORDER BY v.id DESC LIMIT 30'),
  });
  app.get('/pro/admin/facturation', async (req) => { await exigerPro(ctx, req, A, 'finances'); return tout(); });
  app.post<{ Body: any }>('/pro/admin/forfaits', corps({ id: { type: 'integer' }, nom: texte(2, 40), prix: { type: 'integer', minimum: 0, maximum: 10_000_000 }, description: texte(0, 200) }, ['nom', 'prix', 'description']), async (req) => {
    const c = await exigerPro(ctx, req, A, 'finances'), b = req.body as any;
    if ((await base.q('SELECT 1 FROM forfaits WHERE nom=$1 AND id<>$2', [b.nom.trim(), b.id ?? 0])).length) refuser('Un forfait porte déjà ce nom.', 'existe', 409);
    if (b.id) await base.q('UPDATE forfaits SET nom=$2, prix=$3, description=$4 WHERE id=$1', [b.id, b.nom.trim(), b.prix, b.description.trim()]); else await base.q('INSERT INTO forfaits (nom,prix,description) VALUES ($1,$2,$3)', [b.nom.trim(), b.prix, b.description.trim()]);
    await noter(base, ctx, c, `Forfait à ${b.prix} F par mois`, b.nom);
    return tout();
  });
  app.post<{ Params: { id: number }; Body: { forfaitId: number } }>('/pro/admin/restaurants/:id/forfait', avecId({ forfaitId: { type: 'integer' } }), async (req) => {
    const c = await exigerPro(ctx, req, A, 'finances'), [f] = req.body.forfaitId ? await base.q('SELECT nom FROM forfaits WHERE id=$1', [req.body.forfaitId]) : [{ nom: 'aucun' }];
    if (!f) refuser('Forfait introuvable.', 'introuvable', 404);
    const [r] = await base.q('UPDATE restaurants SET forfait_id=$2 WHERE id=$1 RETURNING nom', [req.params.id, req.body.forfaitId || null]);
    if (!r) refuser('Restaurant introuvable.', 'introuvable', 404);
    await noter(base, ctx, c, `A changé le forfait : ${f.nom}`, r.nom);
    return tout();
  });
  app.post('/pro/admin/factures', async (req) => {
    const c = await exigerPro(ctx, req, A, 'finances');
    const n = await base.q(`INSERT INTO factures (restaurant_id,forfait,montant,mois) SELECT r.id, f.nom, f.prix, $1 FROM restaurants r JOIN forfaits f ON f.id=r.forfait_id WHERE r.statut='valide' AND r.actif AND f.prix > 0 ON CONFLICT (restaurant_id, mois) DO NOTHING RETURNING id`, [mois()]);
    if (!n.length) refuser('Aucune nouvelle facture : donnez un prix aux forfaits et un forfait aux restaurants, ou les factures du mois existent déjà.', 'vide', 409);
    await noter(base, ctx, c, `A créé ${n.length} facture(s) d’abonnement`, mois());
    return tout();
  });
  app.post<{ Params: { id: number } }>('/pro/admin/factures/:id/payee', avecId(), async (req) => {
    const c = await exigerPro(ctx, req, A, 'finances'), [f] = await base.q(`UPDATE factures SET statut='payee' WHERE id=$1 AND statut='due' RETURNING montant, (SELECT nom FROM restaurants WHERE id=restaurant_id) AS nom`, [req.params.id]);
    if (!f) refuser('Cette facture est déjà payée.', 'etape', 409);
    await noter(base, ctx, c, `Abonnement de ${f.montant} F reçu`, f.nom);
    return tout();
  });

  app.post<{ Body: { livreurId: number } }>('/pro/admin/versements-livreurs', corps({ livreurId: { type: 'integer' } }), async (req) => {
    const c = await exigerPro(ctx, req, A, 'finances');
    await base.transaction(async (tx) => {
      const [l] = await tx.q('SELECT l.compte_id AS id, p.nom FROM livreurs l JOIN comptes_pro p ON p.id=l.compte_id WHERE l.compte_id=$1 FOR UPDATE OF l', [req.body.livreurId]);
      const lignes = l ? await tx.q(`SELECT id, gain_livreur FROM commandes WHERE livreur_id=$1 AND statut='livree' AND versement_livreur_id IS NULL AND gain_livreur > 0`, [l.id]) : [];
      if (!lignes.length) refuser('Aucun gain à verser à ce livreur.', 'montant', 409);
      const montant = lignes.reduce((n, x) => n + x.gain_livreur, 0), [v] = await tx.q('INSERT INTO versements_livreurs (livreur_id,montant,nombre,prepare_par,cree_le) VALUES ($1,$2,$3,$4,$5) RETURNING id', [l.id, montant, lignes.length, c.id, ctx.maintenant()]);
      await tx.q('UPDATE commandes SET versement_livreur_id=$2 WHERE id = ANY($1)', [lignes.map((x) => x.id), v.id]);
      await noter(tx, ctx, c, `A préparé un versement de ${montant} F`, l.nom);
    });
    return tout();
  });
  app.post<{ Params: { id: number } }>('/pro/admin/versements-livreurs/:id/confirmer', avecId(), async (req) => {
    const c = await exigerPro(ctx, req, A, 'finances'), [v] = await base.q('SELECT * FROM versements_livreurs WHERE id=$1', [req.params.id]);
    if (v?.prepare_par === c.id) refuser('Une autre personne doit confirmer ce versement.', 'double_controle', 403);
    const [ok] = await base.q(`UPDATE versements_livreurs SET statut='verse', confirme_par=$2 WHERE id=$1 AND statut='a_confirmer' RETURNING montant, (SELECT nom FROM comptes_pro WHERE id=livreur_id) AS nom`, [req.params.id, c.id]);
    if (!ok) refuser('Ce versement est déjà confirmé.', 'etape', 409);
    await noter(base, ctx, c, `A confirmé le versement de ${ok.montant} F`, ok.nom);
    return tout();
  });

  const jour = { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' };
  app.get<{ Querystring: { du: string; au: string } }>('/pro/admin/rapport', { schema: { querystring: { type: 'object', required: ['du', 'au'], properties: { du: jour, au: jour } } } }, async (req) => {
    await exigerPro(ctx, req, A, 'finances');
    return base.q(`SELECT * FROM (SELECT c.numero, c.cree_le AS "creeLe", r.nom AS restaurant, c.mode, c.commune, c.statut, c.moyen_paiement AS "moyenPaiement", c.statut_paiement AS "statutPaiement", c.sous_total AS articles, c.reduction, c.frais_livraison AS frais, c.total, c.commission, c.gain_livreur AS "gainLivreur", c.rembourse_partiel AS "remboursePartiel", c.livreur
      FROM commandes c JOIN restaurants r ON r.id=c.restaurant_id WHERE to_char(c.cree_le AT TIME ZONE 'UTC','YYYY-MM-DD') BETWEEN $1 AND $2
      UNION ALL SELECT v.numero, v.cree_le, r.nom, 'reservation', NULL, v.statut, v.moyen_paiement, v.statut_paiement, 0, 0, 0, v.avance, 0, 0, 0, NULL
      FROM reservations v JOIN restaurants r ON r.id=v.restaurant_id WHERE v.avance > 0 AND to_char(v.cree_le AT TIME ZONE 'UTC','YYYY-MM-DD') BETWEEN $1 AND $2) x ORDER BY "creeLe" LIMIT 20000`, [req.query.du, req.query.au]);
  });
}
