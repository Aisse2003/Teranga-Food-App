import { randomUUID } from 'node:crypto';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Requetes } from './db.ts';
import { controlerCodeDe } from './comptes.ts';
import { nouveauSecret, verifierDouble } from './double.ts';
import { chiffrerMotDePasse, empreinte, jeton, normaliserTelephone, refuser, verifierMotDePasse, type Contexte } from './outils.ts';

export type Role = 'restaurant' | 'livreur' | 'admin';
export interface ComptePro { id: number; role: Role; nom: string; telephone: string; restaurant_id: number; fonction: string }

/** Ce que chaque fonction peut faire. « * » : tout. */
export const DROITS: Record<Role, Record<string, string[]>> = {
  restaurant: { Gérant: ['*'], Commandes: ['commandes', 'cuisine', 'reservations', 'disponibilite'], Caisse: ['commandes', 'cuisine'], Cuisine: ['cuisine', 'disponibilite'] },
  livreur: { Livreur: ['*'] },
  admin: { Administrateur: ['*'], Opérations: ['supervision', 'couverture', 'validations', 'comptes', 'litiges'], Assistance: ['litiges'], Finances: ['finances'], Contenus: ['contenus'] },
};
export const peut = (c: ComptePro, droit: string) => { const d = DROITS[c.role][c.fonction] ?? []; return d.includes('*') || d.includes(droit); };

export async function exigerPro(ctx: Contexte, req: FastifyRequest, role: Role, droit?: string): Promise<ComptePro> {
  const cle = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
  const [c] = cle ? await ctx.base.q<ComptePro>(`SELECT c.id, c.role, c.nom, c.telephone, c.restaurant_id, c.fonction FROM sessions_pro s JOIN comptes_pro c ON c.id=s.compte_id
    WHERE s.empreinte=$1 AND s.expire_le > $2 AND c.actif AND c.verifie AND c.role=$3`, [empreinte(cle), ctx.maintenant(), role]) : [];
  if (!c) return refuser('Connectez-vous pour continuer.', 'connexion', 401);
  if (droit && !peut(c, droit)) refuser('Votre rôle ne permet pas cette action.', 'droits', 403);
  return c;
}
export const noter = (r: Requetes, ctx: Contexte, c: ComptePro, action: string, objet: string) =>
  r.q('INSERT INTO journal (acteur, restaurant_id, action, objet, survenu_le) VALUES ($1,$2,$3,$4,$5)', [c.nom, c.role === 'restaurant' ? c.restaurant_id : null, action, objet, ctx.maintenant()]);

export const texte = (min: number, max: number) => ({ type: 'string', minLength: min, maxLength: max }) as const;
export const corps = (properties: object, required = Object.keys(properties)) => ({ schema: { body: { type: 'object', additionalProperties: false, properties, required } } });
export const avecId = (properties?: object, required = Object.keys(properties ?? {})) => ({ schema: { params: { type: 'object', properties: { id: { type: 'integer' } } }, ...(properties && { body: { type: 'object', additionalProperties: false, properties, required } }) } });

export async function creerComptePro(r: Requetes, role: Role, nom: string, telephone: string, motDePasse: string, fonction: string, restaurantId: number | null = null, verifie = true, email: string | null = null) {
  const tel = normaliserTelephone(telephone);
  // Une inscription jamais vérifiée ne doit pas bloquer le numéro.
  const [ancien] = await r.q('DELETE FROM comptes_pro WHERE role=$1 AND telephone=$2 AND NOT verifie RETURNING restaurant_id', [role, tel]);
  if (ancien?.restaurant_id) {
    const [x] = await r.q('DELETE FROM restaurants WHERE id=$1 RETURNING logo', [ancien.restaurant_id]);
    await effacerLogo(r, x?.logo);
  }
  const [c] = await r.q<{ id: number }>('INSERT INTO comptes_pro (role,nom,telephone,mot_de_passe,fonction,restaurant_id,verifie,email) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (role, telephone) DO NOTHING RETURNING id', [role, nom.trim(), tel, await chiffrerMotDePasse(motDePasse), fonction, restaurantId, verifie, email?.trim().toLowerCase() || null]);
  return c?.id ?? refuser('Ce numéro a déjà un compte.', 'existe', 409);
}
export async function ouvrirSessionPro(ctx: Contexte, id: number) {
  const cle = jeton();
  await ctx.base.q('INSERT INTO sessions_pro VALUES ($1,$2,$3)', [empreinte(cle), id, new Date(ctx.maintenant().getTime() + 14 * 86_400_000)]);
  const [c] = await ctx.base.q<ComptePro>('SELECT id, role, nom, telephone, restaurant_id, fonction FROM comptes_pro WHERE id=$1', [id]);
  return { jeton: cle, compte: { id: c.id, nom: c.nom, telephone: c.telephone, fonction: c.fonction, droits: DROITS[c.role][c.fonction] ?? [] } };
}
const signatures: [string, (b: Buffer) => boolean][] = [
  ['image/jpeg', (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff], ['image/png', (b) => b.subarray(0, 8).toString('hex') === '89504e470d0a1a0a'],
  ['image/webp', (b) => b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP'],
];
export async function enregistrerImage(r: Requetes, compte: ComptePro | null, base64: string, prive: boolean) {
  const contenu = Buffer.from(base64.replace(/^data:[^,]*,/, ''), 'base64'), type = signatures.find(([, test]) => test(contenu))?.[0];
  if (!type) return refuser('Envoyez une photo JPEG, PNG ou WebP.', 'image');
  const id = randomUUID();
  await r.q('INSERT INTO images VALUES ($1,$2,$3,$4,$5)', [id, type, contenu, prive, compte?.id ?? null]);
  return id;
}
/** Plusieurs adresses d'un même restaurant partagent le logo : l'image part avec la dernière. */
export const effacerLogo = (r: Requetes, logo: string | null | undefined) => logo ? r.q('DELETE FROM images WHERE id=$1 AND NOT EXISTS (SELECT 1 FROM restaurants WHERE logo=$2)', [logo.replace('/api/images/', ''), logo]) : null;
export const envoiImage = { bodyLimit: 7_000_000, schema: { body: { type: 'object', additionalProperties: false, required: ['image'], properties: { image: { type: 'string', maxLength: 6_900_000 } } } } };

async function controlerDouble(ctx: Contexte, c: any, code?: string) {
  const t = ctx.maintenant();
  if (!code) refuser('Entrez le code de votre application d’authentification.', 'double', 401);
  if (c.double_bloque && new Date(c.double_bloque) > t) refuser('Trop d’essais. Réessayez dans 15 minutes.', 'double_bloque', 423);
  const p = verifierDouble(c.double_secret, code!, t, Number(c.double_dernier));
  // La condition sur double_dernier empêche deux connexions simultanées avec le même code.
  const [ok] = p ? await ctx.base.q('UPDATE comptes_pro SET double_dernier=$2, double_essais=0, double_bloque=NULL WHERE id=$1 AND double_dernier < $2 RETURNING id', [c.id, p]) : [];
  if (ok) return;
  await ctx.base.q('UPDATE comptes_pro SET double_bloque=CASE WHEN double_essais >= 4 THEN $2::timestamptz ELSE double_bloque END, double_essais=CASE WHEN double_essais >= 4 THEN 0 ELSE double_essais+1 END WHERE id=$1', [c.id, new Date(t.getTime() + 15 * 60_000)]);
  refuser('Code incorrect ou déjà utilisé.', 'double_faux', 401);
}
const ROLES = { enum: ['restaurant', 'livreur', 'admin'] };

export function routesPro(app: FastifyInstance, ctx: Contexte) {
  const strict = { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } };
  app.post<{ Body: { role: Role; telephone: string; motDePasse: string; code?: string } }>('/pro/connexion', { ...strict, ...corps({ role: ROLES, telephone: texte(6, 25), motDePasse: texte(1, 100), code: { type: 'string', pattern: '^\\d{6}$' } }, ['role', 'telephone', 'motDePasse']) }, async (req) => {
    const [c] = await ctx.base.q('SELECT * FROM comptes_pro WHERE role=$1 AND telephone=$2', [req.body.role, normaliserTelephone(req.body.telephone)]);
    const bon = await verifierMotDePasse(req.body.motDePasse, c?.mot_de_passe ?? `${'0'.repeat(32)}:${'0'.repeat(128)}`);
    if (!c || !bon) return refuser('Téléphone ou mot de passe incorrect.', 'identifiants', 401);
    if (!c.actif) return refuser('Ce compte est suspendu. Contactez Teranga Food.', 'suspendu', 403);
    if (!c.verifie) return refuser('Ce compte n’est pas vérifié. Refaites votre inscription pour recevoir un code.', 'non_verifie', 403);
    if (c.double_actif) await controlerDouble(ctx, c, req.body.code);
    return ouvrirSessionPro(ctx, c.id);
  });
  app.post<{ Body: { role: Role; telephone: string; code: string } }>('/pro/verifier', { ...strict, ...corps({ role: ROLES, telephone: texte(6, 25), code: texte(6, 6) }) }, async (req) => {
    const telephone = normaliserTelephone(req.body.telephone);
    await controlerCodeDe(ctx, telephone, `pro_${req.body.role}`, req.body.code);
    const [c] = await ctx.base.q('UPDATE comptes_pro SET verifie=true WHERE role=$1 AND telephone=$2 RETURNING id', [req.body.role, telephone]);
    if (!c) return refuser('Compte introuvable.', 'introuvable', 404);
    return ouvrirSessionPro(ctx, c.id);
  });

  /** Double connexion : un code de l'application d'authentification en plus du mot de passe. */
  const moi = async (req: FastifyRequest, role: Role) => (await ctx.base.q('SELECT * FROM comptes_pro WHERE id=$1', [(await exigerPro(ctx, req, role)).id]))[0];
  app.post<{ Body: { role: Role } }>('/pro/double/preparer', corps({ role: ROLES }), async (req) => {
    const c = await moi(req, req.body.role), secret = nouveauSecret();
    if (c.double_actif) refuser('La double connexion est déjà activée.', 'etape', 409);
    await ctx.base.q('UPDATE comptes_pro SET double_secret=$2 WHERE id=$1', [c.id, secret]);
    return { secret, lien: `otpauth://totp/${encodeURIComponent(`Teranga Food:${c.nom}`)}?secret=${secret}&issuer=${encodeURIComponent('Teranga Food')}` };
  });
  app.post<{ Body: { role: Role; code: string } }>('/pro/double/activer', { ...strict, ...corps({ role: ROLES, code: { type: 'string', pattern: '^\\d{6}$' } }) }, async (req) => {
    const c = await moi(req, req.body.role);
    if (!c.double_secret || c.double_actif) refuser('Recommencez l’activation.', 'etape', 409);
    await controlerDouble(ctx, c, req.body.code);
    await ctx.base.q('UPDATE comptes_pro SET double_actif=true WHERE id=$1', [c.id]);
    await noter(ctx.base, ctx, c as any, 'A activé la double connexion', c.nom);
    return { ok: true };
  });
  app.post<{ Body: { role: Role; motDePasse: string } }>('/pro/double/arreter', { ...strict, ...corps({ role: ROLES, motDePasse: texte(1, 100) }) }, async (req) => {
    const c = await moi(req, req.body.role);
    if (!(await verifierMotDePasse(req.body.motDePasse, c.mot_de_passe))) refuser('Mot de passe incorrect.', 'identifiants', 403);
    await ctx.base.q('UPDATE comptes_pro SET double_actif=false, double_secret=NULL, double_dernier=0 WHERE id=$1', [c.id]);
    await noter(ctx.base, ctx, c as any, 'A arrêté la double connexion', c.nom);
    return { ok: true };
  });
  app.post('/pro/deconnexion', async (req) => { await ctx.base.q('DELETE FROM sessions_pro WHERE empreinte=$1', [empreinte(req.headers.authorization?.slice(7) ?? '')]); return { ok: true }; });
  /** Photos de plats : publiques. Pièces d'identité : voir /admin/documents. */
  app.get<{ Params: { id: string } }>('/images/:id', async (req, rep) => {
    const [i] = await ctx.base.q('SELECT type, contenu FROM images WHERE id=$1 AND NOT prive', [req.params.id]);
    if (!i) return refuser('Image introuvable.', 'introuvable', 404);
    return rep.header('Cache-Control', 'public, max-age=31536000, immutable').header('X-Content-Type-Options', 'nosniff').type(i.type).send(Buffer.from(i.contenu));
  });
}
/** Lit une image privée pour une personne autorisée. Le contrôle des droits se fait avant l'appel. */
export async function lireImage(r: Requetes, id: string | null | undefined) {
  const [i] = id ? await r.q('SELECT type, contenu FROM images WHERE id=$1', [id]) : [];
  if (!i) return refuser('Photo introuvable.', 'introuvable', 404);
  return { image: `data:${i.type};base64,${Buffer.from(i.contenu).toString('base64')}` };
}
