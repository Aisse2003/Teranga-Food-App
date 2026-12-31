import type { FastifyInstance } from 'fastify';
import { changerStatut, terminer } from './commandes.ts';
import type { Requetes } from './db.ts';
import { avecId, corps, creerComptePro, enregistrerImage, envoiImage, exigerPro, texte } from './pro.ts';
import { envoyerCodeA } from './comptes.ts';
import { debutJour, km, minutes, normaliserTelephone, refuser, reglage, type Contexte } from './outils.ts';

const L = 'livreur' as const, EN_COURS = ['en_preparation', 'prete', 'recuperee', 'en_livraison'];
export const MISSIONS_MAX = 2;
export const NATURES = ['identite', 'permis', 'carte_grise', 'assurance'];

/** Espèces encaissées et pas encore reversées. */
export async function solde(r: Requetes, livreurId: number) {
  const [x] = await r.q<{ s: number; d: number }>(`SELECT (coalesce((SELECT sum(total) FROM commandes WHERE livreur_id=$1 AND statut='livree' AND moyen_paiement='Espèces'),0) - coalesce((SELECT sum(montant) FROM reversements WHERE livreur_id=$1 AND statut='confirme'),0))::int AS s,
    coalesce((SELECT sum(montant) FROM reversements WHERE livreur_id=$1 AND statut='declare'),0)::int AS d`, [livreurId]);
  return { especes: x.s, declare: x.d };
}
export async function gain(r: Requetes, c: { commune: string; restaurant_id: number }) {
  const [x] = await r.q('SELECT r.commune, coalesce((SELECT prime FROM zones_service WHERE commune=$2),0)::int AS prime FROM restaurants r WHERE r.id=$1', [c.restaurant_id, c.commune]);
  return ((await reglage(r, 'gain_base')) ?? 0) + (x.commune !== c.commune ? (await reglage(r, 'gain_autre_commune')) ?? 0 : 0) + x.prime;
}
/** Attribue la mission. À appeler dans une transaction, avec la commande verrouillée. */
export async function attribuer(tx: Requetes, c: any, livreur: { id: number; nom: string }) {
  await tx.q('SELECT compte_id FROM livreurs WHERE compte_id=$1 FOR UPDATE', [livreur.id]);
  const [{ n }] = await tx.q<{ n: number }>('SELECT count(*)::int AS n FROM commandes WHERE livreur_id=$1 AND statut = ANY($2)', [livreur.id, EN_COURS]);
  if (n >= MISSIONS_MAX) refuser(`${MISSIONS_MAX} missions en cours au maximum.`, 'capacite', 409);
  const [prenom, ...suite] = livreur.nom.split(' ');
  await tx.q('UPDATE commandes SET livreur_id=$2, livreur=$3, gain_livreur=$4 WHERE id=$1', [c.id, livreur.id, `${prenom} ${(suite[0] ?? '').charAt(0)}.`, await gain(tx, c)]);
}

const enService = (l: any, t: Date) => l.jours.includes(t.getUTCDay()) && minutes(t) >= l.debut && minutes(t) < l.fin;

export function routesEspaceLivreur(app: FastifyInstance, ctx: Contexte) {
  const { base } = ctx;
  const zonesSchema = { type: 'array', minItems: 1, maxItems: 20, uniqueItems: true, items: texte(2, 60) };
  async function ecrireZones(r: Requetes, id: number, zones: string[]) {
    await r.q('DELETE FROM livreur_zones WHERE livreur_id=$1', [id]);
    for (const [i, z] of zones.entries()) await r.q('INSERT INTO livreur_zones VALUES ($1,$2,$3)', [id, z, i === 0]);
  }
  app.post<{ Body: any }>('/pro/livreur/inscription', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } }, ...corps({ nom: texte(2, 80), telephone: texte(6, 25), email: { ...texte(5, 120), pattern: '^\\S+@\\S+\\.\\S+$' }, motDePasse: texte(8, 100), moyen: { enum: ['À pied', 'Vélo', 'Moto', 'Tricycle', 'Voiture'] }, urgence: texte(3, 120), versement: { enum: ['Wave', 'Orange Money'] }, zones: zonesSchema }, ['nom', 'telephone', 'motDePasse', 'moyen', 'urgence', 'versement', 'zones']) }, async (req) => {
    const b = req.body as any;
    if (!ctx.demo && !b.email) refuser('Indiquez votre e-mail pour recevoir le code.', 'email');
    await base.transaction(async (tx) => {
      const id = await creerComptePro(tx, L, b.nom, b.telephone, b.motDePasse, 'Livreur', null, false, b.email);
      await tx.q('INSERT INTO livreurs (compte_id,moyen,urgence,versement) VALUES ($1,$2,$3,$4)', [id, b.moyen, b.urgence.trim(), b.versement]);
      await ecrireZones(tx, id, b.zones);
    });
    return envoyerCodeA(ctx, normaliserTelephone(b.telephone), 'pro_livreur');
  });

  async function moi(id: number) {
    const [l] = await base.q('SELECT c.nom, c.telephone, l.statut, l.message, l.moyen, l.versement, l.disponible, l.rayon_km AS rayon, l.debut, l.fin, l.jours, l.position_le AS "positionLe" FROM livreurs l JOIN comptes_pro c ON c.id=l.compte_id WHERE l.compte_id=$1', [id]);
    const zones = await base.q<{ commune: string }>('SELECT commune FROM livreur_zones WHERE livreur_id=$1 ORDER BY principale DESC, commune', [id]);
    const documents = await base.q<{ nature: string }>('SELECT nature FROM documents WHERE compte_id=$1', [id]);
    const [j] = await base.q(`SELECT count(*)::int AS livraisons, coalesce(sum(gain_livreur),0)::int AS gains FROM commandes c WHERE livreur_id=$1 AND statut='livree' AND EXISTS (SELECT 1 FROM evenements_commande e WHERE e.commande_id=c.id AND e.statut='livree' AND e.survenu_le >= $2)`, [id, debutJour(ctx.maintenant())]);
    const requis = ['À pied', 'Vélo'].includes(l.moyen) ? ['identite'] : NATURES;
    return { ...l, enService: enService(l, ctx.maintenant()), zones: zones.map((z) => z.commune), documents: requis.map((nature) => ({ nature, fourni: documents.some((d) => d.nature === nature) })), jour: j, ...(await solde(base, id)), plafond: await reglage(base, 'plafond_especes'),
      annonces: await base.q(`SELECT id, titre, message FROM annonces WHERE destinataires='Livreurs' AND (commune IS NULL OR commune = ANY($1)) AND cree_le > $2 ORDER BY id DESC LIMIT 1`, [zones.map((z) => z.commune), new Date(ctx.maintenant().getTime() - 3 * 86_400_000)]) };
  }
  app.get('/pro/livreur/moi', async (req) => moi((await exigerPro(ctx, req, L)).id));
  app.put<{ Body: { zones: string[] } }>('/pro/livreur/zones', corps({ zones: zonesSchema }), async (req) => { const c = await exigerPro(ctx, req, L); await base.transaction((tx) => ecrireZones(tx, c.id, req.body.zones)); return moi(c.id); });
  app.put<{ Body: { debut: number; fin: number; jours: number[]; rayon: number } }>('/pro/livreur/horaires', corps({ debut: { type: 'integer', minimum: 0, maximum: 1439 }, fin: { type: 'integer', minimum: 1, maximum: 1440 }, jours: { type: 'array', minItems: 1, maxItems: 7, uniqueItems: true, items: { type: 'integer', minimum: 0, maximum: 6 } }, rayon: { type: 'integer', minimum: 0, maximum: 50 } }), async (req) => {
    const c = await exigerPro(ctx, req, L), b = req.body;
    if (b.fin <= b.debut) refuser('L’heure de fin doit être après le début.', 'saisie');
    await base.q('UPDATE livreurs SET debut=$2, fin=$3, jours=$4, rayon_km=$5 WHERE compte_id=$1', [c.id, b.debut, b.fin, b.jours, b.rayon || null]);
    return moi(c.id);
  });
  /** Envoyée par l'application pendant que le livreur est disponible. Seule la dernière position est gardée. */
  app.post<{ Body: { latitude: number; longitude: number } }>('/pro/livreur/position', corps({ latitude: { type: 'number', minimum: -90, maximum: 90 }, longitude: { type: 'number', minimum: -180, maximum: 180 } }), async (req) => {
    const c = await exigerPro(ctx, req, L);
    await base.q('UPDATE livreurs SET latitude=$2, longitude=$3, position_le=$4 WHERE compte_id=$1 AND (disponible OR EXISTS (SELECT 1 FROM commandes WHERE livreur_id=$1 AND statut = ANY($5)))', [c.id, req.body.latitude, req.body.longitude, ctx.maintenant(), EN_COURS]);
    return { ok: true };
  });
  app.post<{ Body: { disponible: boolean } }>('/pro/livreur/disponible', corps({ disponible: { type: 'boolean' } }), async (req) => {
    const c = await exigerPro(ctx, req, L), [l] = await base.q(`UPDATE livreurs SET disponible=$2, latitude=CASE WHEN $2 THEN latitude END, longitude=CASE WHEN $2 THEN longitude END, position_le=CASE WHEN $2 THEN position_le END WHERE compte_id=$1 AND (statut='valide' OR NOT $2) RETURNING 1`, [c.id, req.body.disponible]);
    if (!l) refuser('Votre dossier doit d’abord être validé.', 'dossier', 403);
    return moi(c.id);
  });
  app.post<{ Params: { nature: string }; Body: { image: string } }>('/pro/livreur/documents/:nature', envoiImage, async (req) => {
    const c = await exigerPro(ctx, req, L);
    if (!NATURES.includes(req.params.nature)) refuser('Document inconnu.', 'saisie');
    await base.transaction(async (tx) => {
      const image = await enregistrerImage(tx, c, req.body.image, true), [ancien] = await tx.q('SELECT image_id FROM documents WHERE compte_id=$1 AND nature=$2', [c.id, req.params.nature]);
      await tx.q('INSERT INTO documents VALUES ($1,$2,$3) ON CONFLICT (compte_id, nature) DO UPDATE SET image_id=$3', [c.id, req.params.nature, image]);
      if (ancien) await tx.q('DELETE FROM images WHERE id=$1', [ancien.image_id]);
      await tx.q(`UPDATE livreurs SET statut='en_attente' WHERE compte_id=$1 AND statut='complement'`, [c.id]);
    });
    return moi(c.id);
  });

  const CHAMPS = `c.id, c.numero, c.statut, c.commune, c.total, c.moyen_paiement AS "moyenPaiement", c.arrivee_prevue AS "arriveePrevue", c.creneau, r.nom AS restaurant, r.adresse AS "adresseRestaurant", r.commune AS "communeRestaurant", r.illustration, r.latitude, r.longitude, (SELECT sum(quantite)::int FROM lignes_commande WHERE commande_id=c.id) AS articles`;
  /** Avant acceptation, ni le nom ni l'adresse du client ne sont envoyés. */
  async function disponibles(r: Requetes, id: number, seule?: number) {
    const [l] = await r.q('SELECT * FROM livreurs WHERE compte_id=$1', [id]);
    if (!l || !enService(l, ctx.maintenant())) return [];
    const recente = l.rayon_km && l.position_le && ctx.maintenant().getTime() - new Date(l.position_le).getTime() < 30 * 60_000;
    const { especes } = await solde(r, id), plafond = (await reglage(r, 'plafond_especes')) ?? 1e9;
    const lignes = await r.q(`SELECT ${CHAMPS}, c.restaurant_id, NOT EXISTS (SELECT 1 FROM livreur_zones z WHERE z.livreur_id=$1 AND z.commune=c.commune) AS renfort FROM commandes c JOIN restaurants r ON r.id=c.restaurant_id
      WHERE c.mode='livraison' AND c.livreur IS NULL AND c.statut IN ('en_preparation','prete') AND ($4::int IS NULL OR c.id=$4)
        AND EXISTS (SELECT 1 FROM livreurs l WHERE l.compte_id=$1 AND l.statut='valide' AND l.disponible)
        AND (EXISTS (SELECT 1 FROM livreur_zones z WHERE z.livreur_id=$1 AND z.commune=c.commune) OR EXISTS (SELECT 1 FROM zones_service s WHERE s.commune=c.commune AND s.renfort_jusqua > $2))
        AND NOT EXISTS (SELECT 1 FROM refus_mission f WHERE f.commande_id=c.id AND f.livreur_id=$1) AND NOT (c.moyen_paiement='Espèces' AND c.total > $3) ORDER BY c.id`, [id, ctx.maintenant(), plafond - especes, seule ?? null]);
    return Promise.all(lignes.map((m) => ({ ...m, distance: l.latitude != null ? km(l.latitude, l.longitude, m.latitude, m.longitude) : null }) as any).filter((m) => !recente || m.distance <= l.rayon_km).map(async ({ restaurant_id, ...m }) => ({ ...m, gain: await gain(r, { commune: m.commune, restaurant_id }) })));
  }
  const miennes = (id: number) => base.q(`SELECT ${CHAMPS}, c.gain_livreur AS gain, c.adresse, c.latitude AS "latitudeClient", c.longitude AS "longitudeClient", c.statut_paiement AS "statutPaiement", split_part(u.nom,' ',1) || ' ' || left(split_part(u.nom,' ',2),1) || '.' AS client,
      (SELECT json_agg(json_build_object('nom',l.nom,'options',l.options,'quantite',l.quantite) ORDER BY l.id) FROM lignes_commande l WHERE l.commande_id=c.id) AS lignes
    FROM commandes c JOIN restaurants r ON r.id=c.restaurant_id JOIN utilisateurs u ON u.id=c.utilisateur_id WHERE c.livreur_id=$1 AND c.statut = ANY($2) ORDER BY c.id`, [id, EN_COURS]);
  const missions = async (id: number) => { const m = await miennes(id); return { miennes: m, disponibles: m.length < MISSIONS_MAX ? await disponibles(base, id) : [] }; };
  app.get('/pro/livreur/missions', async (req) => missions((await exigerPro(ctx, req, L)).id));

  app.post<{ Params: { id: number } }>('/pro/livreur/missions/:id/accepter', avecId(), async (req) => {
    const compte = await exigerPro(ctx, req, L);
    await base.transaction(async (tx) => {
      const [c] = await tx.q('SELECT * FROM commandes WHERE id=$1 FOR UPDATE', [req.params.id]);
      if (!c || c.livreur || !(await disponibles(tx, compte.id, c.id)).length) refuser('Cette mission vient d’être prise ou n’est plus disponible.', 'prise', 409);
      await attribuer(tx, c, compte);
    });
    return missions(compte.id);
  });
  app.post<{ Params: { id: number } }>('/pro/livreur/missions/:id/refuser', avecId(), async (req) => {
    const compte = await exigerPro(ctx, req, L);
    await base.q('INSERT INTO refus_mission SELECT id, $2 FROM commandes WHERE id=$1 ON CONFLICT DO NOTHING', [req.params.id, compte.id]);
    return missions(compte.id);
  });
  async function agir(req: any, statuts: string[], action: (tx: Requetes, c: any, compte: any) => Promise<unknown>) {
    const compte = await exigerPro(ctx, req, L);
    await base.transaction(async (tx) => {
      const [c] = await tx.q('SELECT * FROM commandes WHERE id=$1 AND livreur_id=$2 FOR UPDATE', [req.params.id, compte.id]);
      if (!c) refuser('Mission introuvable.', 'introuvable', 404);
      if (!statuts.includes(c.statut)) refuser(c.statut === 'en_preparation' ? 'Le restaurant n’a pas encore terminé la commande.' : 'Cette mission a déjà changé d’étape.', 'etape', 409);
      await action(tx, c, compte);
    });
    return missions(compte.id);
  }
  app.post<{ Params: { id: number } }>('/pro/livreur/missions/:id/recuperer', avecId(), (req) => agir(req, ['prete'], async (tx, c, compte) => {
    await changerStatut(tx, c.id, 'recuperee', compte.nom, ctx.maintenant()); await changerStatut(tx, c.id, 'en_livraison', compte.nom, ctx.maintenant());
  }));
  app.post<{ Params: { id: number }; Body: { code?: string; image?: string; especesRecues: boolean } }>('/pro/livreur/missions/:id/livrer', { bodyLimit: 7_000_000, ...avecId({ code: { type: 'string', pattern: '^\\d{4}$' }, image: { type: 'string', maxLength: 6_900_000 }, especesRecues: { type: 'boolean' } }, ['especesRecues']) }, async (req) => {
    const compte = await exigerPro(ctx, req, L);
    if (!req.body.code) {
      if (!req.body.image) refuser('Entrez le code du client ou prenez une photo.', 'saisie');
      if (!(await reglage(base, 'preuve_photo'))) refuser('La preuve par photo n’est pas autorisée. Demandez le code au client.', 'preuve', 403);
      return agir(req, ['en_livraison'], async (tx, c) => {
        if (c.statut_paiement !== 'paye') refuser('Pour un paiement en espèces, le code du client est obligatoire.', 'preuve', 403);
        await tx.q(`UPDATE commandes SET preuve='photo', preuve_image=$2 WHERE id=$1`, [c.id, await enregistrerImage(tx, compte, req.body.image!, true)]);
        await terminer(tx, c, 'livree', compte.nom, ctx.maintenant());
      });
    }
    // L'essai est compté avant la comparaison : le code à 4 chiffres ne peut pas être deviné.
    const [e] = await base.q(`UPDATE commandes SET essais_code=essais_code+1 WHERE id=$1 AND livreur_id=$2 AND statut='en_livraison' RETURNING essais_code, code_remise, moyen_paiement`, [req.params.id, compte.id]);
    if (!e) refuser('Cette mission n’est pas en cours de livraison.', 'etape', 409);
    if (e.essais_code > 5) refuser('Trop d’essais. Contactez l’assistance Teranga Food.', 'code_bloque', 423);
    if (e.code_remise !== req.body.code) refuser('Code incorrect. Vérifiez avec le client.', 'code');
    if (e.moyen_paiement === 'Espèces' && !req.body.especesRecues) refuser('Confirmez les espèces reçues.', 'especes');
    return agir(req, ['en_livraison'], async (tx, c) => { await tx.q(`UPDATE commandes SET preuve='code' WHERE id=$1`, [c.id]); await terminer(tx, c, 'livree', compte.nom, ctx.maintenant()); });
  });
  app.post<{ Params: { id: number }; Body: { motif: string; detail?: string; image?: string } }>('/pro/livreur/missions/:id/echec', { bodyLimit: 7_000_000, ...avecId({ image: { type: 'string', maxLength: 6_900_000 }, ...{ motif: { enum: ['Client absent ou injoignable', 'Adresse introuvable', 'Client refuse la commande', 'Client ne peut pas payer', 'Accident ou panne'] }, detail: texte(0, 500) } }, ['motif']) }, (req) => agir(req, ['recuperee', 'en_livraison'], async (tx, c, compte) => {
    await tx.q(`UPDATE commandes SET motif=$2, statut_paiement=CASE statut_paiement WHEN 'a_encaisser' THEN 'annule' ELSE statut_paiement END WHERE id=$1`, [c.id, req.body.motif]);
    if (req.body.image) await tx.q('UPDATE commandes SET lieu_image=$2 WHERE id=$1', [c.id, await enregistrerImage(tx, compte, req.body.image, true)]);
    await changerStatut(tx, c.id, 'echec', compte.nom, ctx.maintenant());
    await tx.q(`INSERT INTO reclamations (utilisateur_id,commande_id,motif,message,auteur,cree_le) VALUES ($1,$2,$3,$4,'livreur',$5)`, [c.utilisateur_id, c.id, `Livraison impossible : ${req.body.motif.toLowerCase()}`, `Signalé par ${compte.nom}. ${req.body.detail ?? ''}`.trim(), ctx.maintenant()]);
  }));

  app.get('/pro/livreur/gains', async (req) => {
    const c = await exigerPro(ctx, req, L), t = debutJour(ctx.maintenant()), semaine = new Date(t.getTime() - 6 * 86_400_000);
    const jours = await base.q(`SELECT to_char(cree_le AT TIME ZONE 'UTC','YYYY-MM-DD') AS jour, sum(gain_livreur)::int AS gain FROM commandes WHERE livreur_id=$1 AND statut='livree' AND cree_le >= $2 GROUP BY 1`, [c.id, semaine]);
    return { ...(await solde(base, c.id)), plafond: await reglage(base, 'plafond_especes'),
      jours: Array.from({ length: 7 }, (_, i) => { const d = new Date(semaine.getTime() + i * 86_400_000).toISOString().slice(0, 10); return { jour: d, gain: jours.find((x) => x.jour === d)?.gain ?? 0 }; }),
      aRecevoir: (await base.q(`SELECT coalesce(sum(gain_livreur),0)::int AS n FROM commandes WHERE livreur_id=$1 AND statut='livree' AND versement_livreur_id IS NULL`, [c.id]))[0].n, versements: await base.q('SELECT id, montant, nombre, statut, cree_le AS "creeLe" FROM versements_livreurs WHERE livreur_id=$1 ORDER BY id DESC LIMIT 10', [c.id]),
      livraisons: await base.q(`SELECT c.numero, r.nom AS restaurant, c.total, c.moyen_paiement AS "moyenPaiement", c.gain_livreur AS gain, c.cree_le AS "creeLe" FROM commandes c JOIN restaurants r ON r.id=c.restaurant_id WHERE c.livreur_id=$1 AND c.statut='livree' ORDER BY c.cree_le DESC LIMIT 20`, [c.id]) };
  });
  app.post<{ Body: { montant: number; moyen: string } }>('/pro/livreur/reversements', corps({ montant: { type: 'integer', minimum: 100 }, moyen: { enum: ['Wave', 'Orange Money', 'Dépôt au bureau'] } }), async (req) => {
    const c = await exigerPro(ctx, req, L);
    await base.transaction(async (tx) => {
      await tx.q('SELECT compte_id FROM livreurs WHERE compte_id=$1 FOR UPDATE', [c.id]);
      const s = await solde(tx, c.id);
      if (req.body.montant > s.especes - s.declare) refuser('Ce montant dépasse les espèces à reverser.', 'montant');
      await tx.q('INSERT INTO reversements (livreur_id,montant,moyen,cree_le) VALUES ($1,$2,$3,$4)', [c.id, req.body.montant, req.body.moyen, ctx.maintenant()]);
    });
    return solde(base, c.id);
  });
}
