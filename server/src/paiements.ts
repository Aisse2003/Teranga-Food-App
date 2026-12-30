import { randomBytes } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { exigerCompte } from './comptes.ts';
import type { Requetes } from './db.ts';
import { MINIMUM } from './dexpay.ts';
import { refuser, type Contexte } from './outils.ts';

/** Une page de paiement reste ouverte ce temps. */
const DUREE = 20 * 60_000;
type Nature = 'commande' | 'reservation';
/** Crée la commande ou la réservation une fois l'argent reçu. Un texte en retour : rien n'est créé, et le client est à rembourser. */
type Creation = (tx: Requetes, utilisateurId: number, contenu: any, payeLe: Date) => Promise<number | string>;
const creations = {} as Record<Nature, Creation>;
export const surPaiement = (nature: Nature, creer: Creation) => { creations[nature] = creer; };

/** Ce qui est dû au client pour chaque paiement encaissé, remboursements déjà faits déduits. */
export const RESTE_DU = `(CASE WHEN p.commande_id IS NOT NULL THEN (SELECT c.rembourse_partiel + CASE WHEN c.statut_paiement='rembourse' THEN c.total ELSE (SELECT coalesce(sum(l.montant),0) FROM reclamations l WHERE l.commande_id=c.id AND l.clos_le IS NOT NULL) END FROM commandes c WHERE c.id=p.commande_id)
  WHEN p.reservation_id IS NOT NULL THEN (SELECT CASE WHEN v.statut_paiement='rembourse' THEN v.avance ELSE 0 END FROM reservations v WHERE v.id=p.reservation_id)
  ELSE p.montant END - (SELECT coalesce(sum(f.montant),0) FROM remboursements_faits f WHERE f.reference=p.reference))::int`;

/**
 * Ouvre une page de paiement. La commande n'existe pas encore : seul son contenu, déjà vérifié et chiffré, est gardé.
 * `preparer` s'exécute compte verrouillé : deux appuis simultanés n'ouvrent qu'un paiement.
 */
export async function demanderPaiement(ctx: Contexte, d: { utilisateurId: number; nature: Nature; cle: string; objet: string; preparer: (tx: Requetes) => Promise<{ contenu: object; montant: number; moyen: string }> }) {
  const dexpay = ctx.dexpay ?? refuser('Ce moyen de paiement n’est pas encore disponible.', 'paiement', 503), t = ctx.maintenant(), expireLe = new Date(t.getTime() + DUREE);
  const p = await ctx.base.transaction<{ reference: string; montant: number; adresse: string | null; neuf: boolean }>(async (tx) => {
    await tx.q('SELECT id FROM utilisateurs WHERE id=$1 FOR UPDATE', [d.utilisateurId]);
    const [deja] = await tx.q(`SELECT * FROM paiements WHERE utilisateur_id=$1 AND nature=$2 AND cle=$3 AND (statut='paye' OR (statut='en_attente' AND expire_le > $4)) ORDER BY cree_le DESC LIMIT 1`, [d.utilisateurId, d.nature, d.cle, t]);
    if (deja) return { reference: deja.reference, montant: deja.montant, adresse: deja.adresse, neuf: false };
    const { contenu, montant, moyen } = await d.preparer(tx);
    if (montant < MINIMUM) refuser(`Le paiement en ligne commence à ${MINIMUM} F.`, 'paiement');
    const reference = `TF-${randomBytes(9).toString('hex').toUpperCase()}`;
    await tx.q(`INSERT INTO paiements (reference,utilisateur_id,nature,cle,montant,moyen,contenu,statut,expire_le,cree_le) VALUES ($1,$2,$3,$4,$5,$6,$7,'en_attente',$8,$9)`, [reference, d.utilisateurId, d.nature, d.cle, montant, moyen, JSON.stringify(contenu), expireLe, t]);
    return { reference, montant, adresse: null, neuf: true };
  });
  if (p.neuf) {
    // Hors transaction : un prestataire lent ne doit rien bloquer.
    try { p.adresse = await dexpay.ouvrir({ reference: p.reference, objet: d.objet, montant: p.montant, expireLe }); }
    catch (e) { await ctx.base.q(`UPDATE paiements SET statut='echoue' WHERE reference=$1 AND statut='en_attente'`, [p.reference]); throw e; }
    await ctx.base.q('UPDATE paiements SET adresse=$2 WHERE reference=$1', [p.reference, p.adresse]);
  }
  return { paiement: { reference: p.reference, adresse: p.adresse, montant: p.montant } };
}

/** Met un paiement en accord avec ce que dit DEXPAY. Répétable sans risque : la commande n'est créée qu'une fois. */
async function verifier(ctx: Contexte, reference: string) {
  const { base } = ctx, [p] = await base.q('SELECT * FROM paiements WHERE reference=$1', [reference]);
  if (!p || p.statut === 'paye' || !ctx.dexpay) return;
  const session = await ctx.dexpay.lire(reference), t = ctx.maintenant();
  if (session) {
    const ecart = ctx.dexpay.ecart(session, { reference, montant: p.montant });
    if (ecart) { console.error(`Paiement ${reference} non attribué : ${ecart}`); return; }
    if (['completed', 'refund_pending', 'refunded', 'partially_refunded'].includes(session.status)) return base.transaction(async (tx) => {
      const [u] = await tx.q('SELECT suspendu, supprime FROM utilisateurs WHERE id=$1 FOR UPDATE', [p.utilisateur_id]);
      const [encore] = await tx.q(`UPDATE paiements SET statut='paye', paye_le=$2 WHERE reference=$1 AND statut <> 'paye' RETURNING reference`, [reference, t]);
      if (!encore) return;
      const suite = u.suspendu || u.supprime ? 'Compte client fermé' : t.getTime() > new Date(p.expire_le).getTime() + DUREE ? 'Paiement reçu trop tard' : await creations[p.nature as Nature](tx, p.utilisateur_id, p.contenu, t);
      if (typeof suite === 'string') await tx.q('UPDATE paiements SET motif=$2 WHERE reference=$1', [reference, suite]);
      else await tx.q(`UPDATE paiements SET ${p.nature === 'commande' ? 'commande_id' : 'reservation_id'}=$2 WHERE reference=$1`, [reference, suite]);
    });
  }
  if (p.statut === 'en_attente' && (new Date(p.expire_le) < t || (session && ['failed', 'cancelled'].includes(session.status)))) await base.q(`UPDATE paiements SET statut='echoue' WHERE reference=$1 AND statut='en_attente'`, [reference]);
}

/** Rattrape les notifications perdues. Un paiement abandonné est relu un moment : il a pu être validé à la dernière seconde. */
export async function verifierPaiements(ctx: Contexte) {
  if (!ctx.dexpay) return;
  const ouverts = await ctx.base.q(`SELECT reference FROM paiements WHERE statut='en_attente' OR (statut='echoue' AND expire_le > $1) ORDER BY cree_le LIMIT 100`, [new Date(ctx.maintenant().getTime() - DUREE)]);
  for (let i = 0; i < ouverts.length; i += 10) await Promise.all(ouverts.slice(i, i + 10).map(({ reference }) => verifier(ctx, reference).catch((e) => console.error(`Paiement ${reference} non vérifié : ${e.message}`))));
}

export function routesPaiements(app: FastifyInstance, ctx: Contexte) {
  const { base } = ctx;
  app.get<{ Params: { reference: string } }>('/paiements/:reference', async (req) => {
    const compte = await exigerCompte(ctx, req), { reference } = req.params;
    const lire = async () => (await base.q(`SELECT p.reference, p.nature, p.montant, p.moyen, p.statut, p.adresse, p.motif, p.commande_id AS "commandeId", p.reservation_id AS "reservationId" FROM paiements p WHERE p.reference=$1 AND p.utilisateur_id=$2`, [reference, compte]))[0];
    const p = await lire();
    if (!p) return refuser('Paiement introuvable.', 'introuvable', 404);
    if (p.statut !== 'en_attente') return p;
    await verifier(ctx, reference).catch(() => {}); // Le dernier statut connu reste affiché si DEXPAY ne répond pas.
    return lire();
  });
  // Notification de DEXPAY. La signature porte sur le corps exact : il est lu tel quel, seulement pour cette adresse.
  app.register(async (brut) => {
    brut.removeContentTypeParser('application/json');
    brut.addContentTypeParser('application/json', { parseAs: 'buffer' }, (_req, corps, fini) => fini(null, corps));
    brut.post<{ Body: Buffer }>('/paiements/dexpay', { config: { rateLimit: false } }, async (req) => {
      if (!ctx.dexpay) refuser('Notifications de paiement non configurées.', 'paiement', 503);
      if (!Buffer.isBuffer(req.body) || !ctx.dexpay!.signe(req.body, req.headers['x-webhook-signature'])) refuser('Signature invalide.', 'signature', 401);
      let m: any = null;
      try { m = JSON.parse(req.body.toString('utf8')); } catch { /* signée mais illisible : rien à relire */ }
      const reference = m?.reference ?? m?.data?.reference;
      if (typeof reference === 'string') await verifier(ctx, reference);
      return { recu: true };
    });
  });
}
