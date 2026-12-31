import type { Courriel } from './courriel.ts';
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import type { Requetes, Base } from './db.ts';
import type { Dexpay } from './dexpay.ts';

export class ErreurMetier extends Error {
  constructor(public statut: number, message: string, public code = 'erreur') { super(message); }
}
export const refuser = (message: string, code?: string, statut = 400): never => { throw new ErreurMetier(statut, message, code); };

export interface Contexte { base: Base; demo: boolean; maintenant: () => Date;
  /** Absent : paiements simulés en démonstration, espèces seulement sinon. */
  dexpay?: Dexpay | null;
  /** Envoie les codes d'inscription. Absent hors démonstration : personne ne peut s'inscrire. */
  courriel?: Courriel | null; }

export const empreinte = (texte: string) => createHash('sha256').update(texte).digest('hex');
export const jeton = () => randomBytes(32).toString('base64url');

const scryptAsync = promisify(scrypt) as (mdp: string, sel: Buffer, taille: number) => Promise<Buffer>;
export async function chiffrerMotDePasse(mdp: string) {
  const sel = randomBytes(16);
  return `${sel.toString('hex')}:${(await scryptAsync(mdp, sel, 64)).toString('hex')}`;
}
export async function verifierMotDePasse(mdp: string, enregistre: string) {
  const [sel, cle] = enregistre.split(':');
  if (!sel || !cle) return false;
  const attendu = Buffer.from(cle, 'hex');
  return timingSafeEqual(await scryptAsync(mdp, Buffer.from(sel, 'hex'), 64), attendu);
}

/** Accepte « 77 123 45 67 » ou un numéro international. */
export function normaliserTelephone(saisie: string) {
  const net = saisie.replace(/[\s().-]/g, '').replace(/^00/, '+');
  if (/^7\d{8}$/.test(net)) return `+221${net}`;
  if (/^221\d{9}$/.test(net)) return `+${net}`;
  if (/^\+221/.test(net) ? /^\+221\d{9}$/.test(net) : /^\+\d{8,15}$/.test(net)) return net;
  return refuser('Numéro de téléphone invalide.', 'telephone');
}

/** Dakar est à l'heure UTC toute l'année. */
export const minutes = (d: Date) => d.getUTCHours() * 60 + d.getUTCMinutes();

export async function horaireDuJour(r: Requetes, restaurantId: number, jour: Date) {
  const [h] = await r.q<{ ouvre: number; ferme: number }>('SELECT ouvre, ferme FROM horaires h WHERE restaurant_id=$1 AND jour=$2 AND NOT EXISTS (SELECT 1 FROM fermetures f WHERE f.restaurant_id=$1 AND f.jour=$3)', [restaurantId, jour.getUTCDay(), jour.toISOString().slice(0, 10)]);
  return h;
}
export async function estOuvert(r: Requetes, restaurantId: number, moment: Date) {
  const h = await horaireDuJour(r, restaurantId, moment);
  return !!h && minutes(moment) >= h.ouvre && minutes(moment) < h.ferme;
}
/** Le restaurant peut aussi fermer immédiatement avec son bouton « Commandes en pause ». */
export async function accepteMaintenant(r: Requetes, restaurantId: number, moment: Date) {
  const [x] = await r.q<{ ouvert: boolean }>('SELECT ouvert FROM restaurants WHERE id=$1', [restaurantId]);
  return !!x?.ouvert && estOuvert(r, restaurantId, moment);
}
export const km = (a: number, b: number, c: number, d: number) => {
  const r = Math.PI / 180, x = Math.sin(((c - a) * r) / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(((d - b) * r) / 2) ** 2;
  return Math.round(12742 * Math.asin(Math.sqrt(x)) * 10) / 10;
};
export const debutJour = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
export async function reglage(r: Requetes, cle: string) {
  const [x] = await r.q<{ valeur: number | null }>('SELECT valeur FROM reglages WHERE cle=$1', [cle]);
  return x?.valeur ?? null;
}
