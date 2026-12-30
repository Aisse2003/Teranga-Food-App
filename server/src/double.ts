import { createHmac, randomBytes } from 'node:crypto';

/** Codes à 6 chiffres des applications d'authentification (RFC 6238), valables 30 secondes. */
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const nouveauSecret = () => Array.from(randomBytes(32), (o) => ALPHABET[o % 32]).join('');
function octets(secret: string) {
  let bits = '';
  for (const c of secret) bits += ALPHABET.indexOf(c).toString(2).padStart(5, '0');
  return Buffer.from((bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)));
}
export function codeDe(secret: string, periode: number) {
  const compteur = Buffer.alloc(8); compteur.writeBigUInt64BE(BigInt(periode));
  const h = createHmac('sha1', octets(secret)).update(compteur).digest(), i = h[19] & 15;
  return String((h.readUInt32BE(i) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}
export const periode = (d: Date) => Math.floor(d.getTime() / 30_000);
/** Renvoie la période du code s'il est bon et jamais utilisé, sinon null. Tolère 30 secondes d'écart. */
export const verifierDouble = (secret: string, code: string, quand: Date, dernier: number) => [0, -1, 1].map((d) => periode(quand) + d).find((p) => p > dernier && codeDe(secret, p) === code) ?? null;
