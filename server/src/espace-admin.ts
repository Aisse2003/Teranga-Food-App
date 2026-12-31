import type { FastifyInstance } from 'fastify';
import { FINIS, interrompre } from './commandes.ts';
import { avanceDue, DU } from './espace-restaurant.ts';
import { RESTE_DU } from './paiements.ts';
import { attribuer, MISSIONS_MAX, solde } from './espace-livreur.ts';
import { avecId, corps, creerComptePro, DROITS, exigerPro, lireImage, noter, texte, type ComptePro } from './pro.ts';
import { debutJour, refuser, type Contexte } from './outils.ts';

const A = 'admin' as const, EN_ROUTE = `('en_preparation','prete','recuperee','en_livraison')`;
const SANS_LIVREUR = `c.mode='livraison' AND c.livreur IS NULL AND c.statut IN ('en_preparation','prete')`;
const CLIENT = `split_part(u.nom,' ',1) || ' ' || left(split_part(u.nom,' ',2),1) || '.'`;

export function routesEspaceAdmin(app: FastifyInstance, ctx: Contexte) {
  const { base } = ctx;
  app.get('/pro/admin/moi', async (req) => { const c = await exigerPro(ctx, req, A); return { compte: { nom: c.nom, fonction: c.fonction, droits: DROITS.admin[c.fonction] ?? [], double: (await base.q('SELECT double_actif FROM comptes_pro WHERE id=$1', [c.id]))[0].double_actif } }; });

  app.get('/pro/admin/vue', async (req) => {
    await exigerPro(ctx, req, A);
    const t = debutJour(ctx.maintenant()), demain = new Date(t.getTime() + 86_400_000);
    const un = async (sql: string, p: unknown[] = []) => (await base.q(sql, p))[0];
    return {
      ...(await un(`SELECT count(*) FILTER (WHERE cree_le >= $1)::int AS commandes, count(*) FILTER (WHERE statut <> ALL($2))::int AS "enCours", coalesce(sum(sous_total) FILTER (WHERE cree_le >= $1 AND statut IN ('livree','remise')),0)::int AS ventes,
        coalesce(sum(commission) FILTER (WHERE cree_le >= $1),0)::int AS commissions, count(*) FILTER (WHERE cree_le >= $1 AND statut IN ('refusee','annulee','echec'))::int AS annulations, count(*) FILTER (WHERE ${SANS_LIVREUR})::int AS "sansLivreur" FROM commandes c`, [t, FINIS])),
      ...(await un('SELECT count(*)::int AS reservations FROM reservations WHERE prevue_le >= $1 AND prevue_le < $2', [t, demain])),
      ...(await un('SELECT count(*)::int AS litiges FROM reclamations WHERE clos_le IS NULL')),
      ...(await un(`SELECT (SELECT count(*) FROM livreurs l JOIN comptes_pro p ON p.id=l.compte_id WHERE l.statut='en_attente' AND p.verifie)::int AS "dossiersLivreurs", (SELECT count(*) FROM restaurants r WHERE statut='en_attente' AND (EXISTS (SELECT 1 FROM comptes_pro WHERE restaurant_id=r.id AND verifie) OR EXISTS (SELECT 1 FROM acces_restaurants WHERE restaurant_id=r.id)))::int AS "dossiersRestaurants", (SELECT count(*) FROM utilisateurs WHERE verifie AND NOT suspendu)::int AS clients,
        (SELECT count(*) FROM restaurants WHERE actif)::int AS restaurants, (SELECT count(*) FROM livreurs WHERE statut='valide')::int AS livreurs, (SELECT count(*) FROM livreurs WHERE disponible)::int AS disponibles`)),
      zones: await base.q(`SELECT commune, count(*)::int AS n FROM commandes WHERE commune IS NOT NULL AND cree_le >= $1 GROUP BY 1 ORDER BY 2 DESC LIMIT 6`, [new Date(t.getTime() - 6 * 86_400_000)]),
      actifs: await base.q(`SELECT r.nom, count(*)::int AS commandes, coalesce(sum(c.sous_total),0)::int AS ventes, r.note_somme, r.note_nombre FROM commandes c JOIN restaurants r ON r.id=c.restaurant_id WHERE c.cree_le >= $1 AND c.statut IN ('livree','remise') GROUP BY r.id ORDER BY 3 DESC LIMIT 5`, [new Date(t.getTime() - 6 * 86_400_000)]),
    };
  });

  const commandes = () => base.q(`SELECT c.id, c.numero, c.statut, c.mode, c.commune, c.total, c.moyen_paiement AS "moyenPaiement", c.cree_le AS "creeLe", c.livreur, r.nom AS restaurant, r.commune AS "communeRestaurant", ${CLIENT} AS client, (${SANS_LIVREUR}) AS "sansLivreur",
    (SELECT max(survenu_le) FROM evenements_commande WHERE commande_id=c.id) AS "depuis" FROM commandes c JOIN restaurants r ON r.id=c.restaurant_id JOIN utilisateurs u ON u.id=c.utilisateur_id WHERE c.statut <> ALL($1) OR c.cree_le >= $2 ORDER BY (c.statut <> ALL($1)) DESC, c.id DESC LIMIT 100`, [FINIS, debutJour(ctx.maintenant())]);
  app.get('/pro/admin/commandes', async (req) => { await exigerPro(ctx, req, A, 'supervision'); return commandes(); });
  /** Carte de supervision : commandes à livrer et livreurs vus il y a moins de 30 minutes. */
  app.get('/pro/admin/carte', async (req) => {
    await exigerPro(ctx, req, A, 'supervision');
    return {
      restaurants: await base.q(`SELECT r.id, r.nom, r.latitude, r.longitude FROM restaurants r WHERE EXISTS (SELECT 1 FROM commandes c WHERE c.restaurant_id=r.id AND c.statut <> ALL($1))`, [FINIS]),
      clients: await base.q(`SELECT c.id, c.numero, c.latitude, c.longitude, (${SANS_LIVREUR}) AS "sansLivreur" FROM commandes c WHERE c.mode='livraison' AND c.latitude IS NOT NULL AND c.statut <> ALL($1)`, [FINIS]),
      livreurs: await base.q(`SELECT p.id, p.nom, l.latitude, l.longitude FROM livreurs l JOIN comptes_pro p ON p.id=l.compte_id WHERE l.latitude IS NOT NULL AND l.position_le > $1`, [new Date(ctx.maintenant().getTime() - 30 * 60_000)]),
    };
  });
  app.get<{ Params: { id: number } }>('/pro/admin/commandes/:id/livreurs', avecId(), async (req) => {
    await exigerPro(ctx, req, A, 'supervision');
    return base.q(`SELECT l.compte_id AS id, p.nom, l.moyen, EXISTS (SELECT 1 FROM livreur_zones z JOIN commandes c ON c.commune=z.commune WHERE z.livreur_id=l.compte_id AND c.id=$1) AS zone, (SELECT count(*) FROM commandes c WHERE c.livreur_id=l.compte_id AND c.statut IN ${EN_ROUTE})::int AS missions
      FROM livreurs l JOIN comptes_pro p ON p.id=l.compte_id WHERE l.statut='valide' AND l.disponible AND p.actif ORDER BY 4 DESC, 5, 2`, [req.params.id]);
  });
  app.post<{ Params: { id: number }; Body: { livreurId: number } }>('/pro/admin/commandes/:id/attribuer', avecId({ livreurId: { type: 'integer' } }), async (req) => {
    const compte = await exigerPro(ctx, req, A, 'supervision');
    await base.transaction(async (tx) => {
      const [c] = await tx.q('SELECT * FROM commandes WHERE id=$1 FOR UPDATE', [req.params.id]);
      if (!c || c.mode !== 'livraison' || !['en_preparation', 'prete'].includes(c.statut)) refuser('Cette commande ne peut plus être attribuée.', 'etape', 409);
      const [l] = await tx.q<{ id: number; nom: string }>(`SELECT p.id, p.nom FROM livreurs l JOIN comptes_pro p ON p.id=l.compte_id WHERE l.compte_id=$1 AND l.statut='valide' AND l.disponible AND p.actif`, [req.body.livreurId]);
      if (!l) refuser('Ce livreur n’est plus disponible.', 'livreur', 409);
      if (c.livreur_id === l.id) refuser('Ce livreur a déjà cette mission.', 'livreur', 409);
      await attribuer(tx, c, l); await noter(tx, ctx, compte, `A attribué la commande à ${l.nom}`, c.numero);
    });
    return commandes();
  });
  app.post<{ Params: { id: number }; Body: { motif: string } }>('/pro/admin/commandes/:id/annuler', avecId({ motif: texte(3, 200) }), async (req) => {
    const compte = await exigerPro(ctx, req, A, 'supervision');
    await base.transaction(async (tx) => {
      const [c] = await tx.q('SELECT * FROM commandes WHERE id=$1 FOR UPDATE', [req.params.id]);
      if (!c || FINIS.includes(c.statut)) refuser('Cette commande est déjà terminée.', 'etape', 409);
      await interrompre(tx, c.id, 'annulee', req.body.motif.trim(), compte.nom, ctx.maintenant()); await noter(tx, ctx, compte, 'A annulé la commande', c.numero);
    });
    return commandes();
  });

  const couverture = () => base.q(`SELECT z.commune, coalesce(s.prime,0)::int AS prime, coalesce(s.suspendue,false) AS suspendue, coalesce(s.renfort_jusqua > $1,false) AS renfort,
      (SELECT count(*) FROM livreur_zones lz JOIN livreurs l ON l.compte_id=lz.livreur_id WHERE lz.commune=z.commune AND l.disponible AND l.statut='valide' AND (SELECT count(*) FROM commandes c WHERE c.livreur_id=l.compte_id AND c.statut IN ${EN_ROUTE}) < ${MISSIONS_MAX})::int AS disponibles,
      (SELECT count(*) FROM commandes c WHERE c.commune=z.commune AND c.livreur IS NOT NULL AND c.statut IN ${EN_ROUTE})::int AS missions, (SELECT count(*) FROM commandes c WHERE c.commune=z.commune AND ${SANS_LIVREUR})::int AS attente
    FROM (SELECT commune FROM zones_livraison UNION SELECT commune FROM livreur_zones) z LEFT JOIN zones_service s ON s.commune=z.commune ORDER BY 7 DESC, 5, 1`, [ctx.maintenant()]);
  app.get('/pro/admin/couverture', async (req) => { await exigerPro(ctx, req, A, 'couverture'); return couverture(); });
  app.post<{ Body: { commune: string; prime: number; suspendue: boolean; renfort: boolean } }>('/pro/admin/couverture', corps({ commune: texte(2, 60), prime: { type: 'integer', minimum: 0, maximum: 10_000 }, suspendue: { type: 'boolean' }, renfort: { type: 'boolean' } }), async (req) => {
    const compte = await exigerPro(ctx, req, A, 'couverture'), b = req.body as any, [avant] = await base.q('SELECT * FROM zones_service WHERE commune=$1', [b.commune]);
    const jusqua = b.renfort ? (avant?.renfort_jusqua && new Date(avant.renfort_jusqua) > ctx.maintenant() ? avant.renfort_jusqua : new Date(ctx.maintenant().getTime() + 3_600_000)) : null;
    await base.q('INSERT INTO zones_service VALUES ($1,$2,$3,$4) ON CONFLICT (commune) DO UPDATE SET prime=$2, suspendue=$3, renfort_jusqua=$4', [b.commune, b.prime, b.suspendue, jusqua]);
    await noter(base, ctx, compte, `Prime ${b.prime} F, livraison ${b.suspendue ? 'suspendue' : 'ouverte'}, renfort ${b.renfort ? 'demandé' : 'arrêté'}`, b.commune);
    return couverture();
  });

  const dossiers = async () => ({
    livreurs: await base.q(`SELECT p.id, p.nom, p.telephone, p.cree_le AS "creeLe", l.moyen, l.urgence, l.statut, l.message, (SELECT json_agg(commune ORDER BY principale DESC) FROM livreur_zones WHERE livreur_id=p.id) AS zones, (SELECT json_agg(nature) FROM documents WHERE compte_id=p.id) AS documents
      FROM livreurs l JOIN comptes_pro p ON p.id=l.compte_id WHERE l.statut IN ('en_attente','complement') AND p.verifie ORDER BY p.id`),
    restaurants: await base.q(`SELECT r.id, r.nom, r.cuisine, r.logo, r.commune, r.adresse, r.telephone, r.statut, r.message, (SELECT nom FROM comptes_pro WHERE restaurant_id=r.id OR id IN (SELECT compte_id FROM acces_restaurants WHERE restaurant_id=r.id) ORDER BY id LIMIT 1) AS responsable, (SELECT json_agg(nature) FROM documents_restaurant WHERE restaurant_id=r.id) AS documents, (SELECT count(*) FROM plats WHERE restaurant_id=r.id AND NOT supprime)::int AS plats FROM restaurants r WHERE r.statut IN ('en_attente','complement') AND (EXISTS (SELECT 1 FROM comptes_pro WHERE restaurant_id=r.id AND verifie) OR EXISTS (SELECT 1 FROM acces_restaurants WHERE restaurant_id=r.id)) ORDER BY r.id`),
  });
  app.get('/pro/admin/dossiers', async (req) => { await exigerPro(ctx, req, A, 'validations'); return dossiers(); });
  app.post<{ Params: { id: number; type: string }; Body: { statut: string; message?: string } }>('/pro/admin/dossiers/:type/:id', { schema: { params: { type: 'object', properties: { id: { type: 'integer' }, type: { enum: ['livreurs', 'restaurants'] } } }, body: { type: 'object', additionalProperties: false, required: ['statut'], properties: { statut: { enum: ['valide', 'complement', 'refuse'] }, message: texte(0, 500) } } } }, async (req) => {
    const compte = await exigerPro(ctx, req, A, 'validations'), { statut, message = '' } = req.body, { id, type } = req.params;
    if (statut !== 'valide' && message.trim().length < 5) refuser('Expliquez votre décision dans le message.', 'saisie');
    const [d] = type === 'livreurs' ? await base.q(`UPDATE livreurs SET statut=$2, message=$3 WHERE compte_id=$1 AND statut IN ('en_attente','complement') RETURNING (SELECT nom FROM comptes_pro WHERE id=$1) AS nom`, [id, statut, message.trim()])
      : await base.q(`UPDATE restaurants SET statut=$2, message=$3, actif=($2='valide') WHERE id=$1 AND statut IN ('en_attente','complement') RETURNING nom`, [id, statut, message.trim()]);
    if (!d) refuser('Ce dossier a déjà été traité.', 'etape', 409);
    await noter(base, ctx, compte, { valide: 'A validé le dossier', complement: 'A demandé un complément', refuse: 'A refusé le dossier' }[statut]!, d.nom);
    return dossiers();
  });
  app.get<{ Params: { id: number; nature: string } }>('/pro/admin/documents/:id/:nature', async (req, rep) => {
    const compte = await exigerPro(ctx, req, A, 'validations'), [i] = await base.q('SELECT i.type, i.contenu, p.nom FROM documents d JOIN images i ON i.id=d.image_id JOIN comptes_pro p ON p.id=d.compte_id WHERE d.compte_id=$1 AND d.nature=$2', [Number(req.params.id) || 0, req.params.nature]);
    if (!i) return refuser('Document introuvable.', 'introuvable', 404);
    await noter(base, ctx, compte, `A consulté le document « ${req.params.nature} »`, i.nom);
    return rep.header('Cache-Control', 'no-store').send({ image: `data:${i.type};base64,${Buffer.from(i.contenu).toString('base64')}` });
  });

  app.get<{ Params: { id: number; nature: string } }>('/pro/admin/documents-restaurant/:id/:nature', async (req, rep) => {
    const compte = await exigerPro(ctx, req, A, 'validations'), [d] = await base.q('SELECT d.image_id, r.nom FROM documents_restaurant d JOIN restaurants r ON r.id=d.restaurant_id WHERE d.restaurant_id=$1 AND d.nature=$2', [Number(req.params.id) || 0, req.params.nature]);
    const image = await lireImage(base, d?.image_id);
    await noter(base, ctx, compte, `A consulté le document « ${req.params.nature} »`, d.nom);
    return rep.header('Cache-Control', 'no-store').send(image);
  });

  const comptes = (q: string) => base.q(`SELECT * FROM (
      SELECT 'client' AS type, id, nom, telephone, (SELECT commune FROM adresses WHERE utilisateur_id=u.id AND principale LIMIT 1) AS commune, (SELECT count(*) FROM commandes WHERE utilisateur_id=u.id)::int AS activite, NOT suspendu AS actif FROM utilisateurs u WHERE verifie AND NOT supprime
      UNION ALL SELECT 'restaurant', id, nom, telephone, commune, (SELECT count(*) FROM commandes WHERE restaurant_id=r.id)::int, actif FROM restaurants r WHERE statut='valide'
      UNION ALL SELECT 'livreur', p.id, p.nom, p.telephone, (SELECT commune FROM livreur_zones WHERE livreur_id=p.id AND principale LIMIT 1), (SELECT count(*) FROM commandes WHERE livreur_id=p.id AND statut='livree')::int, p.actif FROM comptes_pro p JOIN livreurs l ON l.compte_id=p.id WHERE l.statut='valide') x
    WHERE $1='' OR nom ILIKE '%'||$1||'%' OR telephone ILIKE '%'||$1||'%' OR commune ILIKE '%'||$1||'%' ORDER BY type DESC, activite DESC, nom LIMIT 200`, [q]);
  app.get<{ Querystring: { q?: string } }>('/pro/admin/comptes', { schema: { querystring: { type: 'object', properties: { q: { type: 'string', maxLength: 60 } } } } }, async (req) => { await exigerPro(ctx, req, A, 'comptes'); return comptes((req.query.q ?? '').trim().replace(/[%_\\]/g, '')); });
  app.post<{ Params: { id: number; type: string }; Body: { actif: boolean } }>('/pro/admin/comptes/:type/:id', { schema: { params: { type: 'object', properties: { id: { type: 'integer' }, type: { enum: ['client', 'restaurant', 'livreur'] } } }, body: { type: 'object', additionalProperties: false, required: ['actif'], properties: { actif: { type: 'boolean' } } } } }, async (req) => {
    const compte = await exigerPro(ctx, req, A, 'comptes'), { id, type } = req.params, { actif } = req.body;
    const [x] = type === 'client' ? await base.q('UPDATE utilisateurs SET suspendu=NOT $2::boolean WHERE id=$1 AND verifie AND NOT supprime RETURNING nom', [id, actif]) : type === 'restaurant' ? await base.q(`UPDATE restaurants SET actif=$2 WHERE id=$1 AND statut='valide' RETURNING nom`, [id, actif])
      : await base.q(`UPDATE comptes_pro SET actif=$2 WHERE id=$1 AND role='livreur' RETURNING nom`, [id, actif]);
    if (!x) refuser('Compte introuvable.', 'introuvable', 404);
    if (!actif && type === 'client') await base.q('DELETE FROM sessions WHERE utilisateur_id=$1', [id]);
    if (!actif && type === 'livreur') { await base.q('DELETE FROM sessions_pro WHERE compte_id=$1', [id]); await base.q('UPDATE livreurs SET disponible=false WHERE compte_id=$1', [id]); }
    await noter(base, ctx, compte, actif ? 'A réactivé le compte' : 'A suspendu le compte', x.nom);
    return { ok: true };
  });

  const litiges = () => base.q(`SELECT l.id, l.motif, l.message, l.auteur, l.statut, l.decision, l.montant, l.a_charge AS "aCharge", l.cree_le AS "creeLe", l.clos_le AS "closLe", c.numero, c.total, c.statut AS "statutCommande", c.statut_paiement AS "statutPaiement", c.livreur, r.nom AS restaurant, ${CLIENT} AS client, p.nom AS responsable, c.preuve, l.image_id IS NOT NULL AS "photoClient", c.preuve_image IS NOT NULL AS "photoPreuve", c.lieu_image IS NOT NULL AS "photoLieu",
      (SELECT json_agg(json_build_object('nom',x.nom,'quantite',x.quantite,'prix',x.prix_unitaire) ORDER BY x.id) FROM lignes_commande x WHERE x.commande_id=c.id) AS lignes, (SELECT json_agg(json_build_object('statut',e.statut,'auteur',e.auteur,'survenuLe',e.survenu_le) ORDER BY e.id) FROM evenements_commande e WHERE e.commande_id=c.id) AS evenements
    FROM reclamations l JOIN utilisateurs u ON u.id=l.utilisateur_id LEFT JOIN commandes c ON c.id=l.commande_id LEFT JOIN restaurants r ON r.id=c.restaurant_id LEFT JOIN comptes_pro p ON p.id=l.responsable ORDER BY l.clos_le IS NOT NULL, l.id DESC LIMIT 100`);
  app.get('/pro/admin/litiges', async (req) => { await exigerPro(ctx, req, A, 'litiges'); return litiges(); });
  app.get<{ Params: { id: number; nature: string } }>('/pro/admin/litiges/:id/photo/:nature', async (req, rep) => {
    await exigerPro(ctx, req, A, 'litiges');
    const [l] = await base.q('SELECT l.image_id AS client, c.preuve_image AS preuve, c.lieu_image AS lieu FROM reclamations l LEFT JOIN commandes c ON c.id=l.commande_id WHERE l.id=$1', [Number(req.params.id) || 0]);
    return rep.header('Cache-Control', 'no-store').send(await lireImage(base, ['client', 'preuve', 'lieu'].includes(req.params.nature) ? l?.[req.params.nature] : null));
  });
  app.post<{ Body: { numero: string; motif: string; message: string } }>('/pro/admin/litiges', corps({ numero: texte(3, 20), motif: texte(3, 80), message: texte(5, 1000) }), async (req) => {
    const compte = await exigerPro(ctx, req, A, 'litiges'), { numero, motif, message } = req.body, [c] = await base.q('SELECT id, utilisateur_id FROM commandes WHERE numero=$1', [numero.trim().toUpperCase()]);
    if (!c) refuser('Aucune commande ne porte ce numéro.', 'introuvable', 404);
    const [l] = await base.q(`INSERT INTO reclamations (utilisateur_id,commande_id,motif,message,auteur,responsable,statut,cree_le) VALUES ($1,$2,$3,$4,'admin',$5,'En examen',$6) RETURNING id`, [c.utilisateur_id, c.id, motif.trim(), message.trim(), compte.id, ctx.maintenant()]);
    await noter(base, ctx, compte, 'A ouvert un dossier', `L-${l.id}`);
    return litiges();
  });
  app.post<{ Params: { id: number } }>('/pro/admin/litiges/:id/prendre', avecId(), async (req) => {
    const compte = await exigerPro(ctx, req, A, 'litiges');
    await base.q(`UPDATE reclamations SET responsable=$2, statut='En examen' WHERE id=$1 AND clos_le IS NULL`, [req.params.id, compte.id]);
    await noter(base, ctx, compte, 'A pris en charge le litige', `L-${req.params.id}`);
    return litiges();
  });
  app.post<{ Params: { id: number }; Body: { montant: number; aCharge?: string; decision: string } }>('/pro/admin/litiges/:id/clore', avecId({ montant: { type: 'integer', minimum: 0 }, aCharge: { enum: ['Restaurant', 'Livreur', 'Teranga Food'] }, decision: texte(5, 500) }, ['montant', 'decision']), async (req) => {
    const compte = await exigerPro(ctx, req, A, 'litiges'), { montant, aCharge, decision } = req.body;
    await base.transaction(async (tx) => {
      const [l] = await tx.q('SELECT * FROM reclamations WHERE id=$1 FOR UPDATE', [req.params.id]);
      if (!l || l.clos_le) refuser('Ce litige est déjà clos.', 'etape', 409);
      if (montant) {
        const [c] = await tx.q('SELECT * FROM commandes WHERE id=$1 FOR UPDATE', [l.commande_id]);
        if (!c || c.statut_paiement !== 'paye') refuser('Aucun paiement à rembourser pour ce dossier.', 'montant');
        const [d] = await tx.q('SELECT coalesce(sum(montant),0)::int AS n FROM reclamations WHERE commande_id=$1 AND clos_le IS NOT NULL', [c.id]);
        if (d.n + montant > c.total) refuser(`Le remboursement ne peut pas dépasser ${c.total - d.n} F.`, 'montant');
        if (!aCharge) refuser('Indiquez qui prend en charge le remboursement.', 'saisie');
        if (d.n + montant === c.total) await tx.q(`UPDATE commandes SET statut_paiement='rembourse' WHERE id=$1`, [c.id]);
      }
      await tx.q(`UPDATE reclamations SET statut=$2, decision=$3, montant=$4, a_charge=$5, responsable=coalesce(responsable,$6), clos_le=$7 WHERE id=$1`, [l.id, montant ? 'Remboursement accordé' : 'Clos', decision.trim(), montant, montant ? aCharge : null, compte.id, ctx.maintenant()]);
      await noter(tx, ctx, compte, montant ? `A accordé ${montant} F, à la charge de : ${aCharge}` : 'A clos le litige sans remboursement', `L-${l.id}`);
    });
    return litiges();
  });

  const NET = `SELECT r.id, r.nom, count(c.id)::int AS nombre, coalesce(sum(c.commission),0)::int AS commission, coalesce(sum(${DU}),0)::int AS du,
      (SELECT coalesce(sum(l.montant),0) FROM reclamations l JOIN commandes k ON k.id=l.commande_id WHERE k.restaurant_id=r.id AND l.a_charge='Restaurant' AND l.versement_id IS NULL)::int AS retenues,
      (SELECT coalesce(sum(v.avance),0) FROM reservations v WHERE v.restaurant_id=r.id AND v.versement_id IS NULL AND ${avanceDue('$1')})::int AS avances
    FROM restaurants r LEFT JOIN commandes c ON c.restaurant_id=r.id AND c.statut IN ('livree','remise') AND c.versement_id IS NULL`;
  const finances = async () => {
    const semaine = new Date(debutJour(ctx.maintenant()).getTime() - 6 * 86_400_000);
    const livreurs = await base.q('SELECT p.id, p.nom FROM livreurs l JOIN comptes_pro p ON p.id=l.compte_id ORDER BY p.nom');
    return {
      ...(await base.q(`SELECT coalesce(sum(sous_total),0)::int AS ventes, coalesce(sum(commission),0)::int AS commissions, coalesce(sum(reduction),0)::int AS promos, coalesce(sum(frais_livraison),0)::int AS livraisons, coalesce(sum(gain_livreur),0)::int AS gains FROM commandes WHERE cree_le >= $1 AND statut IN ('livree','remise')`, [semaine]))[0],
      aVerser: (await base.q(`${NET} GROUP BY r.id`, [debutJour(ctx.maintenant())])).filter((x) => x.nombre || x.avances).map((x) => ({ ...x, net: x.du + x.avances - x.retenues })).sort((a, b) => b.net - a.net),
      // Avances encaissées, ni versées ni remboursées : la plateforme les doit au restaurant ou au client.
      ...(await base.q(`SELECT coalesce(sum(avance),0)::int AS "avancesDetenues" FROM reservations WHERE statut_paiement IN ('paye','avance_perdue') AND versement_id IS NULL`))[0],
      versements: await base.q(`SELECT v.id, r.nom AS restaurant, v.montant, v.nombre, v.avances, v.statut, v.cree_le AS "creeLe", v.prepare_par AS "prepareParId", p.nom AS "preparePar", q.nom AS "confirmePar" FROM versements v JOIN restaurants r ON r.id=v.restaurant_id JOIN comptes_pro p ON p.id=v.prepare_par LEFT JOIN comptes_pro q ON q.id=v.confirme_par ORDER BY v.id DESC LIMIT 30`),
      especes: (await Promise.all(livreurs.map(async (l) => ({ ...l, ...(await solde(base, l.id)) })))).filter((l) => l.especes || l.declare),
      reversements: await base.q(`SELECT v.id, p.nom AS livreur, v.montant, v.moyen, v.cree_le AS "creeLe" FROM reversements v JOIN comptes_pro p ON p.id=v.livreur_id WHERE v.statut='declare' ORDER BY v.id`),
      // Argent réel à rendre : DEXPAY n'a pas d'appel de remboursement documenté, l'équipe le fait puis le note ici.
      aRembourser: await base.q(`SELECT * FROM (SELECT p.reference, coalesce(c.numero, v.numero) AS numero, u.nom AS client, u.telephone, p.moyen, coalesce(p.motif, c.motif, CASE WHEN v.id IS NOT NULL THEN 'Avance de réservation' ELSE 'Remboursement accordé' END) AS motif, p.paye_le, ${RESTE_DU} AS montant FROM paiements p JOIN utilisateurs u ON u.id=p.utilisateur_id LEFT JOIN commandes c ON c.id=p.commande_id LEFT JOIN reservations v ON v.id=p.reservation_id WHERE p.statut='paye') x WHERE montant > 0 ORDER BY paye_le`),
      remboursements: await base.q(`SELECT numero, motif, montant, moyen, auteur FROM (SELECT c.cree_le, c.numero, coalesce(l.decision, c.motif, CASE WHEN c.rembourse_partiel > 0 THEN 'Plat remplacé ou retiré' ELSE 'Remboursement' END) AS motif, coalesce(nullif(l.montant,0), CASE WHEN c.statut_paiement='rembourse' THEN c.total+c.rembourse_partiel ELSE c.rembourse_partiel END) AS montant, c.moyen_paiement AS moyen, coalesce(p.nom,'Automatique') AS auteur FROM commandes c LEFT JOIN reclamations l ON l.commande_id=c.id AND l.montant > 0 LEFT JOIN comptes_pro p ON p.id=l.responsable WHERE c.statut_paiement='rembourse' OR l.montant > 0 OR c.rembourse_partiel > 0
        UNION ALL SELECT v.cree_le, v.numero, 'Avance de réservation', v.avance, v.moyen_paiement, 'Automatique' FROM reservations v WHERE v.avance > 0 AND v.statut_paiement='rembourse') x ORDER BY cree_le DESC LIMIT 20`),
    };
  };
  app.get('/pro/admin/finances', async (req) => { await exigerPro(ctx, req, A, 'finances'); return finances(); });
  app.post<{ Params: { reference: string }; Body: { montant: number; note: string } }>('/pro/admin/remboursements/:reference', corps({ montant: { type: 'integer', minimum: 1 }, note: texte(3, 200) }), async (req) => {
    const compte = await exigerPro(ctx, req, A, 'finances'), { montant, note } = req.body;
    await base.transaction(async (tx) => {
      const [p] = await tx.q(`SELECT reference FROM paiements WHERE reference=$1 AND statut='paye' FOR UPDATE`, [req.params.reference]);
      if (!p) refuser('Paiement introuvable.', 'introuvable', 404);
      const [{ n }] = await tx.q<{ n: number }>(`SELECT ${RESTE_DU} AS n FROM paiements p WHERE p.reference=$1`, [p.reference]);
      if (n !== montant) refuser(n > 0 ? `Le montant à rembourser a changé : ${n.toLocaleString('fr-FR')} F.` : 'Ce remboursement est déjà noté.', 'montant', 409);
      await tx.q('INSERT INTO remboursements_faits (reference,montant,note,fait_par,fait_le) VALUES ($1,$2,$3,$4,$5)', [p.reference, montant, note.trim(), compte.id, ctx.maintenant()]);
      await noter(tx, ctx, compte, `A remboursé ${montant} F : ${note.trim()}`, p.reference);
    });
    return finances();
  });
  app.post<{ Body: { restaurantId: number } }>('/pro/admin/versements', corps({ restaurantId: { type: 'integer' } }), async (req) => {
    const compte = await exigerPro(ctx, req, A, 'finances');
    await base.transaction(async (tx) => {
      const [r] = await tx.q('SELECT id, nom FROM restaurants WHERE id=$1 FOR UPDATE', [req.body.restaurantId]);
      if (!r) refuser('Restaurant introuvable.', 'introuvable', 404);
      const jour = debutJour(ctx.maintenant()), [x] = await tx.q(`${NET} WHERE r.id=$2 GROUP BY r.id`, [jour, r.id]);
      // Lignes verrouillées puis marquées une à une : une avance acquise entre-temps attend le versement suivant.
      const resas = await tx.q(`SELECT v.id, v.avance FROM reservations v WHERE v.restaurant_id=$1 AND v.versement_id IS NULL AND ${avanceDue('$2')} FOR UPDATE`, [r.id, jour]);
      const avances = resas.reduce((n, v) => n + v.avance, 0), net = x.du + avances - x.retenues;
      if (net <= 0) refuser('Aucun montant à verser à ce restaurant.', 'montant', 409);
      const [v] = await tx.q('INSERT INTO versements (restaurant_id,montant,commission,retenues,nombre,avances,prepare_par,cree_le) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id', [r.id, net, x.commission, x.retenues, x.nombre, avances, compte.id, ctx.maintenant()]);
      await tx.q('UPDATE reservations SET versement_id=$2 WHERE id = ANY($1)', [resas.map((v) => v.id), v.id]);
      await tx.q(`UPDATE commandes SET versement_id=$2 WHERE restaurant_id=$1 AND statut IN ('livree','remise') AND versement_id IS NULL`, [r.id, v.id]);
      await tx.q(`UPDATE reclamations SET versement_id=$2 WHERE a_charge='Restaurant' AND versement_id IS NULL AND commande_id IN (SELECT id FROM commandes WHERE restaurant_id=$1)`, [r.id, v.id]);
      await noter(tx, ctx, compte, `A préparé un versement de ${net} F`, r.nom);
    });
    return finances();
  });
  /** Règle du cahier des charges, 7.6 : celui qui prépare un versement ne peut pas le confirmer. */
  app.post<{ Params: { id: number } }>('/pro/admin/versements/:id/confirmer', avecId(), async (req) => {
    const compte = await exigerPro(ctx, req, A, 'finances'), [v] = await base.q('SELECT v.*, r.nom FROM versements v JOIN restaurants r ON r.id=v.restaurant_id WHERE v.id=$1', [req.params.id]);
    if (!v || v.statut !== 'a_confirmer') refuser('Ce versement est déjà confirmé.', 'etape', 409);
    if (v.prepare_par === compte.id) refuser('Une autre personne doit confirmer ce versement.', 'double_controle', 403);
    const [ok] = await base.q(`UPDATE versements SET statut='verse', confirme_par=$2 WHERE id=$1 AND statut='a_confirmer' RETURNING id`, [v.id, compte.id]);
    if (ok) await noter(base, ctx, compte, `A confirmé le versement de ${v.montant} F`, v.nom);
    return finances();
  });
  app.post<{ Params: { id: number }; Body: { recu: boolean } }>('/pro/admin/reversements/:id', avecId({ recu: { type: 'boolean' } }), async (req) => {
    const compte = await exigerPro(ctx, req, A, 'finances');
    const [v] = await base.q(`UPDATE reversements SET statut=$2, confirme_par=$3 WHERE id=$1 AND statut='declare' RETURNING montant, (SELECT nom FROM comptes_pro WHERE id=livreur_id) AS nom`, [req.params.id, req.body.recu ? 'confirme' : 'rejete', compte.id]);
    if (!v) refuser('Ce reversement a déjà été traité.', 'etape', 409);
    await noter(base, ctx, compte, `${req.body.recu ? 'A confirmé' : 'A rejeté'} un reversement de ${v.montant} F`, v.nom);
    return finances();
  });

  const contenus = async () => ({
    codes: await base.q(`SELECT p.*, (SELECT count(*) FROM commandes WHERE code_promo=p.code AND statut NOT IN ('refusee','annulee'))::int AS utilise FROM codes_promo p ORDER BY code`),
    annonces: await base.q('SELECT id, destinataires, commune, titre, message, cree_le AS "creeLe" FROM annonces ORDER BY id DESC LIMIT 20'),
    avis: await base.q(`SELECT a.commande_id AS id, r.nom AS restaurant, a.repas, a.service, a.commentaire FROM avis a JOIN restaurants r ON r.id=a.restaurant_id WHERE NOT a.modere AND NOT a.rejete AND a.commentaire <> '' ORDER BY a.cree_le`),
  });
  app.get('/pro/admin/contenus', async (req) => { await exigerPro(ctx, req, A, 'contenus'); return contenus(); });
  app.post<{ Body: any }>('/pro/admin/codes', corps({ code: { type: 'string', pattern: '^[A-Za-z0-9]{3,20}$' }, pourcentage: { type: 'integer', minimum: 1, maximum: 100 }, premiereCommande: { type: 'boolean' }, actif: { type: 'boolean' } }), async (req) => {
    const compte = await exigerPro(ctx, req, A, 'contenus'), b = req.body as any, code = b.code.toUpperCase();
    await base.q('INSERT INTO codes_promo VALUES ($1,$2,$3,$4) ON CONFLICT (code) DO UPDATE SET pourcentage=$2, premiere_commande=$3, actif=$4', [code, b.pourcentage, b.premiereCommande, b.actif]);
    await noter(base, ctx, compte, `Code promo : ${b.pourcentage} %, ${b.actif ? 'actif' : 'arrêté'}`, code);
    return contenus();
  });
  app.post<{ Body: any }>('/pro/admin/annonces', corps({ destinataires: { enum: ['Clients', 'Livreurs'] }, commune: texte(0, 60), titre: texte(3, 45), message: texte(5, 160) }), async (req) => {
    const compte = await exigerPro(ctx, req, A, 'contenus'), b = req.body as any;
    await base.q('INSERT INTO annonces (destinataires,commune,titre,message,cree_le) VALUES ($1,$2,$3,$4,$5)', [b.destinataires, b.commune || null, b.titre.trim(), b.message.trim(), ctx.maintenant()]);
    await noter(base, ctx, compte, `A publié une annonce pour : ${b.destinataires.toLowerCase()}`, b.titre);
    return contenus();
  });
  app.post<{ Params: { id: number }; Body: { publier: boolean } }>('/pro/admin/avis/:id', avecId({ publier: { type: 'boolean' } }), async (req) => {
    const compte = await exigerPro(ctx, req, A, 'contenus');
    await base.q('UPDATE avis SET modere=$2, rejete=NOT $2 WHERE commande_id=$1', [req.params.id, req.body.publier]);
    await noter(base, ctx, compte, req.body.publier ? 'A publié un avis' : 'A rejeté un avis', `Commande ${req.params.id}`);
    return contenus();
  });

  const equipe = async () => ({ membres: await base.q(`SELECT id, nom, telephone, fonction, actif, double_actif AS double FROM comptes_pro WHERE role='admin' ORDER BY id`), journal: await base.q('SELECT acteur, action, objet, survenu_le AS "survenuLe" FROM journal WHERE restaurant_id IS NULL ORDER BY id DESC LIMIT 60'), reglages: await base.q('SELECT * FROM reglages ORDER BY cle') });
  app.get('/pro/admin/equipe', async (req) => { await exigerPro(ctx, req, A, 'equipe'); return equipe(); });
  app.post<{ Body: any }>('/pro/admin/equipe', corps({ nom: texte(2, 80), telephone: texte(6, 25), fonction: { enum: Object.keys(DROITS.admin) }, motDePasse: texte(10, 100) }), async (req) => {
    const compte: ComptePro = await exigerPro(ctx, req, A, 'equipe'), b = req.body as any;
    await creerComptePro(base, A, b.nom, b.telephone, b.motDePasse, b.fonction);
    await noter(base, ctx, compte, `A ajouté un membre, rôle : ${b.fonction}`, b.nom);
    return equipe();
  });
  app.post<{ Params: { id: number }; Body: { actif: boolean } }>('/pro/admin/equipe/:id', avecId({ actif: { type: 'boolean' } }), async (req) => {
    const compte = await exigerPro(ctx, req, A, 'equipe');
    if (compte.id === req.params.id) refuser('Vous ne pouvez pas suspendre votre propre compte.', 'saisie');
    const [m] = await base.q(`UPDATE comptes_pro SET actif=$2 WHERE id=$1 AND role='admin' RETURNING nom`, [req.params.id, req.body.actif]);
    if (!m) refuser('Membre introuvable.', 'introuvable', 404);
    if (!req.body.actif) await base.q('DELETE FROM sessions_pro WHERE compte_id=$1', [req.params.id]);
    await noter(base, ctx, compte, req.body.actif ? 'A réactivé un membre' : 'A suspendu un membre', m.nom);
    return equipe();
  });
  app.post<{ Params: { id: number } }>('/pro/admin/equipe/:id/arreter-double', avecId(), async (req) => {
    const compte = await exigerPro(ctx, req, A, 'equipe');
    if (compte.id === req.params.id) refuser('Pour votre propre compte, utilisez votre mot de passe.', 'saisie');
    const [m] = await base.q(`UPDATE comptes_pro SET double_actif=false, double_secret=NULL, double_dernier=0, double_bloque=NULL WHERE id=$1 AND role='admin' RETURNING nom`, [req.params.id]);
    if (!m) refuser('Membre introuvable.', 'introuvable', 404);
    await noter(base, ctx, compte, 'A réinitialisé la double connexion', m.nom);
    return equipe();
  });
  app.post<{ Body: { cle: string; valeur: number } }>('/pro/admin/reglages', corps({ cle: texte(2, 60), valeur: { type: 'integer', minimum: 0, maximum: 10_000_000 } }), async (req) => {
    const compte = await exigerPro(ctx, req, A, 'equipe'), { cle, valeur } = req.body;
    if (cle === 'commission_pourcent' && valeur > 100) refuser('La commission doit être entre 0 et 100 %.', 'saisie');
    if (cle === 'avance_automatique' && !ctx.demo) refuser('Réservé à la démonstration.', 'saisie');
    const [r] = await base.q('UPDATE reglages SET valeur=$2 WHERE cle=$1 RETURNING libelle', [cle, valeur]);
    if (!r) refuser('Réglage inconnu.', 'introuvable', 404);
    await noter(base, ctx, compte, `Réglage modifié : ${valeur}`, r.libelle.split(' (')[0]);
    return equipe();
  });
}
