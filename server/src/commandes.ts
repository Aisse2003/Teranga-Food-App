import { randomInt } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { enregistrerImage } from './pro.ts';
import type { Requetes } from './db.ts';
import { exigerCompte, utilisateurCourant } from './comptes.ts';
import { demanderPaiement, RESTE_DU, surPaiement } from './paiements.ts';
import { accepteMaintenant, estOuvert, km, refuser, reglage, type Contexte } from './outils.ts';

export const MOYENS = ['Wave', 'Orange Money', 'Carte bancaire', 'Espèces'] as const;
/** Étapes où le restaurant peut encore proposer un autre plat. */
export const REMPLACABLE = ['en_attente', 'confirmee', 'en_preparation'];
export const FINIS = ['livree', 'remise', 'refusee', 'annulee', 'echec'];

interface Demande { restaurantId: number; mode: 'livraison' | 'retrait'; commune?: string; codePromo?: string; lignes: { platId: number; quantite: number; optionIds: number[]; remarque?: string }[]; }
const lignesSchema = { type: 'array', minItems: 1, maxItems: 30, items: { type: 'object', additionalProperties: false, required: ['platId', 'quantite', 'optionIds'], properties: { platId: { type: 'integer' }, quantite: { type: 'integer', minimum: 1, maximum: 50 }, optionIds: { type: 'array', maxItems: 20, uniqueItems: true, items: { type: 'integer' } }, remarque: { type: 'string', maxLength: 200 } } } };
const communs = { restaurantId: { type: 'integer' }, mode: { enum: ['livraison', 'retrait'] }, codePromo: { type: 'string', maxLength: 30 }, lignes: lignesSchema };

/** Le prix est toujours recalculé ici : celui affiché par l'application n'est jamais repris. */
async function chiffrer(r: Requetes, d: Demande, utilisateurId: number | null, quand: Date) {
  const [restaurant] = await r.q('SELECT * FROM restaurants WHERE id=$1 AND actif', [d.restaurantId]);
  if (!restaurant) return refuser('Restaurant introuvable.', 'introuvable', 404);
  if (!restaurant[d.mode]) refuser(`Ce restaurant ne propose pas : ${d.mode}.`, 'service');
  const plats = await r.q('SELECT * FROM plats WHERE restaurant_id=$1 AND NOT supprime', [d.restaurantId]);
  const options = await r.q('SELECT o.* FROM options o JOIN plats p ON p.id=o.plat_id WHERE p.restaurant_id=$1 ORDER BY o.id', [d.restaurantId]);
  const lignes = d.lignes.map((l) => {
    const plat = plats.find((p) => p.id === l.platId);
    if (!plat) return refuser('Un plat de votre panier n’existe plus.', 'plat');
    if (!plat.disponible) return refuser(`${plat.nom} n’est plus disponible.`, 'plat');
    if (!plat.jours.includes(quand.getUTCDay())) return refuser(`${plat.nom} n’est pas vendu ce jour-là.`, 'plat');
    const choix = options.filter((o) => o.plat_id === plat.id && l.optionIds.includes(o.id));
    if (choix.length !== l.optionIds.length) return refuser(`Une option de ${plat.nom} n’existe plus.`, 'plat');
    if (choix.filter((o) => o.groupe === 'portion').length > 1) return refuser('Choisissez une seule portion.', 'plat');
    const prixUnitaire: number = plat.prix + choix.reduce((s, o) => s + o.prix, 0);
    return { platId: plat.id as number, nom: plat.nom as string, illustration: plat.illustration as string, optionIds: l.optionIds, options: choix.map((o) => o.nom).join(', '), remarque: l.remarque?.trim() ?? '', prixUnitaire, quantite: l.quantite, total: prixUnitaire * l.quantite };
  });
  const sousTotal = lignes.reduce((s, l) => s + l.total, 0);

  let reduction = 0, codePromo: string | null = null, messagePromo: string | null = null;
  if (d.codePromo?.trim()) {
    const [promo] = await r.q('SELECT * FROM codes_promo WHERE code=$1 AND actif', [d.codePromo.trim().toUpperCase()]);
    const deja = promo?.premiere_commande && utilisateurId && (await r.q(`SELECT 1 FROM commandes WHERE utilisateur_id=$1 AND statut NOT IN ('refusee','annulee') LIMIT 1`, [utilisateurId])).length;
    if (!promo) messagePromo = 'Ce code n’existe pas.';
    else if (deja) messagePromo = 'Ce code est réservé à la première commande.';
    else { codePromo = promo.code; reduction = Math.round((sousTotal * promo.pourcentage) / 100); }
  }

  let frais = 0, delai = restaurant.preparation_min as number, empechement: string | null = null;
  if (d.mode === 'livraison') {
    const [service] = d.commune ? await r.q('SELECT suspendue FROM zones_service WHERE commune=$1', [d.commune]) : [];
    const [zone] = d.commune ? await r.q('SELECT * FROM zones_livraison WHERE restaurant_id=$1 AND commune=$2', [d.restaurantId, d.commune]) : [];
    if (!d.commune) empechement = 'Choisissez une adresse de livraison.';
    else if (service?.suspendue) empechement = `La livraison à ${d.commune} est suspendue pour le moment. Le retrait reste possible.`;
    else if (!zone) empechement = `${restaurant.nom} ne livre pas à ${d.commune}.`;
    else { frais = zone.frais; delai = zone.delai_max; if (sousTotal < zone.minimum) empechement = `Commande minimale de ${zone.minimum.toLocaleString('fr-FR')} F pour ${d.commune}.`; }
  }
  return { restaurant, lignes, sousTotal, reduction, codePromo, messagePromo, frais, total: sousTotal - reduction + frais, delai, empechement };
}

export async function changerStatut(r: Requetes, id: number, statut: string, auteur: string, quand: Date) {
  await r.q('UPDATE commandes SET statut=$2 WHERE id=$1', [id, statut]);
  await r.q('INSERT INTO evenements_commande (commande_id,statut,auteur,survenu_le) VALUES ($1,$2,$3,$4)', [id, statut, auteur, quand]);
}

/** Clôture réussie : le paiement est acquis et la commission est figée au taux du jour. */
export async function terminer(r: Requetes, c: { id: number; sous_total: number }, statut: 'livree' | 'remise', auteur: string, quand: Date) {
  await r.q(`UPDATE commandes SET statut_paiement='paye', commission=$2 WHERE id=$1`, [c.id, Math.round((c.sous_total * ((await reglage(r, 'commission_pourcent')) ?? 0)) / 100)]);
  await changerStatut(r, c.id, statut, auteur, quand);
}
/** Refus ou annulation : rembourse ce qui a été payé. */
export async function interrompre(r: Requetes, id: number, statut: 'refusee' | 'annulee', motif: string, auteur: string, quand: Date) {
  await r.q(`UPDATE commandes SET motif=$2, statut_paiement=CASE statut_paiement WHEN 'paye' THEN 'rembourse' ELSE 'annule' END WHERE id=$1`, [id, motif]);
  await changerStatut(r, id, statut, auteur, quand);
}

type Panier = Omit<Demande, 'commune'> & { cle: string; adresseId?: number; creneau?: string; moyenPaiement: string; totalAffiche: number };
/** Tout ce qu'il faut pour enregistrer la commande plus tard, au prix et à l'adresse vus par le client. */
async function preparer(tx: Requetes, compte: number, b: Panier, t: Date) {
  const [adresse] = b.mode === 'livraison' && b.adresseId ? await tx.q('SELECT * FROM adresses WHERE id=$1 AND utilisateur_id=$2', [b.adresseId, compte]) : [];
  const devis = await chiffrer(tx, { ...b, commune: adresse?.commune }, compte, b.creneau && !isNaN(Date.parse(b.creneau)) ? new Date(b.creneau) : t);
  if (devis.empechement) refuser(devis.empechement, 'livraison');
  if (b.codePromo && devis.messagePromo) refuser(devis.messagePromo, 'promo');
  if (devis.total !== b.totalAffiche) refuser(`Le total a changé : ${devis.total.toLocaleString('fr-FR')} F. Vérifiez votre panier.`, 'total', 409);
  const creneau = b.creneau ? new Date(b.creneau) : null;
  if (creneau && (isNaN(creneau.getTime()) || creneau.getTime() < t.getTime() + 30 * 60_000 || creneau.getTime() > t.getTime() + 2 * 86_400_000 || !(await estOuvert(tx, b.restaurantId, creneau)))) refuser('Ce créneau n’est plus disponible.', 'creneau');
  if (!creneau && !(await accepteMaintenant(tx, b.restaurantId, t))) refuser('Le restaurant est fermé. Choisissez un créneau.', 'ferme');
  const { restaurant: _, lignes, sousTotal, reduction, frais, total, codePromo, delai } = devis;
  return { cle: b.cle, restaurantId: b.restaurantId, mode: b.mode, moyenPaiement: b.moyenPaiement, adresse: adresse ? `${adresse.libelle}, ${adresse.commune}. ${adresse.repere}` : null, commune: adresse?.commune ?? null, latitude: adresse?.latitude ?? null, longitude: adresse?.longitude ?? null, creneau: creneau?.toISOString() ?? null, lignes, sousTotal, reduction, frais, total, codePromo, delai };
}
async function enregistrer(tx: Requetes, compte: number, p: Awaited<ReturnType<typeof preparer>>, statutPaiement: 'paye' | 'a_encaisser', t: Date) {
  const [c] = await tx.q<{ id: number }>(`INSERT INTO commandes (numero,cle,utilisateur_id,restaurant_id,mode,statut,adresse,commune,creneau,sous_total,reduction,frais_livraison,total,code_promo,moyen_paiement,statut_paiement,code_remise,arrivee_prevue,cree_le,latitude,longitude)
    VALUES ('TF-' || nextval('numero_commande'),$1,$2,$3,$4,'en_attente',$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19) RETURNING id`,
    [p.cle, compte, p.restaurantId, p.mode, p.adresse, p.commune, p.creneau, p.sousTotal, p.reduction, p.frais, p.total, p.codePromo, p.moyenPaiement, statutPaiement, String(randomInt(0, 10_000)).padStart(4, '0'), p.creneau ?? new Date(t.getTime() + p.delai * 60_000), t, p.latitude, p.longitude]);
  for (const l of p.lignes) await tx.q('INSERT INTO lignes_commande (commande_id,plat_id,nom,options,option_ids,remarque,prix_unitaire,quantite) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)', [c.id, l.platId, l.nom, l.options, l.optionIds, l.remarque, l.prixUnitaire, l.quantite]);
  await tx.q(`INSERT INTO evenements_commande (commande_id,statut,auteur,survenu_le) VALUES ($1,'en_attente','client',$2)`, [c.id, t]);
  return c.id;
}
/** L'argent est arrivé. On ne crée la commande que si le restaurant peut encore y répondre ; un simple retard en cuisine reste son choix. */
surPaiement('commande', async (tx, compte, p, t) => {
  if ((await tx.q('SELECT 1 FROM commandes WHERE utilisateur_id=$1 AND cle=$2', [compte, p.cle])).length) return 'Commande déjà payée';
  if (!(await tx.q('SELECT 1 FROM restaurants WHERE id=$1 AND actif', [p.restaurantId])).length) return 'Restaurant fermé entre-temps';
  if (p.creneau && new Date(p.creneau) <= t) return 'Créneau dépassé';
  if (p.codePromo && (await tx.q(`SELECT 1 FROM codes_promo WHERE code=$1 AND premiere_commande AND EXISTS (SELECT 1 FROM commandes WHERE utilisateur_id=$2 AND statut NOT IN ('refusee','annulee'))`, [p.codePromo, compte])).length) return 'Code promo de première commande déjà utilisé';
  return enregistrer(tx, compte, p, 'paye', t);
});

export function routesCommandes(app: FastifyInstance, ctx: Contexte) {
  const { base } = ctx;
  const idParam = { params: { type: 'object', properties: { id: { type: 'integer' } } } };

  app.post<{ Body: Demande }>('/devis', { schema: { body: { type: 'object', additionalProperties: false, required: ['restaurantId', 'mode', 'lignes'], properties: { ...communs, commune: { type: 'string', maxLength: 60 } } } } }, async (req) => {
    const { restaurant, ...devis } = await chiffrer(base, req.body, await utilisateurCourant(ctx, req), ctx.maintenant());
    return { ...devis, ouvert: await accepteMaintenant(base, restaurant.id, ctx.maintenant()) };
  });

  app.post<{ Body: Panier }>('/commandes', { schema: { body: { type: 'object', additionalProperties: false, required: ['cle', 'restaurantId', 'mode', 'lignes', 'moyenPaiement', 'totalAffiche'], properties: { ...communs, cle: { type: 'string', minLength: 8, maxLength: 64 }, adresseId: { type: 'integer' }, creneau: { type: 'string', maxLength: 40 }, moyenPaiement: { enum: MOYENS }, totalAffiche: { type: 'integer' } } } } }, async (req, rep) => {
    const compte = await exigerCompte(ctx, req), b = req.body, t = ctx.maintenant();
    // Payer d'abord : la commande est créée quand DEXPAY confirme. En démonstration, le paiement est simulé.
    if (!ctx.demo && b.moyenPaiement !== 'Espèces') {
      const [deja] = await base.q<{ id: number }>('SELECT id FROM commandes WHERE utilisateur_id=$1 AND cle=$2', [compte, b.cle]);
      if (deja) return lire(deja.id, compte);
      rep.code(202);
      return demanderPaiement(ctx, { utilisateurId: compte, nature: 'commande', cle: b.cle, objet: 'Commande Teranga Food', preparer: async (tx) => { const contenu = await preparer(tx, compte, b, t); return { contenu, montant: contenu.total, moyen: b.moyenPaiement }; } });
    }
    const id = await base.transaction(async (tx) => {
      // Verrou sur le compte : deux appuis simultanés ne créent qu'une commande et n'utilisent qu'une fois le code promo.
      await tx.q('SELECT id FROM utilisateurs WHERE id=$1 FOR UPDATE', [compte]);
      const [deja] = await tx.q<{ id: number }>('SELECT id FROM commandes WHERE utilisateur_id=$1 AND cle=$2', [compte, b.cle]);
      return deja?.id ?? enregistrer(tx, compte, await preparer(tx, compte, b, t), b.moyenPaiement === 'Espèces' ? 'a_encaisser' : 'paye', t);
    });
    rep.code(201);
    return lire(id, compte);
  });

  async function lire(id: number, compte: number) {
    const [c] = await base.q(`SELECT c.*, r.nom AS restaurant, r.illustration, r.latitude AS r_lat, r.longitude AS r_lng, r.adresse AS adresse_restaurant, a.commande_id IS NOT NULL AS avis_donne, l.latitude AS pos_lat, l.longitude AS pos_lng, l.position_le FROM commandes c JOIN restaurants r ON r.id=c.restaurant_id LEFT JOIN avis a ON a.commande_id=c.id LEFT JOIN livreurs l ON l.compte_id=c.livreur_id WHERE c.id=$1 AND c.utilisateur_id=$2`, [id, compte]);
    if (!c) return refuser('Commande introuvable.', 'introuvable', 404);
    const lignes = await base.q('SELECT plat_id AS "platId", nom, options, option_ids AS "optionIds", remarque, prix_unitaire AS "prixUnitaire", quantite FROM lignes_commande WHERE commande_id=$1 ORDER BY id', [id]);
    // Un remboursement est décidé tout de suite, mais versé à la main quand le paiement est réel.
    const [aRendre] = await base.q<{ n: number }>(`SELECT ${RESTE_DU} AS n FROM paiements p WHERE p.commande_id=$1`, [id]);
    const evenements = await base.q('SELECT statut, survenu_le AS "survenuLe" FROM evenements_commande WHERE commande_id=$1 ORDER BY id', [id]);
    const [remplacement] = FINIS.includes(c.statut) ? [] : await base.q(`SELECT r.id, r.ancien, r.nom, r.prix, l.prix_unitaire AS "ancienPrix", l.quantite, p.illustration FROM remplacements r JOIN lignes_commande l ON l.id=r.ligne_id JOIN plats p ON p.id=r.plat_id WHERE r.commande_id=$1 AND r.statut='propose'`, [id]);
    // La position du livreur n'est partagée que pendant la livraison, et seulement si elle est récente.
    const suivi = c.statut === 'en_livraison' && c.pos_lat != null && ctx.maintenant().getTime() - new Date(c.position_le).getTime() < 5 * 60_000 ? { latitude: c.pos_lat, longitude: c.pos_lng, le: c.position_le, distance: c.latitude != null ? km(c.pos_lat, c.pos_lng, c.latitude, c.longitude) : null } : null;
    return { ...resumer(c), remplacement: remplacement ?? null, suivi, latitude: c.latitude, longitude: c.longitude, latitudeRestaurant: c.r_lat, longitudeRestaurant: c.r_lng, preuve: c.preuve, remboursePartiel: c.rembourse_partiel, aRembourser: aRendre?.n ?? 0, adresse: c.adresse, adresseRestaurant: c.adresse_restaurant, creneau: c.creneau, sousTotal: c.sous_total, reduction: c.reduction, frais: c.frais_livraison, codePromo: c.code_promo, codeRemise: c.code_remise, livreur: c.livreur, arriveePrevue: c.arrivee_prevue, avisDonne: c.avis_donne, lignes, evenements };
  }
  const resumer = (c: any) => ({ id: c.id, numero: c.numero, restaurantId: c.restaurant_id, restaurant: c.restaurant, illustration: c.illustration, mode: c.mode, statut: c.statut, fini: FINIS.includes(c.statut), motif: c.motif, total: c.total, moyenPaiement: c.moyen_paiement, statutPaiement: c.statut_paiement, articles: c.articles, creeLe: c.cree_le });

  app.get('/commandes', async (req) => (await base.q(`SELECT c.*, r.nom AS restaurant, r.illustration, (SELECT sum(quantite)::int FROM lignes_commande WHERE commande_id=c.id) AS articles FROM commandes c JOIN restaurants r ON r.id=c.restaurant_id WHERE utilisateur_id=$1 ORDER BY c.id DESC LIMIT 100`, [await exigerCompte(ctx, req)])).map(resumer));
  app.get<{ Params: { id: number } }>('/commandes/:id', { schema: idParam }, async (req) => lire(req.params.id, await exigerCompte(ctx, req)));

  app.post<{ Params: { id: number } }>('/commandes/:id/annuler', { schema: idParam }, async (req) => {
    const compte = await exigerCompte(ctx, req);
    await base.transaction(async (tx) => {
      const [c] = await tx.q('SELECT * FROM commandes WHERE id=$1 AND utilisateur_id=$2 FOR UPDATE', [req.params.id, compte]);
      if (!c) refuser('Commande introuvable.', 'introuvable', 404);
      if (c.statut !== 'en_attente') refuser('Le restaurant a déjà répondu. Contactez l’assistance pour annuler.', 'trop_tard', 409);
      await interrompre(tx, c.id, 'annulee', 'Annulée par le client', 'client', ctx.maintenant());
    });
    return lire(req.params.id, compte);
  });

  app.post<{ Params: { id: number }; Body: { remplacementId: number; accepter: boolean } }>('/commandes/:id/remplacement', { schema: { ...idParam, body: { type: 'object', additionalProperties: false, required: ['remplacementId', 'accepter'], properties: { remplacementId: { type: 'integer' }, accepter: { type: 'boolean' } } } } }, async (req) => {
    const compte = await exigerCompte(ctx, req), { remplacementId, accepter } = req.body;
    await base.transaction(async (tx) => {
      const [c] = await tx.q('SELECT * FROM commandes WHERE id=$1 AND utilisateur_id=$2 FOR UPDATE', [req.params.id, compte]);
      if (!c) refuser('Commande introuvable.', 'introuvable', 404);
      const [p] = await tx.q(`SELECT * FROM remplacements WHERE id=$1 AND commande_id=$2 AND statut='propose'`, [remplacementId, c.id]);
      if (!p || !REMPLACABLE.includes(c.statut)) refuser('Cette proposition n’est plus valable.', 'etape', 409);
      await tx.q('UPDATE remplacements SET statut=$2 WHERE id=$1', [p.id, accepter ? 'accepte' : 'refuse']);
      // Le client ne paie jamais plus que le prix du plat commandé.
      if (accepter) await tx.q(`UPDATE lignes_commande SET plat_id=$2, nom=$3, options='', option_ids='{}', prix_unitaire=least(prix_unitaire,$4) WHERE id=$1`, [p.ligne_id, p.plat_id, p.nom, p.prix]);
      else {
        if ((await tx.q('SELECT id FROM lignes_commande WHERE commande_id=$1', [c.id])).length === 1) return interrompre(tx, c.id, 'annulee', `${p.ancien} épuisé, remplacement refusé`, 'client', ctx.maintenant());
        await tx.q('DELETE FROM lignes_commande WHERE id=$1', [p.ligne_id]);
      }
      const [{ s }] = await tx.q('SELECT sum(prix_unitaire*quantite)::int AS s FROM lignes_commande WHERE commande_id=$1', [c.id]), reduction = c.sous_total ? Math.round((s * c.reduction) / c.sous_total) : 0, total = s - reduction + c.frais_livraison;
      await tx.q(`UPDATE commandes SET sous_total=$2, reduction=$3, total=$4, rembourse_partiel=rembourse_partiel + CASE WHEN statut_paiement='paye' THEN total-$4 ELSE 0 END WHERE id=$1`, [c.id, s, reduction, total]);
    });
    return lire(req.params.id, compte);
  });

  app.post<{ Params: { id: number }; Body: { repas: number; service: number; commentaire?: string } }>('/commandes/:id/avis', { schema: { ...idParam, body: { type: 'object', additionalProperties: false, required: ['repas', 'service'], properties: { repas: { type: 'integer', minimum: 1, maximum: 5 }, service: { type: 'integer', minimum: 1, maximum: 5 }, commentaire: { type: 'string', maxLength: 500 } } } } }, async (req) => {
    const compte = await exigerCompte(ctx, req);
    await base.transaction(async (tx) => {
      const [c] = await tx.q('SELECT * FROM commandes WHERE id=$1 AND utilisateur_id=$2 FOR UPDATE', [req.params.id, compte]);
      if (!c) refuser('Commande introuvable.', 'introuvable', 404);
      if (!['livree', 'remise'].includes(c.statut)) refuser('Vous pourrez donner votre avis après la réception.', 'trop_tot', 409);
      if ((await tx.q('SELECT 1 FROM avis WHERE commande_id=$1', [c.id])).length) refuser('Vous avez déjà donné votre avis.', 'existe', 409);
      await tx.q('INSERT INTO avis (commande_id,restaurant_id,repas,service,commentaire) VALUES ($1,$2,$3,$4,$5)', [c.id, c.restaurant_id, req.body.repas, req.body.service, req.body.commentaire?.trim() ?? '']);
      await tx.q('UPDATE restaurants SET note_somme=note_somme+$2, note_nombre=note_nombre+1 WHERE id=$1', [c.restaurant_id, req.body.repas]);
    });
    return { ok: true };
  });

  app.get('/reclamations', async (req) => base.q(`SELECT r.id, r.motif, r.message, r.statut, r.decision, r.montant, r.cree_le AS "creeLe", c.numero FROM reclamations r LEFT JOIN commandes c ON c.id=r.commande_id WHERE r.utilisateur_id=$1 AND r.auteur='client' ORDER BY r.id DESC`, [await exigerCompte(ctx, req)]));
  app.post<{ Body: { commandeId?: number; motif: string; message: string; image?: string } }>('/reclamations', { bodyLimit: 7_000_000, schema: { body: { type: 'object', additionalProperties: false, required: ['motif', 'message'], properties: { commandeId: { type: 'integer' }, motif: { type: 'string', minLength: 3, maxLength: 80 }, message: { type: 'string', minLength: 5, maxLength: 1000 }, image: { type: 'string', maxLength: 6_900_000 } } } } }, async (req) => {
    const compte = await exigerCompte(ctx, req), { commandeId, motif, message } = req.body;
    if (commandeId && !(await base.q('SELECT 1 FROM commandes WHERE id=$1 AND utilisateur_id=$2', [commandeId, compte])).length) refuser('Commande introuvable.', 'introuvable', 404);
    return (await base.q('INSERT INTO reclamations (utilisateur_id,commande_id,motif,message,image_id) VALUES ($1,$2,$3,$4,$5) RETURNING id, statut', [compte, commandeId ?? null, motif, message.trim(), req.body.image ? await enregistrerImage(base, null, req.body.image, true) : null]))[0];
  });
}
