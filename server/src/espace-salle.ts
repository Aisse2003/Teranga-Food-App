import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { Requetes } from './db.ts';
import { avecId, corps, exigerPro, noter, texte } from './pro.ts';
import { ESPACES, estBloque } from './reservations.ts';
import { debutJour, estOuvert, normaliserTelephone, refuser, type Contexte } from './outils.ts';

const R = 'restaurant' as const, DUREE = 2 * 3_600_000, DATE = { type: 'string', minLength: 10, maxLength: 40 } as const;
const lireDate = (s: string) => { const d = new Date(s); if (isNaN(d.getTime())) refuser('Date invalide.', 'saisie'); return d; };

/** Réservations, tables et créneaux bloqués. */
export function routesSalle(app: FastifyInstance, ctx: Contexte) {
  const { base } = ctx;
  const reservations = (id: number) => base.q(`SELECT v.id, v.numero, v.prevue_le AS "prevueLe", v.proposition, v.personnes, v.espace, v.demande, v.avance, v.statut, v.table_id AS "tableId", t.nom AS table, v.telephone_client AS telephone, v.utilisateur_id IS NULL AS manuelle, coalesce(v.client, split_part(u.nom,' ',1) || ' ' || left(split_part(u.nom,' ',2),1) || '.') AS client
    FROM reservations v LEFT JOIN utilisateurs u ON u.id=v.utilisateur_id LEFT JOIN tables_salle t ON t.id=v.table_id WHERE v.restaurant_id=$1 AND v.prevue_le >= $2 ORDER BY v.prevue_le`, [id, debutJour(ctx.maintenant())]);
  const salle = async (id: number) => ({ tables: await base.q('SELECT id, nom, places, espace FROM tables_salle WHERE restaurant_id=$1 ORDER BY espace, nom', [id]), blocages: await base.q('SELECT id, debut, fin, motif FROM blocages WHERE restaurant_id=$1 AND fin > $2 ORDER BY debut', [id, ctx.maintenant()]) });
  app.get('/pro/restaurant/reservations', async (req) => reservations((await exigerPro(ctx, req, R)).restaurant_id));
  app.get('/pro/restaurant/salle', async (req) => salle((await exigerPro(ctx, req, R)).restaurant_id));

  /** Une table reste prise deux heures. Le verrou évite deux attributions simultanées. */
  async function verifierTable(tx: Requetes, resto: number, tableId: number, personnes: number, quand: Date, saufId = 0) {
    const [t] = await tx.q('SELECT * FROM tables_salle WHERE id=$1 AND restaurant_id=$2 FOR UPDATE', [tableId, resto]);
    if (!t) refuser('Table introuvable.', 'introuvable', 404);
    if (t.places < personnes) refuser(`${t.nom} n’a que ${t.places} places.`, 'table');
    if ((await tx.q(`SELECT 1 FROM reservations WHERE table_id=$1 AND id<>$2 AND statut IN ('confirmee','honoree') AND prevue_le > $3 AND prevue_le < $4`, [tableId, saufId, new Date(quand.getTime() - DUREE), new Date(quand.getTime() + DUREE)])).length) refuser(`${t.nom} est déjà prise à cette heure.`, 'table', 409);
  }
  async function verifierMoment(id: number, quand: Date) {
    if (quand <= ctx.maintenant()) refuser('Choisissez une heure à venir.', 'creneau');
    if (!(await estOuvert(base, id, quand))) refuser('Le restaurant est fermé à cette heure.', 'creneau');
    if (await estBloque(base, id, quand)) refuser('Ce créneau est bloqué.', 'creneau');
  }
  app.post<{ Body: any }>('/pro/restaurant/reservations', corps({ client: texte(2, 80), telephone: texte(0, 25), prevueLe: DATE, personnes: { type: 'integer', minimum: 1, maximum: 100 }, espace: { enum: ESPACES }, demande: texte(0, 300), tableId: { type: 'integer' } }, ['client', 'telephone', 'prevueLe', 'personnes', 'espace', 'demande']), async (req) => {
    const c = await exigerPro(ctx, req, R, 'reservations'), b = req.body as any, quand = lireDate(b.prevueLe), tel = b.telephone.trim() ? normaliserTelephone(b.telephone) : null;
    await verifierMoment(c.restaurant_id, quand);
    await base.transaction(async (tx) => {
      if (b.tableId) await verifierTable(tx, c.restaurant_id, b.tableId, b.personnes, quand);
      const [v] = await tx.q(`INSERT INTO reservations (numero,cle,restaurant_id,prevue_le,personnes,espace,demande,avance,statut,statut_paiement,cree_le,client,telephone_client,table_id) VALUES ('R-' || nextval('numero_reservation'),$1,$2,$3,$4,$5,$6,0,'confirmee','sans_avance',$7,$8,$9,$10) RETURNING numero`,
        [randomUUID(), c.restaurant_id, quand, b.personnes, b.espace, b.demande.trim(), ctx.maintenant(), b.client.trim(), tel, b.tableId ?? null]);
      await noter(tx, ctx, c, 'A ajouté une réservation', v.numero);
    });
    return reservations(c.restaurant_id);
  });
  const DEPUIS: Record<string, string[]> = { confirmee: ['demandee'], refusee: ['demandee', 'proposee'], proposee: ['demandee'], annulee: ['confirmee'], honoree: ['confirmee', 'absente'], absente: ['confirmee', 'honoree'] };
  const ACTIONS: Record<string, string> = { confirmee: 'A confirmé la réservation', refusee: 'A refusé la réservation', proposee: 'A proposé un autre horaire', annulee: 'A annulé la réservation', honoree: 'A noté l’arrivée', absente: 'A noté l’absence' };
  app.post<{ Params: { id: number }; Body: { statut: string; proposition?: string; tableId?: number } }>('/pro/restaurant/reservations/:id', avecId({ statut: { enum: Object.keys(DEPUIS) }, proposition: DATE, tableId: { type: 'integer' } }, ['statut']), async (req) => {
    const c = await exigerPro(ctx, req, R, 'reservations'), { statut: s, proposition, tableId } = req.body, autre = s === 'proposee' ? lireDate(proposition ?? '') : null;
    if (autre) await verifierMoment(c.restaurant_id, autre);
    await base.transaction(async (tx) => {
      const [v] = await tx.q('SELECT * FROM reservations WHERE id=$1 AND restaurant_id=$2 FOR UPDATE', [req.params.id, c.restaurant_id]);
      if (!v) refuser('Réservation introuvable.', 'introuvable', 404);
      if (!DEPUIS[s].includes(v.statut)) refuser('Cette réservation a déjà changé.', 'etape', 409);
      if (s === 'annulee' && v.versement_id) refuser('L’avance de cette réservation vous a déjà été versée.', 'verse', 409);
      if (['honoree', 'absente'].includes(s) && new Date(v.prevue_le).getTime() >= debutJour(ctx.maintenant()).getTime() + 86_400_000) refuser('Vous pourrez noter l’arrivée le jour prévu.', 'trop_tot', 409);
      if (tableId && s === 'confirmee') await verifierTable(tx, c.restaurant_id, tableId, v.personnes, new Date(v.prevue_le), v.id);
      await tx.q(`UPDATE reservations SET statut=$2, proposition=$3, table_id=coalesce($4, table_id), statut_paiement=CASE WHEN $5 AND statut_paiement='paye' THEN 'rembourse' ELSE statut_paiement END WHERE id=$1`, [v.id, s, autre, s === 'confirmee' ? tableId ?? null : null, ['refusee', 'annulee'].includes(s)]);
      await noter(tx, ctx, c, ACTIONS[s], v.numero);
    });
    return reservations(c.restaurant_id);
  });
  app.post<{ Params: { id: number }; Body: { tableId: number } }>('/pro/restaurant/reservations/:id/table', avecId({ tableId: { type: 'integer' } }), async (req) => {
    const c = await exigerPro(ctx, req, R, 'reservations');
    await base.transaction(async (tx) => {
      const [v] = await tx.q(`SELECT * FROM reservations WHERE id=$1 AND restaurant_id=$2 AND statut='confirmee' FOR UPDATE`, [req.params.id, c.restaurant_id]);
      if (!v) refuser('Réservation introuvable.', 'introuvable', 404);
      if (req.body.tableId) await verifierTable(tx, c.restaurant_id, req.body.tableId, v.personnes, new Date(v.prevue_le), v.id);
      await tx.q('UPDATE reservations SET table_id=$2 WHERE id=$1', [v.id, req.body.tableId || null]);
    });
    return reservations(c.restaurant_id);
  });

  app.post<{ Body: any }>('/pro/restaurant/tables', corps({ nom: texte(1, 30), places: { type: 'integer', minimum: 1, maximum: 100 }, espace: { enum: ESPACES } }), async (req) => {
    const c = await exigerPro(ctx, req, R, 'reservations'), b = req.body as any;
    if (!(await base.q('INSERT INTO tables_salle (restaurant_id,nom,places,espace) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING id', [c.restaurant_id, b.nom.trim(), b.places, b.espace])).length) refuser('Une table porte déjà ce nom.', 'existe', 409);
    return salle(c.restaurant_id);
  });
  app.delete<{ Params: { id: number } }>('/pro/restaurant/tables/:id', avecId(), async (req) => { const c = await exigerPro(ctx, req, R, 'reservations'); await base.q('DELETE FROM tables_salle WHERE id=$1 AND restaurant_id=$2', [req.params.id, c.restaurant_id]); return salle(c.restaurant_id); });
  app.post<{ Body: { debut: string; fin: string; motif: string } }>('/pro/restaurant/blocages', corps({ debut: DATE, fin: DATE, motif: texte(0, 120) }), async (req) => {
    const c = await exigerPro(ctx, req, R, 'reservations'), debut = lireDate(req.body.debut), fin = lireDate(req.body.fin);
    if (fin <= debut || fin <= ctx.maintenant()) refuser('L’heure de fin doit être après le début.', 'saisie');
    await base.q('INSERT INTO blocages (restaurant_id,debut,fin,motif) VALUES ($1,$2,$3,$4)', [c.restaurant_id, debut, fin, req.body.motif.trim()]);
    await noter(base, ctx, c, 'A bloqué un créneau de réservation', req.body.motif);
    return salle(c.restaurant_id);
  });
  app.delete<{ Params: { id: number } }>('/pro/restaurant/blocages/:id', avecId(), async (req) => { const c = await exigerPro(ctx, req, R, 'reservations'); await base.q('DELETE FROM blocages WHERE id=$1 AND restaurant_id=$2', [req.params.id, c.restaurant_id]); return salle(c.restaurant_id); });
}
