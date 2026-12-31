import { centreDe, placeDe } from './lieux.ts';
import type { FastifyInstance } from 'fastify';
import { categories, ENTRE_CUISINES } from './contenus.ts';
import { envoyerCodeA } from './comptes.ts';
import { changerStatut, FINIS, interrompre, REMPLACABLE, terminer } from './commandes.ts';
import { avecId, corps, creerComptePro, DROITS, effacerLogo, enregistrerImage, envoiImage, exigerPro, noter, texte } from './pro.ts';
import { debutJour, normaliserTelephone, refuser, reglage, type Contexte } from './outils.ts';

export const PIECES = ['registre', 'responsable'];
const MOTIFS = ['Plat épuisé', 'Cuisine saturée', 'Fermeture imprévue'];
/** Ce que la plateforme doit au restaurant. En retrait payé en espèces, il a déjà l'argent en caisse. */
/** Avance acquise au restaurant : client venu, absent, ou annulation trop tardive. Déduite de l'addition, donc sans commission. `jour` : début du jour, au-delà duquel une réservation confirmée ne peut plus être annulée. */
export const avanceDue = (jour: string) => `(v.avance > 0 AND (v.statut_paiement='avance_perdue' OR (v.statut_paiement='paye' AND (v.statut IN ('honoree','absente') OR (v.statut='confirmee' AND v.prevue_le < ${jour})))))`;
export const DU = `(c.sous_total - c.commission - CASE WHEN c.mode='retrait' AND c.moyen_paiement='Espèces' THEN c.total ELSE 0 END)`;

/** Le logo arrive déjà réduit par le navigateur. */
const CUISINES = { type: 'array', minItems: 1, maxItems: 5, uniqueItems: true, items: texte(2, 60) }, LOGO = texte(0, 700_000), AVEC_LOGO = { bodyLimit: 750_000 };
/** Les filtres et la livraison comparent les communes mot pour mot : elles viennent toujours de la liste. */
const communeConnue = (c: string) => { if (!placeDe(c)) refuser(`Choisissez la commune dans la liste (« ${c} » est inconnue).`, 'commune'); };

export function routesEspaceRestaurant(app: FastifyInstance, ctx: Contexte) {
  const { base } = ctx, R = 'restaurant' as const;

  const cuisinesConnues = async (choix: string[]) => {
    const liste = await categories(base, 'restaurant');
    if (!choix.every((c) => liste.includes(c))) refuser('Choisissez les cuisines dans la liste.', 'saisie');
    return choix.join(ENTRE_CUISINES);
  };
  app.post<{ Body: any }>('/pro/restaurant/inscription', { ...AVEC_LOGO, config: { rateLimit: { max: 10, timeWindow: '1 minute' } }, ...corps({ nom: texte(2, 80), cuisines: CUISINES, logo: LOGO, commune: texte(2, 60), adresse: texte(3, 160), responsable: texte(2, 80), telephone: texte(6, 25), email: { ...texte(5, 120), pattern: '^\\S+@\\S+\\.\\S+$' }, motDePasse: texte(8, 100) }, ['nom', 'cuisines', 'commune', 'adresse', 'responsable', 'telephone', 'motDePasse']) }, async (req) => {
    const b = req.body as any;
    if (!ctx.demo && !b.email) refuser('Indiquez votre e-mail pour recevoir le code.', 'email');
    const cuisine = await cuisinesConnues(b.cuisines);
    communeConnue(b.commune);
    await base.transaction(async (tx) => {
      const logo = b.logo ? `/api/images/${await enregistrerImage(tx, null, b.logo, false)}` : null;
      const [r] = await tx.q<{ id: number }>(`INSERT INTO restaurants (nom,cuisine,description,commune,adresse,latitude,longitude,illustration,actif,statut,telephone,logo) VALUES ($1,$2,'',$3,$4,$6,$7,'/api/photos/thieb.jpg',false,'en_attente',$5,$8) RETURNING id`, [b.nom.trim(), cuisine, b.commune, b.adresse.trim(), b.telephone, ...centreDe(b.commune), logo]);
      for (let j = 0; j < 7; j++) await tx.q('INSERT INTO horaires VALUES ($1,$2,660,1380)', [r.id, j]);
      await tx.q('INSERT INTO zones_livraison VALUES ($1,$2,1000,3000,30,40)', [r.id, b.commune]);
      return creerComptePro(tx, R, b.responsable, b.telephone, b.motDePasse, 'Gérant', r.id, false, b.email);
    });
    return envoyerCodeA(ctx, normaliserTelephone(b.telephone), 'pro_restaurant');
  });

  app.get('/pro/restaurant/moi', async (req) => {
    const c = await exigerPro(ctx, req, R);
    const [r] = await base.q('SELECT id, nom, cuisine, description, commune, adresse, latitude, longitude, illustration, logo, statut, message, ouvert, livraison, retrait, reservation, avance_reservation AS "avanceReservation", preparation_min AS "preparationMin" FROM restaurants WHERE id=$1', [c.restaurant_id]);
    const fournis = await base.q('SELECT nature FROM documents_restaurant WHERE restaurant_id=$1', [c.restaurant_id]);
    Object.assign(r, { cuisines: r.cuisine.split(ENTRE_CUISINES), documents: PIECES.map((nature) => ({ nature, fourni: fournis.some((d) => d.nature === nature) })), etablissements: await base.q('SELECT id, nom, commune, statut FROM restaurants WHERE id=$2 OR id IN (SELECT restaurant_id FROM acces_restaurants WHERE compte_id=$1) ORDER BY id', [c.id, c.restaurant_id]) });
    return { compte: { nom: c.nom, fonction: c.fonction, droits: DROITS.restaurant[c.fonction] ?? [] }, restaurant: r };
  });
  app.post<{ Params: { nature: string }; Body: { image: string } }>('/pro/restaurant/documents/:nature', envoiImage, async (req) => {
    const c = await exigerPro(ctx, req, R, 'reglages'), id = c.restaurant_id;
    if (!PIECES.includes(req.params.nature)) refuser('Document inconnu.', 'saisie');
    await base.transaction(async (tx) => {
      const image = await enregistrerImage(tx, c, req.body.image, true), [ancien] = await tx.q('SELECT image_id FROM documents_restaurant WHERE restaurant_id=$1 AND nature=$2', [id, req.params.nature]);
      await tx.q('INSERT INTO documents_restaurant VALUES ($1,$2,$3) ON CONFLICT (restaurant_id, nature) DO UPDATE SET image_id=$3', [id, req.params.nature, image]);
      if (ancien) await tx.q('DELETE FROM images WHERE id=$1', [ancien.image_id]);
      await tx.q(`UPDATE restaurants SET statut='en_attente' WHERE id=$1 AND statut='complement'`, [id]);
    });
    return { ok: true };
  });
  /** Sans « logo », il ne change pas ; vide, il est retiré. */
  app.put<{ Body: { cuisines: string[]; logo?: string } }>('/pro/restaurant/identite', { ...AVEC_LOGO, ...corps({ cuisines: CUISINES, logo: LOGO }, ['cuisines']) }, async (req) => {
    const c = await exigerPro(ctx, req, R, 'reglages'), { logo } = req.body, cuisine = await cuisinesConnues(req.body.cuisines);
    await base.transaction(async (tx) => {
      const [r] = await tx.q('SELECT logo FROM restaurants WHERE id=$1 FOR UPDATE', [c.restaurant_id]);
      await tx.q('UPDATE restaurants SET cuisine=$2, logo=$3 WHERE id=$1', [c.restaurant_id, cuisine, logo == null ? r.logo : logo ? `/api/images/${await enregistrerImage(tx, c, logo, false)}` : null]);
      if (logo != null) await effacerLogo(tx, r.logo);
      await noter(tx, ctx, c, logo == null ? 'A changé les types de cuisine' : 'A changé les types de cuisine et le logo', cuisine);
    });
    return { ok: true };
  });
  app.put<{ Body: { latitude: number; longitude: number } }>('/pro/restaurant/position', corps({ latitude: { type: 'number', minimum: -90, maximum: 90 }, longitude: { type: 'number', minimum: -180, maximum: 180 } }), async (req) => {
    const c = await exigerPro(ctx, req, R, 'reglages');
    await base.q('UPDATE restaurants SET latitude=$2, longitude=$3 WHERE id=$1', [c.restaurant_id, req.body.latitude, req.body.longitude]);
    await noter(base, ctx, c, 'A changé la position sur la carte', '');
    return { ok: true };
  });
  /** Plusieurs adresses : chaque établissement a son menu, ses horaires et ses finances. */
  app.post<{ Body: any }>('/pro/restaurant/etablissements', corps({ nom: texte(2, 80), commune: texte(2, 60), adresse: texte(3, 160), copierMenu: { type: 'boolean' } }), async (req) => {
    const c = await exigerPro(ctx, req, R, 'equipe'), b = req.body as any;
    communeConnue(b.commune);
    await base.transaction(async (tx) => {
      const [n] = await tx.q(`INSERT INTO restaurants (nom,cuisine,description,commune,adresse,latitude,longitude,illustration,actif,statut,telephone,livraison,retrait,reservation,avance_reservation,preparation_min,logo) SELECT $2,cuisine,description,$3,$4,$5,$6,illustration,false,'en_attente',telephone,livraison,retrait,reservation,avance_reservation,preparation_min,logo FROM restaurants WHERE id=$1 RETURNING id`, [c.restaurant_id, b.nom.trim(), b.commune, b.adresse.trim(), ...centreDe(b.commune)]);
      await tx.q('INSERT INTO horaires SELECT $2, jour, ouvre, ferme FROM horaires WHERE restaurant_id=$1', [c.restaurant_id, n.id]);
      await tx.q('INSERT INTO zones_livraison VALUES ($1,$2,1000,3000,30,40)', [n.id, b.commune]);
      if (b.copierMenu) for (const p of await tx.q('SELECT * FROM plats WHERE restaurant_id=$1 AND NOT supprime ORDER BY id', [c.restaurant_id])) {
        const [x] = await tx.q('INSERT INTO plats (restaurant_id,nom,description,categorie,prix,preparation_min,illustration,allergenes,jours) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id', [n.id, p.nom, p.description, p.categorie, p.prix, p.preparation_min, p.illustration, p.allergenes, p.jours]);
        await tx.q('INSERT INTO options (plat_id,groupe,nom,prix) SELECT $2, groupe, nom, prix FROM options WHERE plat_id=$1 ORDER BY id', [p.id, x.id]);
      }
      for (const id of [c.restaurant_id, n.id]) await tx.q('INSERT INTO acces_restaurants VALUES ($1,$2) ON CONFLICT DO NOTHING', [c.id, id]);
      await noter(tx, ctx, c, 'A ajouté un établissement', b.nom);
    });
    return { ok: true };
  });
  app.post<{ Body: { restaurantId: number } }>('/pro/restaurant/changer', corps({ restaurantId: { type: 'integer' } }), async (req) => {
    const c = await exigerPro(ctx, req, R), [ok] = await base.q('UPDATE comptes_pro SET restaurant_id=$2 WHERE id=$1 AND EXISTS (SELECT 1 FROM acces_restaurants WHERE compte_id=$1 AND restaurant_id=$2) RETURNING id', [c.id, req.body.restaurantId]);
    if (!ok) refuser('Établissement introuvable.', 'introuvable', 404);
    return { ok: true };
  });
  app.post<{ Body: { ouvert: boolean } }>('/pro/restaurant/ouvert', corps({ ouvert: { type: 'boolean' } }), async (req) => {
    const c = await exigerPro(ctx, req, R, 'commandes');
    await base.q('UPDATE restaurants SET ouvert=$2 WHERE id=$1', [c.restaurant_id, req.body.ouvert]);
    await noter(base, ctx, c, req.body.ouvert ? 'A rouvert les commandes' : 'A mis les commandes en pause', '');
    return { ouvert: req.body.ouvert };
  });

  app.get('/pro/restaurant/tableau', async (req) => {
    const c = await exigerPro(ctx, req, R), t = debutJour(ctx.maintenant()), id = c.restaurant_id, semaine = new Date(t.getTime() - 6 * 86_400_000);
    const [j] = await base.q(`SELECT count(*)::int AS commandes, count(*) FILTER (WHERE statut='refusee')::int AS refusees, coalesce(sum(sous_total) FILTER (WHERE statut IN ('livree','remise')),0)::int AS ventes, count(*) FILTER (WHERE statut IN ('livree','remise'))::int AS livrees,
      count(*) FILTER (WHERE statut='en_attente')::int AS nouvelles FROM commandes WHERE restaurant_id=$1 AND (cree_le >= $2 OR statut='en_attente')`, [id, t]);
    const jours = await base.q(`SELECT to_char(cree_le AT TIME ZONE 'UTC','YYYY-MM-DD') AS jour, sum(sous_total)::int AS ventes FROM commandes WHERE restaurant_id=$1 AND cree_le >= $2 AND statut IN ('livree','remise') GROUP BY 1`, [id, semaine]);
    const plats = await base.q(`SELECT l.nom, p.illustration, sum(l.quantite)::int AS n FROM lignes_commande l JOIN commandes c ON c.id=l.commande_id JOIN plats p ON p.id=l.plat_id WHERE c.restaurant_id=$1 AND c.cree_le >= $2 AND c.statut IN ('livree','remise') GROUP BY 1,2 ORDER BY 3 DESC LIMIT 5`, [id, semaine]);
    const [v] = await base.q(`SELECT count(*) FILTER (WHERE statut='demandee')::int AS demandes, count(*) FILTER (WHERE prevue_le >= $2 AND prevue_le < $3)::int AS jour FROM reservations WHERE restaurant_id=$1`, [id, t, new Date(t.getTime() + 86_400_000)]);
    const [p] = await base.q('SELECT count(*)::int AS n FROM plats WHERE restaurant_id=$1 AND NOT disponible AND NOT supprime', [id]);
    const [n] = await base.q('SELECT note_somme, note_nombre FROM restaurants WHERE id=$1', [id]);
    return { ...j, panier: j.livrees ? Math.round(j.ventes / j.livrees) : 0, demandes: v.demandes, reservations: v.jour, epuises: p.n, note: n.note_nombre ? Math.round((n.note_somme / n.note_nombre) * 10) / 10 : null, plats,
      jours: Array.from({ length: 7 }, (_, i) => { const d = new Date(semaine.getTime() + i * 86_400_000).toISOString().slice(0, 10); return { jour: d, ventes: jours.find((x) => x.jour === d)?.ventes ?? 0 }; }) };
  });

  const commandes = (id: number, un?: number) => base.q(`SELECT c.id, c.numero, c.mode, c.statut, c.motif, c.creneau, c.sous_total AS "sousTotal", c.reduction, c.frais_livraison AS frais, c.total, c.moyen_paiement AS "moyenPaiement", c.statut_paiement AS "statutPaiement", c.arrivee_prevue AS "arriveePrevue", c.cree_le AS "creeLe", c.livreur, c.commune, (SELECT json_build_object('ancien',m.ancien,'nom',m.nom) FROM remplacements m WHERE m.commande_id=c.id AND m.statut='propose') AS remplacement,
      split_part(u.nom,' ',1) || ' ' || left(split_part(u.nom,' ',2),1) || '.' AS client,
      (SELECT json_agg(json_build_object('id',l.id,'nom',l.nom,'options',l.options,'remarque',l.remarque,'quantite',l.quantite,'prix',l.prix_unitaire) ORDER BY l.id) FROM lignes_commande l WHERE l.commande_id=c.id) AS lignes,
      (SELECT json_agg(json_build_object('statut',e.statut,'auteur',e.auteur,'survenuLe',e.survenu_le) ORDER BY e.id) FROM evenements_commande e WHERE e.commande_id=c.id) AS evenements
    FROM commandes c JOIN utilisateurs u ON u.id=c.utilisateur_id WHERE c.restaurant_id=$1 AND ($2::int IS NULL AND (c.statut <> ALL($3) OR c.cree_le >= $4) OR c.id=$2) ORDER BY c.id`, [id, un ?? null, FINIS, debutJour(ctx.maintenant())]);
  app.get('/pro/restaurant/commandes', async (req) => commandes((await exigerPro(ctx, req, R)).restaurant_id));

  /** Verrouille la commande, vérifie son étape, puis applique l'action. */
  async function agir(req: any, droit: string, statuts: string[], action: (tx: any, c: any, compte: any) => Promise<unknown>) {
    const compte = await exigerPro(ctx, req, R, droit);
    await base.transaction(async (tx) => {
      const [c] = await tx.q('SELECT * FROM commandes WHERE id=$1 AND restaurant_id=$2 FOR UPDATE', [req.params.id, compte.restaurant_id]);
      if (!c) refuser('Commande introuvable.', 'introuvable', 404);
      if (!statuts.includes(c.statut)) refuser('Cette commande a déjà changé d’étape.', 'etape', 409);
      await action(tx, c, compte);
    });
    return (await commandes(compte.restaurant_id, req.params.id))[0];
  }
  app.post<{ Params: { id: number }; Body: { minutes: number } }>('/pro/restaurant/commandes/:id/accepter', avecId({ minutes: { type: 'integer', minimum: 5, maximum: 120 } }), (req) => agir(req, 'commandes', ['en_attente'], async (tx, c, compte) => {
    const t = ctx.maintenant();
    if (!c.creneau) {
      const [z] = c.commune ? await tx.q('SELECT z.delai_max - r.preparation_min AS trajet FROM zones_livraison z JOIN restaurants r ON r.id=z.restaurant_id WHERE z.restaurant_id=$1 AND z.commune=$2', [c.restaurant_id, c.commune]) : [];
      await tx.q('UPDATE commandes SET arrivee_prevue=$2 WHERE id=$1', [c.id, new Date(t.getTime() + (req.body.minutes + Math.max(0, z?.trajet ?? 0)) * 60_000)]);
    }
    await changerStatut(tx, c.id, 'confirmee', compte.nom, t); await changerStatut(tx, c.id, 'en_preparation', compte.nom, t);
    await noter(tx, ctx, compte, 'A accepté la commande', c.numero);
  }));
  app.post<{ Params: { id: number }; Body: { motif: string } }>('/pro/restaurant/commandes/:id/refuser', avecId({ motif: { enum: MOTIFS } }), (req) => agir(req, 'commandes', ['en_attente'], async (tx, c, compte) => {
    await interrompre(tx, c.id, 'refusee', req.body.motif, compte.nom, ctx.maintenant());
    await noter(tx, ctx, compte, `A refusé la commande, motif : ${req.body.motif.toLowerCase()}`, c.numero);
  }));
  app.post<{ Params: { id: number } }>('/pro/restaurant/commandes/:id/prete', avecId(), (req) => agir(req, 'cuisine', ['en_preparation'], async (tx, c, compte) => {
    if ((await tx.q(`SELECT 1 FROM remplacements WHERE commande_id=$1 AND statut='propose'`, [c.id])).length) refuser('Le client n’a pas encore répondu à votre proposition.', 'remplacement', 409);
    await changerStatut(tx, c.id, 'prete', compte.nom, ctx.maintenant());
  }));
  app.post<{ Params: { id: number }; Body: { ligneId: number; platId: number } }>('/pro/restaurant/commandes/:id/remplacer', avecId({ ligneId: { type: 'integer' }, platId: { type: 'integer' } }), (req) => agir(req, 'commandes', REMPLACABLE, async (tx, c, compte) => {
    const [l] = await tx.q('SELECT * FROM lignes_commande WHERE id=$1 AND commande_id=$2', [req.body.ligneId, c.id]), [p] = await tx.q('SELECT * FROM plats WHERE id=$1 AND restaurant_id=$2 AND disponible AND NOT supprime', [req.body.platId, c.restaurant_id]);
    if (!l || !p || p.id === l.plat_id) refuser('Choisissez un autre plat disponible.', 'plat');
    const [ok] = await tx.q(`INSERT INTO remplacements (commande_id,ligne_id,ancien,plat_id,nom,prix,cree_le) VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (commande_id) WHERE statut='propose' DO NOTHING RETURNING id`, [c.id, l.id, l.nom, p.id, p.nom, p.prix, ctx.maintenant()]);
    if (!ok) refuser('Une proposition attend déjà la réponse du client.', 'remplacement', 409);
    await noter(tx, ctx, compte, `A proposé ${p.nom} à la place de ${l.nom}`, c.numero);
  }));
  app.post<{ Params: { id: number } }>('/pro/restaurant/commandes/:id/retirer-proposition', avecId(), (req) => agir(req, 'commandes', REMPLACABLE, (tx, c) => tx.q(`UPDATE remplacements SET statut='annule' WHERE commande_id=$1 AND statut='propose'`, [c.id])));
  app.post<{ Params: { id: number }; Body: { code: string } }>('/pro/restaurant/commandes/:id/remise', avecId({ code: { type: 'string', pattern: '^\\d{4}$' } }), async (req) => {
    const compte = await exigerPro(ctx, req, R, 'commandes');
    const [e] = await base.q(`UPDATE commandes SET essais_code=essais_code+1 WHERE id=$1 AND restaurant_id=$2 AND mode='retrait' AND statut='prete' RETURNING essais_code, code_remise`, [req.params.id, compte.restaurant_id]);
    if (!e) refuser('Cette commande n’est pas prête à être retirée.', 'etape', 409);
    if (e.essais_code > 5) refuser('Trop d’essais. Contactez l’assistance Teranga Food.', 'code_bloque', 423);
    if (e.code_remise !== req.body.code) refuser('Code incorrect.', 'code');
    return agir(req, 'commandes', ['prete'], (tx, c) => terminer(tx, c, 'remise', compte.nom, ctx.maintenant()));
  });

  const menu = async (id: number) => {
    const plats = await base.q('SELECT id, nom, description, categorie, prix, preparation_min AS "preparationMin", illustration, allergenes, disponible, jours FROM plats WHERE restaurant_id=$1 AND NOT supprime ORDER BY id', [id]);
    const options = await base.q('SELECT o.* FROM options o JOIN plats p ON p.id=o.plat_id WHERE p.restaurant_id=$1 ORDER BY o.id', [id]);
    return plats.map((p) => ({ ...p, options: options.filter((o) => o.plat_id === p.id).map((o) => ({ id: o.id, groupe: o.groupe, nom: o.nom, prix: o.prix })) }));
  };
  app.get('/pro/restaurant/plats', async (req) => menu((await exigerPro(ctx, req, R)).restaurant_id));
  const plat = { nom: texte(2, 80), description: texte(0, 300), categorie: texte(2, 40), prix: { type: 'integer', minimum: 0, maximum: 1_000_000 }, preparationMin: { type: 'integer', minimum: 1, maximum: 240 }, illustration: texte(1, 200), allergenes: texte(0, 200), jours: { type: 'array', maxItems: 7, uniqueItems: true, items: { type: 'integer', minimum: 0, maximum: 6 }, default: [0, 1, 2, 3, 4, 5, 6] },
    options: { type: 'array', maxItems: 20, items: { type: 'object', additionalProperties: false, required: ['groupe', 'nom', 'prix'], properties: { id: { type: 'integer' }, groupe: { enum: ['portion', 'supplement', 'retirer'] }, nom: texte(1, 60), prix: { type: 'integer', minimum: 0, maximum: 1_000_000 } } } } };
  const platRequis = Object.keys(plat).filter((k) => k !== 'jours');
  async function ecrirePlat(req: any, id?: number) {
    const c = await exigerPro(ctx, req, R, 'menu'), b = req.body as any;
    if (!/^(\/api\/(images|photos)\/[\w.-]+|[a-z]+)$/.test(b.illustration)) refuser('Photo invalide.', 'image');
    if (!(await categories(base, 'plat')).includes(b.categorie)) refuser('Choisissez une catégorie de la liste.', 'saisie');
    await base.transaction(async (tx) => {
      const v = [b.nom.trim(), b.description.trim(), b.categorie, b.prix, b.preparationMin, b.illustration, b.allergenes.trim(), b.jours];
      const [ancien] = id ? await tx.q('SELECT prix FROM plats WHERE id=$1 AND restaurant_id=$2 AND NOT supprime FOR UPDATE', [id, c.restaurant_id]) : [];
      if (id && !ancien) refuser('Plat introuvable.', 'introuvable', 404);
      const [p] = id ? await tx.q('UPDATE plats SET nom=$1, description=$2, categorie=$3, prix=$4, preparation_min=$5, illustration=$6, allergenes=$7, jours=$8 WHERE id=$9 RETURNING id', [...v, id])
        : await tx.q('INSERT INTO plats (nom,description,categorie,prix,preparation_min,illustration,allergenes,jours,restaurant_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id', [...v, c.restaurant_id]);
      const gardes = b.options.map((o: any) => o.id).filter(Boolean);
      await tx.q('DELETE FROM options WHERE plat_id=$1 AND NOT (id = ANY($2))', [p.id, gardes]);
      for (const o of b.options) {
        if (o.id) await tx.q('UPDATE options SET groupe=$3, nom=$4, prix=$5 WHERE id=$1 AND plat_id=$2', [o.id, p.id, o.groupe, o.nom.trim(), o.prix]);
        else await tx.q('INSERT INTO options (plat_id,groupe,nom,prix) VALUES ($1,$2,$3,$4)', [p.id, o.groupe, o.nom.trim(), o.prix]);
      }
      if (!id) await noter(tx, ctx, c, 'A ajouté le plat', b.nom); else if (ancien.prix !== b.prix) await noter(tx, ctx, c, `A changé le prix de ${ancien.prix} F à ${b.prix} F`, b.nom);
    });
    return menu(c.restaurant_id);
  }
  app.post('/pro/restaurant/plats', corps(plat, platRequis), (req) => ecrirePlat(req));
  app.put<{ Params: { id: number } }>('/pro/restaurant/plats/:id', avecId(plat, platRequis), (req) => ecrirePlat(req, req.params.id));
  app.post<{ Params: { id: number }; Body: { disponible: boolean } }>('/pro/restaurant/plats/:id/disponible', avecId({ disponible: { type: 'boolean' } }), async (req) => {
    const c = await exigerPro(ctx, req, R, 'disponibilite');
    const [p] = await base.q('UPDATE plats SET disponible=$3 WHERE id=$1 AND restaurant_id=$2 RETURNING nom', [req.params.id, c.restaurant_id, req.body.disponible]);
    if (!p) refuser('Plat introuvable.', 'introuvable', 404);
    await noter(base, ctx, c, req.body.disponible ? 'A remis en vente' : 'A marqué épuisé', p.nom);
    return menu(c.restaurant_id);
  });
  app.delete<{ Params: { id: number } }>('/pro/restaurant/plats/:id', avecId(), async (req) => {
    const c = await exigerPro(ctx, req, R, 'menu'), [p] = await base.q('UPDATE plats SET supprime=true WHERE id=$1 AND restaurant_id=$2 RETURNING nom', [req.params.id, c.restaurant_id]);
    if (p) await noter(base, ctx, c, 'A supprimé le plat', p.nom);
    return menu(c.restaurant_id);
  });
  app.post<{ Body: { image: string } }>('/pro/restaurant/photos', envoiImage, async (req) => ({ illustration: `/api/images/${await enregistrerImage(base, await exigerPro(ctx, req, R, 'menu'), req.body.image, false)}` }));

  const reglages = async (id: number) => ({
    services: (await base.q('SELECT livraison, retrait, reservation, avance_reservation AS "avanceReservation", preparation_min AS "preparationMin" FROM restaurants WHERE id=$1', [id]))[0],
    horaires: await base.q('SELECT jour, ouvre, ferme FROM horaires WHERE restaurant_id=$1 ORDER BY jour', [id]),
    zones: await base.q('SELECT commune, frais, minimum, delai_min AS "delaiMin", delai_max AS "delaiMax" FROM zones_livraison WHERE restaurant_id=$1 ORDER BY commune', [id]),
    fermetures: await base.q(`SELECT f.jour, f.motif, (SELECT count(*) FROM reservations v WHERE v.restaurant_id=f.restaurant_id AND v.statut IN ('demandee','proposee','confirmee') AND to_char(v.prevue_le AT TIME ZONE 'UTC','YYYY-MM-DD')=f.jour)::int AS reservations FROM fermetures f WHERE f.restaurant_id=$1 AND f.jour >= $2 ORDER BY f.jour`, [id, ctx.maintenant().toISOString().slice(0, 10)]),
  });
  app.get('/pro/restaurant/reglages', async (req) => reglages((await exigerPro(ctx, req, R)).restaurant_id));
  const JOUR = { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' };
  app.post<{ Body: { jour: string; motif: string } }>('/pro/restaurant/fermetures', corps({ jour: JOUR, motif: texte(0, 120) }), async (req) => {
    const c = await exigerPro(ctx, req, R, 'reglages');
    if (isNaN(Date.parse(req.body.jour)) || req.body.jour < ctx.maintenant().toISOString().slice(0, 10)) refuser('Choisissez une date à venir.', 'saisie');
    await base.q('INSERT INTO fermetures VALUES ($1,$2,$3) ON CONFLICT (restaurant_id, jour) DO UPDATE SET motif=$3', [c.restaurant_id, req.body.jour, req.body.motif.trim()]);
    await noter(base, ctx, c, 'A prévu une fermeture', req.body.jour);
    return reglages(c.restaurant_id);
  });
  app.delete<{ Params: { jour: string } }>('/pro/restaurant/fermetures/:jour', { schema: { params: { type: 'object', properties: { jour: JOUR } } } }, async (req) => {
    const c = await exigerPro(ctx, req, R, 'reglages');
    await base.q('DELETE FROM fermetures WHERE restaurant_id=$1 AND jour=$2', [c.restaurant_id, req.params.jour]); await noter(base, ctx, c, 'A retiré une fermeture', req.params.jour);
    return reglages(c.restaurant_id);
  });
  app.get<{ Querystring: { du: string; au: string } }>('/pro/restaurant/releve', { schema: { querystring: { type: 'object', required: ['du', 'au'], properties: { du: JOUR, au: JOUR } } } }, async (req) => {
    const c = await exigerPro(ctx, req, R, 'finances');
    return base.q(`SELECT * FROM (SELECT c.numero, c.cree_le AS "creeLe", c.mode, c.moyen_paiement AS "moyenPaiement", c.sous_total AS articles, 0 AS avance, c.commission, ${DU} AS net, CASE WHEN v.statut='verse' THEN 'Versé' WHEN v.id IS NOT NULL THEN 'En préparation' ELSE 'À verser' END AS versement
      FROM commandes c LEFT JOIN versements v ON v.id=c.versement_id WHERE c.restaurant_id=$1 AND c.statut IN ('livree','remise') AND to_char(c.cree_le AT TIME ZONE 'UTC','YYYY-MM-DD') BETWEEN $2 AND $3
      UNION ALL SELECT v.numero, v.prevue_le, 'reservation', v.moyen_paiement, 0, v.avance, 0, v.avance, CASE WHEN w.statut='verse' THEN 'Versé' WHEN w.id IS NOT NULL THEN 'En préparation' ELSE 'À verser' END
      FROM reservations v LEFT JOIN versements w ON w.id=v.versement_id WHERE v.restaurant_id=$1 AND ${avanceDue('$4')} AND to_char(v.prevue_le AT TIME ZONE 'UTC','YYYY-MM-DD') BETWEEN $2 AND $3) x ORDER BY "creeLe" LIMIT 20000`, [c.restaurant_id, req.query.du, req.query.au, debutJour(ctx.maintenant())]);
  });
  const entier = (minimum: number, maximum: number) => ({ type: 'integer', minimum, maximum });
  const objet = (properties: object) => ({ type: 'object', additionalProperties: false, required: Object.keys(properties), properties });
  app.put<{ Body: any }>('/pro/restaurant/reglages', corps({
    services: objet({ livraison: { type: 'boolean' }, retrait: { type: 'boolean' }, reservation: { type: 'boolean' }, avanceReservation: entier(0, 1_000_000), preparationMin: entier(1, 240) }),
    horaires: { type: 'array', maxItems: 7, items: objet({ jour: entier(0, 6), ouvre: entier(0, 1439), ferme: entier(1, 1440) }) },
    zones: { type: 'array', maxItems: 40, items: objet({ commune: texte(2, 60), frais: entier(0, 100_000), minimum: entier(0, 1_000_000), delaiMin: entier(5, 240), delaiMax: entier(5, 300) }) } }), async (req) => {
    const c = await exigerPro(ctx, req, R, 'reglages'), { services: s, horaires, zones } = req.body as any, id = c.restaurant_id;
    if (horaires.some((h: any) => h.ferme <= h.ouvre)) refuser('L’heure de fermeture doit être après l’ouverture.', 'saisie');
    if (zones.some((z: any) => z.delaiMax < z.delaiMin)) refuser('Le délai maximum doit être supérieur au minimum.', 'saisie');
    if (new Set(horaires.map((h: any) => h.jour)).size !== horaires.length || new Set(zones.map((z: any) => z.commune)).size !== zones.length) refuser('Un jour ou une zone est en double.', 'saisie');
    for (const z of zones) communeConnue(z.commune);
    await base.transaction(async (tx) => {
      await tx.q('UPDATE restaurants SET livraison=$2, retrait=$3, reservation=$4, avance_reservation=$5, preparation_min=$6 WHERE id=$1', [id, s.livraison, s.retrait, s.reservation, s.avanceReservation, s.preparationMin]);
      await tx.q('DELETE FROM horaires WHERE restaurant_id=$1', [id]); await tx.q('DELETE FROM zones_livraison WHERE restaurant_id=$1', [id]);
      for (const h of horaires) await tx.q('INSERT INTO horaires VALUES ($1,$2,$3,$4)', [id, h.jour, h.ouvre, h.ferme]);
      for (const z of zones) await tx.q('INSERT INTO zones_livraison VALUES ($1,$2,$3,$4,$5,$6)', [id, z.commune, z.frais, z.minimum, z.delaiMin, z.delaiMax]);
      await noter(tx, ctx, c, 'A modifié les horaires et les zones', '');
    });
    return reglages(id);
  });

  app.get('/pro/restaurant/finances', async (req) => {
    const c = await exigerPro(ctx, req, R, 'finances'), id = c.restaurant_id;
    const [s] = await base.q(`SELECT coalesce(sum(c.sous_total),0)::int AS ventes, coalesce(sum(c.commission),0)::int AS commission, coalesce(sum(${DU}),0)::int AS du, count(*)::int AS nombre FROM commandes c WHERE c.restaurant_id=$1 AND c.statut IN ('livree','remise') AND c.versement_id IS NULL`, [id]);
    const [x] = await base.q(`SELECT coalesce(sum(l.montant),0)::int AS retenues FROM reclamations l JOIN commandes c ON c.id=l.commande_id WHERE c.restaurant_id=$1 AND l.a_charge='Restaurant' AND l.versement_id IS NULL`, [id]);
    const [v] = await base.q(`SELECT coalesce(sum(v.avance),0)::int AS avances FROM reservations v WHERE v.restaurant_id=$1 AND v.versement_id IS NULL AND ${avanceDue('$2')}`, [id, debutJour(ctx.maintenant())]);
    return { ...s, retenues: x.retenues, avances: v.avances, aVerser: s.du + v.avances - x.retenues,
      dernieresAvances: await base.q(`SELECT v.numero, v.prevue_le AS "prevueLe", v.statut, v.avance FROM reservations v WHERE v.restaurant_id=$1 AND ${avanceDue('$2')} ORDER BY v.prevue_le DESC LIMIT 20`, [id, debutJour(ctx.maintenant())]), taux: await reglage(base, 'commission_pourcent'),
      forfait: (await base.q('SELECT f.nom, f.prix, f.description FROM restaurants r JOIN forfaits f ON f.id=r.forfait_id WHERE r.id=$1', [id]))[0] ?? null, factures: await base.q('SELECT id, forfait, montant, mois, statut FROM factures WHERE restaurant_id=$1 ORDER BY mois DESC LIMIT 12', [id]),
      dernieres: await base.q(`SELECT c.numero, c.cree_le AS "creeLe", c.moyen_paiement AS "moyenPaiement", c.mode, c.sous_total AS articles, c.commission, ${DU} AS net FROM commandes c WHERE c.restaurant_id=$1 AND c.statut IN ('livree','remise') ORDER BY c.cree_le DESC LIMIT 20`, [id]),
      versements: await base.q('SELECT id, montant, nombre, avances, statut, cree_le AS "creeLe" FROM versements WHERE restaurant_id=$1 ORDER BY id DESC LIMIT 20', [id]) };
  });

  const equipe = async (id: number) => ({ membres: await base.q('SELECT id, nom, telephone, fonction, actif FROM comptes_pro WHERE restaurant_id=$1 OR id IN (SELECT compte_id FROM acces_restaurants WHERE restaurant_id=$1) ORDER BY id', [id]), journal: await base.q('SELECT acteur, action, objet, survenu_le AS "survenuLe" FROM journal WHERE restaurant_id=$1 ORDER BY id DESC LIMIT 25', [id]) });
  app.get('/pro/restaurant/equipe', async (req) => equipe((await exigerPro(ctx, req, R, 'equipe')).restaurant_id));
  app.post<{ Body: any }>('/pro/restaurant/equipe', corps({ nom: texte(2, 80), telephone: texte(6, 25), fonction: { enum: ['Gérant', 'Commandes', 'Caisse', 'Cuisine'] }, motDePasse: texte(8, 100) }), async (req) => {
    const c = await exigerPro(ctx, req, R, 'equipe'), b = req.body as any;
    await creerComptePro(base, R, b.nom, b.telephone, b.motDePasse, b.fonction, c.restaurant_id);
    await noter(base, ctx, c, `A ajouté ${b.nom} à l’équipe`, b.fonction);
    return equipe(c.restaurant_id);
  });
  app.post<{ Params: { id: number }; Body: { actif: boolean } }>('/pro/restaurant/equipe/:id', avecId({ actif: { type: 'boolean' } }), async (req) => {
    const c = await exigerPro(ctx, req, R, 'equipe');
    if (req.params.id === c.id) refuser('Vous ne pouvez pas suspendre votre propre compte.', 'saisie');
    const [m] = await base.q('UPDATE comptes_pro SET actif=$3 WHERE id=$1 AND (restaurant_id=$2 OR id IN (SELECT compte_id FROM acces_restaurants WHERE restaurant_id=$2)) RETURNING nom', [req.params.id, c.restaurant_id, req.body.actif]);
    if (!m) refuser('Personne introuvable.', 'introuvable', 404);
    if (!req.body.actif) await base.q('DELETE FROM sessions_pro WHERE compte_id=$1', [req.params.id]);
    await noter(base, ctx, c, req.body.actif ? 'A réactivé un accès' : 'A suspendu un accès', m.nom);
    return equipe(c.restaurant_id);
  });
}
