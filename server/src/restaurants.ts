import type { FastifyInstance } from 'fastify';
import { exigerCompte, utilisateurCourant } from './comptes.ts';
import { ENTRE_CUISINES } from './contenus.ts';
import { CENTRES, communesDe, placeDe, REGIONS, VILLES } from './lieux.ts';
import { accepteMaintenant, horaireDuJour, km, minutes, refuser, type Contexte } from './outils.ts';

const heure = (m: number) => `${Math.floor(m / 60) % 24} h${m % 60 ? ` ${String(m % 60).padStart(2, '0')}` : ''}`;
const sansAccent = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const idParam = { schema: { params: { type: 'object', properties: { id: { type: 'integer' } } } } };

export function routesRestaurants(app: FastifyInstance, ctx: Contexte) {
  const { base } = ctx;
  app.get<{ Querystring: { commune?: string } }>('/annonces', { schema: { querystring: { type: 'object', properties: { commune: { type: 'string', maxLength: 60 } } } } }, async (req) =>
    base.q(`SELECT id, titre, message FROM annonces WHERE destinataires='Clients' AND (commune IS NULL OR commune=$1) AND cree_le > $2 ORDER BY id DESC LIMIT 1`, [req.query.commune ?? null, new Date(ctx.maintenant().getTime() - 3 * 86_400_000)]));
  app.get('/lieux', async (_req, rep) => rep.header('Cache-Control', 'public, max-age=3600').send({ regions: REGIONS, villes: Object.keys(VILLES), centres: CENTRES }));
  /** Communes où au moins un restaurant livre. */
  app.get('/communes', async () => (await base.q<{ commune: string }>('SELECT DISTINCT commune FROM zones_livraison ORDER BY commune')).map((x) => x.commune));

  app.get<{ Querystring: { q?: string; tri?: string; commune?: string; service?: string; ouvert?: boolean; favoris?: boolean; cuisine?: string; region?: string; departement?: string; ville?: string; lat?: number; lng?: number } }>('/restaurants', { schema: { querystring: { type: 'object', properties: {
    q: { type: 'string', maxLength: 80 }, tri: { enum: ['distance', 'note', 'prix', 'delai'] }, commune: { type: 'string', maxLength: 60 }, service: { enum: ['livraison', 'retrait', 'reservation'] },
    ouvert: { type: 'boolean' }, favoris: { type: 'boolean' }, cuisine: { type: 'string', maxLength: 60 }, region: { type: 'string', maxLength: 60 }, departement: { type: 'string', maxLength: 60 }, ville: { type: 'string', maxLength: 60 }, lat: { type: 'number' }, lng: { type: 'number' } } } } }, async (req) => {
    const { q, tri = 'distance', commune, service, ouvert, favoris, cuisine, region, departement, ville, lat, lng } = req.query, id = await utilisateurCourant(ctx, req);
    const lignes = await base.q(`SELECT r.*, z.frais, z.delai_min, z.delai_max, z.minimum, f.restaurant_id IS NOT NULL AS favori,
        (SELECT min(prix) FROM plats WHERE restaurant_id=r.id AND NOT supprime AND categorie='Plats') AS prix_min, (SELECT string_agg(nom, ' ') FROM plats WHERE restaurant_id=r.id AND NOT supprime) AS noms
      FROM restaurants r LEFT JOIN zones_livraison z ON z.restaurant_id=r.id AND z.commune=$1 LEFT JOIN favoris f ON f.restaurant_id=r.id AND f.utilisateur_id=$2 WHERE r.actif`, [commune ?? null, id]);
    const ici = (c: string) => (!region || placeDe(c)?.region === region) && (!departement || placeDe(c)?.departement === departement) && (!ville || communesDe(ville).includes(c));
    const liste = await Promise.all(lignes.map(async (r) => ({ ...resume(r), livre: r.livraison && r.frais != null, distance: lat != null && lng != null ? km(lat, lng, r.latitude, r.longitude) : null, prixMin: r.prix_min, ouvert: await accepteMaintenant(base, r.id, ctx.maintenant()), cherche: sansAccent([r.nom, r.cuisine, r.commune, r.noms].join(' ')) })));
    const cle = { distance: (r: any) => r.distance ?? r.id, note: (r: any) => -(r.note ?? 0), prix: (r: any) => r.prixMin ?? 1e9, delai: (r: any) => r.delaiMax ?? 1e9 }[tri as 'note']!;
    return liste
      .filter((r) => (!q || sansAccent(q).split(/\s+/).every((mot) => r.cherche.includes(mot))) && (!ouvert || r.ouvert) && (!favoris || r.favori) && ici(r.commune) && (!cuisine || r.cuisine.split(ENTRE_CUISINES).includes(cuisine)) && (!service || (service === 'livraison' ? r.livre : (r as any)[service])))
      .sort((a, b) => Number(b.ouvert) - Number(a.ouvert) || cle(a) - cle(b)).map(({ cherche, ...r }) => r);
  });
  const resume = (r: any) => ({ id: r.id, nom: r.nom, cuisine: r.cuisine, commune: r.commune, illustration: r.illustration, logo: r.logo, latitude: r.latitude, longitude: r.longitude, livraison: r.livraison, retrait: r.retrait, reservation: r.reservation,
    note: r.note_nombre ? Math.round((r.note_somme / r.note_nombre) * 10) / 10 : null, nombreAvis: r.note_nombre, frais: r.frais ?? null, minimum: r.minimum ?? null, delaiMin: r.delai_min ?? null, delaiMax: r.delai_max ?? null, favori: !!r.favori });

  app.get<{ Params: { id: number }; Querystring: { commune?: string } }>('/restaurants/:id', idParam, async (req) => {
    const compte = await utilisateurCourant(ctx, req), t = ctx.maintenant();
    const [r] = await base.q(`SELECT r.*, z.frais, z.minimum, z.delai_min, z.delai_max, f.restaurant_id IS NOT NULL AS favori FROM restaurants r
      LEFT JOIN zones_livraison z ON z.restaurant_id=r.id AND z.commune=$2 LEFT JOIN favoris f ON f.restaurant_id=r.id AND f.utilisateur_id=$3 WHERE r.id=$1 AND r.actif`, [req.params.id, req.query.commune ?? null, compte]);
    if (!r) return refuser('Restaurant introuvable.', 'introuvable', 404);
    const [plats, options, zones, avis, h] = await Promise.all([
      base.q('SELECT * FROM plats WHERE restaurant_id=$1 AND NOT supprime ORDER BY id', [r.id]),
      base.q('SELECT o.id, o.plat_id, o.groupe, o.nom, o.prix FROM options o JOIN plats p ON p.id=o.plat_id WHERE p.restaurant_id=$1 ORDER BY o.id', [r.id]),
      base.q('SELECT commune, frais, minimum, delai_min AS "delaiMin", delai_max AS "delaiMax" FROM zones_livraison WHERE restaurant_id=$1 ORDER BY frais, commune', [r.id]),
      base.q('SELECT repas, commentaire, cree_le AS "creeLe" FROM avis WHERE restaurant_id=$1 AND modere ORDER BY cree_le DESC LIMIT 10', [r.id]),
      horaireDuJour(base, r.id, t)]);
    const ouvert = await accepteMaintenant(base, r.id, t);
    return { ...resume(r), description: r.description, adresse: r.adresse, preparationMin: r.preparation_min, avanceReservation: r.avance_reservation, ouvert,
      horaire: !h ? 'Fermé aujourd’hui' : h.ouvre === 0 && h.ferme === 1440 ? 'Ouvert 24 h sur 24' : ouvert ? `Ouvert jusqu’à ${h.ferme === 1440 ? 'minuit' : heure(h.ferme)}` : !r.ouvert && minutes(t) >= h.ouvre && minutes(t) < h.ferme ? 'Commandes en pause' : minutes(t) < h.ouvre ? `Fermé, ouvre à ${heure(h.ouvre)}` : 'Fermé pour aujourd’hui',
      zones, avis, plats: plats.map((p) => ({ id: p.id, nom: p.nom, description: p.description, categorie: p.categorie, prix: p.prix, preparationMin: p.preparation_min, illustration: p.illustration, allergenes: p.allergenes, disponible: p.disponible && p.jours.includes(t.getUTCDay()), autreJour: !p.jours.includes(t.getUTCDay()), options: options.filter((o) => o.plat_id === p.id).map(({ plat_id, ...o }) => o) })) };
  });

  /** Créneaux de 30 minutes. Commande : aujourd'hui et demain. Réservation : le jour demandé. */
  app.get<{ Params: { id: number }; Querystring: { pour: 'commande' | 'reservation'; jour?: string } }>('/restaurants/:id/creneaux', { schema: { ...idParam.schema, querystring: { type: 'object', required: ['pour'], properties: { pour: { enum: ['commande', 'reservation'] }, jour: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' } } } } }, async (req) => {
    const t = ctx.maintenant(), auPlusTot = t.getTime() + 60 * 60_000, sortie: string[] = [];
    const base0 = req.query.jour ? new Date(req.query.jour + 'T00:00:00Z') : new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()));
    if (isNaN(base0.getTime())) refuser('Date invalide.');
    for (let j = 0; j < (req.query.jour ? 1 : 2); j++) {
      const jour = new Date(base0.getTime() + j * 86_400_000), h = await horaireDuJour(base, req.params.id, jour);
      if (h) for (let m = h.ouvre + 30; m <= h.ferme - (req.query.pour === 'reservation' ? 60 : 30); m += 30) { const d = jour.getTime() + m * 60_000; if (d >= auPlusTot) sortie.push(new Date(d).toISOString()); }
    }
    if (req.query.pour === 'reservation') { const b = await base.q('SELECT debut, fin FROM blocages WHERE restaurant_id=$1 AND fin > $2', [req.params.id, t]); return sortie.filter((s) => !b.some((x) => new Date(s) >= new Date(x.debut) && new Date(s) < new Date(x.fin))); }
    return sortie;
  });

  app.put<{ Params: { id: number } }>('/favoris/:id', idParam, async (req) => {
    const id = await exigerCompte(ctx, req);
    if (!(await base.q('SELECT 1 FROM restaurants WHERE id=$1', [req.params.id])).length) refuser('Restaurant introuvable.', 'introuvable', 404);
    await base.q('INSERT INTO favoris VALUES ($1,$2) ON CONFLICT DO NOTHING', [id, req.params.id]);
    return { favori: true };
  });
  app.delete<{ Params: { id: number } }>('/favoris/:id', idParam, async (req) => {
    await base.q('DELETE FROM favoris WHERE utilisateur_id=$1 AND restaurant_id=$2', [await exigerCompte(ctx, req), req.params.id]);
    return { favori: false };
  });
}
