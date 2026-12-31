import type { FastifyInstance } from 'fastify';
import type { Requetes } from './db.ts';
import { exigerCompte } from './comptes.ts';
import { MOYENS } from './commandes.ts';
import { demanderPaiement, RESTE_DU, surPaiement } from './paiements.ts';
import { estOuvert, refuser, reglage, type Contexte } from './outils.ts';

export const ESPACES = ['Salle', 'Terrasse', 'Familial', 'VIP'];

export const estBloque = async (r: Requetes, restaurantId: number, quand: Date) => (await r.q('SELECT 1 FROM blocages WHERE restaurant_id=$1 AND debut <= $2 AND fin > $2 LIMIT 1', [restaurantId, quand])).length > 0;

interface Table { cle: string; restaurantId: number; quand: string; personnes: number; espace: string; demande: string; avance: number; moyen: string | null }
async function enregistrer(r: Requetes, compte: number, x: Table, t: Date) {
  await r.q(`INSERT INTO reservations (numero,cle,utilisateur_id,restaurant_id,prevue_le,personnes,espace,demande,avance,moyen_paiement,statut,statut_paiement,cree_le)
    VALUES ('R-' || nextval('numero_reservation'),$1,$2,$3,$4,$5,$6,$7,$8,$9,'demandee',$10,$11) ON CONFLICT (utilisateur_id, cle) DO NOTHING`,
    [x.cle, compte, x.restaurantId, x.quand, x.personnes, x.espace, x.demande, x.avance, x.moyen, x.avance ? 'paye' : 'sans_avance', t]);
  return (await r.q<{ id: number }>('SELECT id FROM reservations WHERE utilisateur_id=$1 AND cle=$2', [compte, x.cle]))[0].id;
}
surPaiement('reservation', async (tx, compte, x: Table, t) => {
  if ((await tx.q('SELECT 1 FROM reservations WHERE utilisateur_id=$1 AND cle=$2', [compte, x.cle])).length) return 'Avance déjà payée';
  if (!(await tx.q('SELECT 1 FROM restaurants WHERE id=$1 AND actif AND reservation', [x.restaurantId])).length) return 'Restaurant fermé entre-temps';
  if (new Date(x.quand) <= t) return 'Créneau dépassé';
  return enregistrer(tx, compte, x, t);
});

export function routesReservations(app: FastifyInstance, ctx: Contexte) {
  const { base } = ctx;
  const SELECTION = `SELECT v.id, v.numero, v.restaurant_id AS "restaurantId", r.nom AS restaurant, r.illustration, r.adresse, r.latitude, r.longitude, v.prevue_le AS "prevueLe", v.personnes, v.espace, v.demande, v.avance, v.moyen_paiement AS "moyenPaiement", v.statut, v.proposition, v.statut_paiement AS "statutPaiement" FROM reservations v JOIN restaurants r ON r.id=v.restaurant_id WHERE v.utilisateur_id=$1`;
  const idParam = { params: { type: 'object', properties: { id: { type: 'integer' } } } };
  const lire = async (id: number, compte: number) => {
    const [v] = await base.q(`${SELECTION} AND v.id=$2`, [compte, id]);
    if (!v) return refuser('Réservation introuvable.', 'introuvable', 404);
    const [aRendre] = await base.q<{ n: number }>(`SELECT ${RESTE_DU} AS n FROM paiements p WHERE p.reservation_id=$1`, [id]);
    return { ...v, aRembourser: aRendre?.n ?? 0, annulationHeures: await reglage(base, 'annulation_reservation_heures') };
  };
  app.get('/reservations', async (req) => base.q(`${SELECTION} ORDER BY v.prevue_le DESC LIMIT 100`, [await exigerCompte(ctx, req)]));
  app.get<{ Params: { id: number } }>('/reservations/:id', { schema: idParam }, async (req) => lire(req.params.id, await exigerCompte(ctx, req)));

  app.post<{ Body: { cle: string; restaurantId: number; prevueLe: string; personnes: number; espace: string; demande?: string; moyenPaiement?: string } }>('/reservations', { schema: { body: { type: 'object', additionalProperties: false, required: ['cle', 'restaurantId', 'prevueLe', 'personnes', 'espace'], properties: {
    cle: { type: 'string', minLength: 8, maxLength: 64 }, restaurantId: { type: 'integer' }, prevueLe: { type: 'string', maxLength: 40 }, personnes: { type: 'integer', minimum: 1, maximum: 30 }, espace: { enum: ESPACES }, demande: { type: 'string', maxLength: 300 }, moyenPaiement: { enum: MOYENS.filter((m) => m !== 'Espèces') } } } } }, async (req, rep) => {
    const compte = await exigerCompte(ctx, req), b = req.body, t = ctx.maintenant(), quand = new Date(b.prevueLe);
    const [r] = await base.q('SELECT * FROM restaurants WHERE id=$1 AND actif', [b.restaurantId]);
    if (!r) refuser('Restaurant introuvable.', 'introuvable', 404);
    if (!r.reservation) refuser('Ce restaurant ne prend pas de réservation.', 'service');
    if (isNaN(quand.getTime()) || quand.getTime() < t.getTime() + 30 * 60_000 || quand.getTime() > t.getTime() + 60 * 86_400_000 || !(await estOuvert(base, r.id, quand)) || (await estBloque(base, r.id, quand))) refuser('Ce créneau n’est pas disponible.', 'creneau');
    if (r.avance_reservation && !b.moyenPaiement) refuser('Choisissez un moyen de paiement pour l’avance.', 'paiement');
    const table: Table = { cle: b.cle, restaurantId: r.id, quand: quand.toISOString(), personnes: b.personnes, espace: b.espace, demande: b.demande?.trim() ?? '', avance: r.avance_reservation, moyen: r.avance_reservation ? b.moyenPaiement! : null };
    // Avec une avance réelle, la demande part au restaurant quand DEXPAY confirme le paiement.
    if (table.avance && !ctx.demo) {
      const [deja] = await base.q<{ id: number }>('SELECT id FROM reservations WHERE utilisateur_id=$1 AND cle=$2', [compte, b.cle]);
      if (deja) return lire(deja.id, compte);
      rep.code(202);
      return demanderPaiement(ctx, { utilisateurId: compte, nature: 'reservation', cle: b.cle, objet: `Avance de réservation, ${r.nom}`, preparer: async () => ({ contenu: table, montant: table.avance, moyen: table.moyen! }) });
    }
    rep.code(201);
    return lire(await enregistrer(base, compte, table, t), compte);
  });

  app.post<{ Params: { id: number } }>('/reservations/:id/annuler', { schema: idParam }, async (req) => {
    const compte = await exigerCompte(ctx, req), heures = (await reglage(base, 'annulation_reservation_heures')) ?? 0;
    await base.transaction(async (tx) => {
      const [v] = await tx.q('SELECT * FROM reservations WHERE id=$1 AND utilisateur_id=$2 FOR UPDATE', [req.params.id, compte]);
      if (!v) refuser('Réservation introuvable.', 'introuvable', 404);
      const reste = new Date(v.prevue_le).getTime() - ctx.maintenant().getTime();
      if (!['demandee', 'proposee', 'confirmee'].includes(v.statut) || reste < 0) refuser('Cette réservation ne peut plus être annulée.', 'trop_tard', 409);
      const rembourse = v.statut !== 'confirmee' || reste >= heures * 3_600_000;
      await tx.q(`UPDATE reservations SET statut='annulee', statut_paiement=CASE WHEN statut_paiement='paye' AND $2 THEN 'rembourse' WHEN statut_paiement='paye' THEN 'avance_perdue' ELSE statut_paiement END WHERE id=$1`, [v.id, rembourse]);
    });
    return lire(req.params.id, compte);
  });

  /** Le restaurant a proposé un autre horaire : accepter confirme la table. */
  app.post<{ Params: { id: number } }>('/reservations/:id/accepter', { schema: idParam }, async (req) => {
    const compte = await exigerCompte(ctx, req), [v] = await base.q(`UPDATE reservations SET statut='confirmee', prevue_le=proposition, proposition=NULL WHERE id=$1 AND utilisateur_id=$2 AND statut='proposee' AND proposition > $3 RETURNING id`, [req.params.id, compte, ctx.maintenant()]);
    if (!v) refuser('Cette proposition n’est plus valable.', 'etape', 409);
    return lire(req.params.id, compte);
  });
}
