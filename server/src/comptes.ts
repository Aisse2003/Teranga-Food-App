import { randomInt } from 'node:crypto';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { chiffrerMotDePasse, empreinte, jeton, normaliserTelephone, refuser, verifierMotDePasse, type Contexte } from './outils.ts';

const texte = (min: number, max: number) => ({ type: 'string', minLength: min, maxLength: max }) as const;
const corps = (properties: object, required = Object.keys(properties)) => ({ schema: { body: { type: 'object', additionalProperties: false, properties, required } } });
const strict = { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } };
type Usage = 'inscription' | 'mot_de_passe';
const SESSION_JOURS = 60;
const DUREE_CODE = 10 * 60_000;

export async function utilisateurCourant(ctx: Contexte, req: FastifyRequest): Promise<number | null> {
  const cle = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
  if (!cle) return null;
  const [s] = await ctx.base.q<{ utilisateur_id: number }>('SELECT s.utilisateur_id FROM sessions s JOIN utilisateurs u ON u.id=s.utilisateur_id WHERE s.empreinte=$1 AND s.expire_le > $2 AND NOT u.suspendu', [empreinte(cle), ctx.maintenant()]);
  return s?.utilisateur_id ?? null;
}
export async function exigerCompte(ctx: Contexte, req: FastifyRequest): Promise<number> {
  return (await utilisateurCourant(ctx, req)) ?? refuser('Connectez-vous pour continuer.', 'connexion', 401);
}

/** Le compte reste rattaché au téléphone ; en réel, le code part à l'e-mail donné à l'inscription. En démonstration, il s'affiche à l'écran. */
export async function envoyerCodeA(ctx: Contexte, telephone: string, usage: string) {
  const { base, demo, courriel } = ctx, t = ctx.maintenant(), pro = usage.match(/^pro_(.+)$/)?.[1];
  if (!demo && !courriel) refuser('L’envoi des codes n’est pas encore disponible.', 'envoi', 503);
  const [compte] = pro ? await base.q<{ email: string | null }>('SELECT email FROM comptes_pro WHERE role=$1 AND telephone=$2', [pro, telephone]) : await base.q<{ email: string | null }>('SELECT email FROM utilisateurs WHERE telephone=$1', [telephone]);
  const email = compte?.email ?? null;
  if (!demo && !email) refuser('Indiquez votre e-mail pour recevoir le code.', 'email');
  const [ancien] = await base.q<{ envoye_le: Date }>('SELECT envoye_le FROM codes_otp WHERE telephone=$1 AND usage=$2', [telephone, usage]);
  if (ancien && t.getTime() - new Date(ancien.envoye_le).getTime() < 45_000) refuser('Attendez un peu avant de demander un nouveau code.', 'trop_tot', 429);
  // Une même boîte ne doit pas être inondée avec plusieurs numéros.
  if (email && (await base.q('SELECT 1 FROM codes_otp WHERE email=$1 AND telephone<>$2 AND envoye_le > $3', [email, telephone, new Date(t.getTime() - DUREE_CODE)])).length >= 3) refuser('Trop de codes demandés pour cet e-mail. Réessayez dans quelques minutes.', 'trop_tot', 429);
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  await base.q(`INSERT INTO codes_otp (telephone,usage,empreinte,expire_le,envoye_le,email) VALUES ($1,$2,$3,$4,$5,$6)
    ON CONFLICT (telephone,usage) DO UPDATE SET empreinte=$3, expire_le=$4, envoye_le=$5, email=$6, essais=0`,
    [telephone, usage, empreinte(telephone + code), new Date(t.getTime() + DUREE_CODE), t, email]);
  if (demo) return { telephone, codeDemo: code };
  try {
    await courriel!.envoyer(email!, `${code} : votre code Teranga Food`, `Bonjour,\n\nVotre code Teranga Food : ${code}\n\nIl est valable 10 minutes. Ne le communiquez à personne. Si vous n’avez rien demandé, ignorez ce message.\n\nTeranga Food`);
  } catch (e) { await base.q('UPDATE codes_otp SET expire_le=$3, envoye_le=$4 WHERE telephone=$1 AND usage=$2', [telephone, usage, t, new Date(t.getTime() - 45_000)]); throw e; }
  return { telephone };
}
export async function controlerCodeDe(ctx: Contexte, telephone: string, usage: string, code: string) {
  const { base } = ctx;
  // L'essai est compté avant la comparaison, pour bloquer les tentatives simultanées.
  const [c] = await base.q<{ empreinte: string; essais: number }>('UPDATE codes_otp SET essais=essais+1 WHERE telephone=$1 AND usage=$2 AND expire_le > $3 RETURNING empreinte, essais', [telephone, usage, ctx.maintenant()]);
  if (!c || c.essais > 5) return refuser('Code expiré. Demandez-en un nouveau.', 'code_expire');
  if (c.empreinte !== empreinte(telephone + code)) return refuser('Code incorrect.', 'code');
  await base.q('DELETE FROM codes_otp WHERE telephone=$1 AND usage=$2', [telephone, usage]);
}

export function routesComptes(app: FastifyInstance, ctx: Contexte) {
  const { base } = ctx;

  const envoyerCode = (telephone: string, usage: Usage) => envoyerCodeA(ctx, telephone, usage), controlerCode = (telephone: string, usage: Usage, code: string) => controlerCodeDe(ctx, telephone, usage, code);
  async function ouvrirSession(id: number) {
    const cle = jeton();
    await base.q('INSERT INTO sessions VALUES ($1,$2,$3)', [empreinte(cle), id, new Date(ctx.maintenant().getTime() + SESSION_JOURS * 86_400_000)]);
    const [u] = await base.q('SELECT id, nom, telephone, email FROM utilisateurs WHERE id=$1', [id]);
    return { jeton: cle, utilisateur: u };
  }

  app.post<{ Body: { nom: string; telephone: string; email?: string; motDePasse: string } }>('/comptes', { ...strict, ...corps({ nom: texte(2, 80), telephone: texte(6, 25), email: { ...texte(5, 120), pattern: '^\\S+@\\S+\\.\\S+$' }, motDePasse: texte(8, 100) }, ['nom', 'telephone', 'motDePasse']) }, async (req) => {
    const telephone = normaliserTelephone(req.body.telephone), email = req.body.email?.toLowerCase() ?? null;
    if (!ctx.demo && !email) refuser('Indiquez votre e-mail pour recevoir le code.', 'email');
    const [existe] = await base.q<{ id: number; verifie: boolean }>('SELECT id, verifie FROM utilisateurs WHERE telephone=$1', [telephone]);
    if (existe?.verifie) refuser('Ce numéro a déjà un compte. Connectez-vous.', 'existe', 409);
    // Une inscription jamais terminée ne doit pas bloquer l'e-mail de son vrai propriétaire.
    if (email) await base.q('UPDATE utilisateurs SET email=NULL WHERE email=$1 AND NOT verifie AND id<>$2', [email, existe?.id ?? 0]);
    if (email && (await base.q('SELECT 1 FROM utilisateurs WHERE email=$1 AND id<>$2', [email, existe?.id ?? 0])).length) refuser('Cet e-mail est déjà utilisé.', 'existe', 409);
    const mdp = await chiffrerMotDePasse(req.body.motDePasse);
    await base.q(`INSERT INTO utilisateurs (nom,telephone,email,mot_de_passe) VALUES ($1,$2,$3,$4)
      ON CONFLICT (telephone) DO UPDATE SET nom=$1, email=$3, mot_de_passe=$4 WHERE NOT utilisateurs.verifie`, [req.body.nom.trim(), telephone, email, mdp]);
    return envoyerCode(telephone, 'inscription');
  });
  app.post<{ Body: { telephone: string; code: string } }>('/comptes/verifier', { ...strict, ...corps({ telephone: texte(6, 25), code: texte(6, 6) }) }, async (req) => {
    const telephone = normaliserTelephone(req.body.telephone);
    await controlerCode(telephone, 'inscription', req.body.code);
    const [u] = await base.q<{ id: number }>('UPDATE utilisateurs SET verifie=true WHERE telephone=$1 AND NOT suspendu RETURNING id', [telephone]);
    if (!u) return refuser('Ce compte est suspendu. Contactez Teranga Food.', 'suspendu', 403);
    return ouvrirSession(u.id);
  });
  app.post<{ Body: { telephone: string; motDePasse: string } }>('/connexion', { ...strict, ...corps({ telephone: texte(6, 25), motDePasse: texte(1, 100) }) }, async (req) => {
    const telephone = normaliserTelephone(req.body.telephone);
    const [u] = await base.q<{ id: number; mot_de_passe: string; verifie: boolean; suspendu: boolean }>('SELECT id, mot_de_passe, verifie, suspendu FROM utilisateurs WHERE telephone=$1', [telephone]);
    const bon = await verifierMotDePasse(req.body.motDePasse, u?.mot_de_passe ?? `${'0'.repeat(32)}:${'0'.repeat(128)}`);
    if (!u || !bon) return refuser('Téléphone ou mot de passe incorrect.', 'identifiants', 401);
    if (u.suspendu) return refuser('Ce compte est suspendu. Contactez Teranga Food.', 'suspendu', 403);
    if (!u.verifie) return refuser('Ce compte n’est pas encore vérifié. Créez à nouveau votre compte pour recevoir un code.', 'non_verifie', 403);
    return ouvrirSession(u.id);
  });
  app.post<{ Body: { telephone: string; usage: Usage } }>('/codes', { ...strict, ...corps({ telephone: texte(6, 25), usage: { enum: ['inscription', 'mot_de_passe'] } }) }, async (req) => {
    const telephone = normaliserTelephone(req.body.telephone);
    const [u] = await base.q<{ verifie: boolean; suspendu: boolean }>('SELECT verifie, suspendu FROM utilisateurs WHERE telephone=$1', [telephone]);
    // Même réponse si le compte n'existe pas, pour ne pas révéler les numéros inscrits.
    if (!u || u.suspendu || u.verifie !== (req.body.usage === 'mot_de_passe')) return { telephone };
    // En réel, un échec d'envoi ne doit pas non plus révéler que le numéro existe.
    return envoyerCode(telephone, req.body.usage).catch((e) => { if (ctx.demo) throw e; return { telephone }; });
  });
  app.post<{ Body: { telephone: string; code: string; motDePasse: string } }>('/mot-de-passe', { ...strict, ...corps({ telephone: texte(6, 25), code: texte(6, 6), motDePasse: texte(8, 100) }) }, async (req) => {
    const telephone = normaliserTelephone(req.body.telephone);
    await controlerCode(telephone, 'mot_de_passe', req.body.code);
    const [u] = await base.q<{ id: number }>('UPDATE utilisateurs SET mot_de_passe=$2 WHERE telephone=$1 AND verifie AND NOT suspendu RETURNING id', [telephone, await chiffrerMotDePasse(req.body.motDePasse)]);
    if (!u) return refuser('Compte introuvable.');
    await base.q('DELETE FROM sessions WHERE utilisateur_id=$1', [u.id]);
    return ouvrirSession(u.id);
  });
  app.post('/deconnexion', async (req) => {
    const cle = req.headers.authorization?.slice(7) ?? '';
    await base.q('DELETE FROM sessions WHERE empreinte=$1', [empreinte(cle)]);
    return { ok: true };
  });

  app.get('/moi', async (req) => (await base.q('SELECT id, nom, telephone, email FROM utilisateurs WHERE id=$1', [await exigerCompte(ctx, req)]))[0]);
  app.patch<{ Body: { nom: string } }>('/moi', corps({ nom: texte(2, 80) }), async (req) => {
    const id = await exigerCompte(ctx, req);
    return (await base.q('UPDATE utilisateurs SET nom=$2 WHERE id=$1 RETURNING id, nom, telephone, email', [id, req.body.nom.trim()]))[0];
  });
  app.delete<{ Body: { motDePasse: string } }>('/moi', { ...strict, ...corps({ motDePasse: texte(1, 100) }) }, async (req) => {
    const id = await exigerCompte(ctx, req);
    const [u] = await base.q<{ mot_de_passe: string }>('SELECT mot_de_passe FROM utilisateurs WHERE id=$1', [id]);
    if (!(await verifierMotDePasse(req.body.motDePasse, u.mot_de_passe))) refuser('Mot de passe incorrect.', 'identifiants', 403);
    const encours = await base.q(`SELECT 1 FROM commandes WHERE utilisateur_id=$1 AND statut NOT IN ('livree','remise','refusee','annulee','echec')
      UNION ALL SELECT 1 FROM reservations WHERE utilisateur_id=$1 AND statut IN ('demandee','proposee','confirmee') AND prevue_le > $2`, [id, ctx.maintenant()]);
    if (encours.length) refuser('Terminez ou annulez vos commandes et réservations en cours avant de supprimer le compte.', 'en_cours', 409);
    await base.transaction(async (tx) => { // Les montants sont gardés pour la comptabilité, sans donnée personnelle.
      for (const table of ['sessions', 'adresses', 'favoris']) await tx.q(`DELETE FROM ${table} WHERE utilisateur_id=$1`, [id]);
      await tx.q('UPDATE commandes SET adresse=NULL, latitude=NULL, longitude=NULL WHERE utilisateur_id=$1', [id]);
      await tx.q(`UPDATE lignes_commande SET remarque='' WHERE commande_id IN (SELECT id FROM commandes WHERE utilisateur_id=$1)`, [id]);
      await tx.q(`UPDATE reservations SET demande='' WHERE utilisateur_id=$1`, [id]);
      const photos = (await tx.q('SELECT image_id FROM reclamations WHERE utilisateur_id=$1 AND image_id IS NOT NULL', [id])).map((x) => x.image_id);
      await tx.q(`UPDATE reclamations SET message='', image_id=NULL WHERE utilisateur_id=$1`, [id]);
      await tx.q('DELETE FROM images WHERE id = ANY($1)', [photos]);
      await tx.q(`UPDATE utilisateurs SET nom='Compte supprimé', telephone=NULL, email=NULL, mot_de_passe='', supprime=true, verifie=false WHERE id=$1`, [id]);
    });
    return { ok: true };
  });

  const liste = (id: number) => base.q('SELECT id, libelle, commune, repere, principale, latitude, longitude FROM adresses WHERE utilisateur_id=$1 ORDER BY principale DESC, id', [id]);
  app.get('/adresses', async (req) => liste(await exigerCompte(ctx, req)));
  app.post<{ Body: { libelle: string; commune: string; repere: string; latitude?: number; longitude?: number } }>('/adresses', corps({ libelle: texte(1, 40), commune: texte(2, 60), repere: texte(3, 200), latitude: { type: 'number', minimum: -90, maximum: 90 }, longitude: { type: 'number', minimum: -180, maximum: 180 } }, ['libelle', 'commune', 'repere']), async (req) => {
    const id = await exigerCompte(ctx, req), { libelle, commune, repere } = req.body;
    const deja = await liste(id);
    if (deja.length >= 10) refuser('Vous avez déjà 10 adresses.');
    await base.q('INSERT INTO adresses (utilisateur_id,libelle,commune,repere,principale,latitude,longitude) VALUES ($1,$2,$3,$4,$5,$6,$7)', [id, libelle.trim(), commune, repere.trim(), !deja.length, req.body.latitude ?? null, req.body.longitude ?? null]);
    return liste(id);
  });
  app.post<{ Params: { id: number } }>('/adresses/:id/principale', { schema: { params: { type: 'object', properties: { id: { type: 'integer' } } } } }, async (req) => {
    const id = await exigerCompte(ctx, req);
    if (!(await base.q('SELECT 1 FROM adresses WHERE id=$1 AND utilisateur_id=$2', [req.params.id, id])).length) refuser('Adresse introuvable.', 'introuvable', 404);
    await base.q('UPDATE adresses SET principale=(id=$1) WHERE utilisateur_id=$2', [req.params.id, id]);
    return liste(id);
  });
  app.delete<{ Params: { id: number } }>('/adresses/:id', { schema: { params: { type: 'object', properties: { id: { type: 'integer' } } } } }, async (req) => {
    const id = await exigerCompte(ctx, req);
    await base.q('DELETE FROM adresses WHERE id=$1 AND utilisateur_id=$2', [req.params.id, id]);
    await base.q('UPDATE adresses SET principale=true WHERE id=(SELECT min(id) FROM adresses WHERE utilisateur_id=$1) AND NOT EXISTS (SELECT 1 FROM adresses WHERE utilisateur_id=$1 AND principale)', [id]);
    return liste(id);
  });
}
