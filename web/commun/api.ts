import { useCallback, useEffect, useState } from 'react';

export type Role = 'restaurant' | 'admin';
/** Chaque site est construit avec sa propre adresse de base : /restaurant/ ou /admin/. */
export const role: Role | null = (['restaurant', 'admin'] as const).find((r) => import.meta.env.BASE_URL === `/${r}/`) ?? null;
const CLE = `teranga-${role}`;
let expiration = () => {};
export const surExpiration = (f: () => void) => { expiration = f; };
export const session = { lire: () => localStorage.getItem(CLE), ecrire: (j: string) => localStorage.setItem(CLE, j), effacer: () => localStorage.removeItem(CLE) };

export async function api<T = any>(methode: string, chemin: string, corps?: object): Promise<T> {
  const jeton = session.lire(), envoi = corps ?? (methode === 'POST' ? {} : undefined);
  const r = await fetch(`/api${chemin}`, { method: methode, headers: { ...(envoi && { 'Content-Type': 'application/json' }), ...(jeton && { Authorization: `Bearer ${jeton}` }) }, body: envoi && JSON.stringify(envoi) }).catch(() => { throw new Error('Connexion au serveur impossible. Vérifiez qu’il est démarré.'); });
  const d = await r.json();
  if (!r.ok) { if (r.status === 401 && d.code === 'connexion' && jeton) { session.effacer(); expiration(); } throw Object.assign(new Error(d.erreur ?? 'Une erreur est survenue.'), { code: d.code }); }
  return d;
}
/** Charge un chemin, puis le recharge toutes les « intervalle » ms. « faire » envoie une action et garde la réponse. */
export function useApi<T = any>(chemin: string, intervalle = 0) {
  const [e, setE] = useState<{ chemin: string; d?: T; erreur: string }>({ chemin, erreur: '' });
  const charger = useCallback(async () => { try { const d = await api<T>('GET', chemin); setE({ chemin, d, erreur: '' }); } catch (x: any) { setE((a) => ({ chemin, d: a.chemin === chemin ? a.d : undefined, erreur: x.message })); } }, [chemin]);
  useEffect(() => { charger(); if (!intervalle) return; const t = setInterval(charger, intervalle); return () => clearInterval(t); }, [charger, intervalle]);
  const faire = async (methode: string, url: string, corps?: object, garder = true) => { try { const d = await api(methode, url, corps); if (garder) setE({ chemin, d, erreur: '' }); else await charger(); return d; } catch (x: any) { setE((a) => ({ ...a, erreur: x.message })); return null; } };
  return { d: e.chemin === chemin ? e.d : undefined, erreur: e.erreur, charger, faire, setErreur: (erreur: string) => setE((a) => ({ ...a, erreur })) };
}
export const francs = (n: number) => `${String(n).replace(/\B(?=(\d{3})+$)/g, '\u00a0')}\u00a0F`;
const f = (o: Intl.DateTimeFormatOptions) => { const d = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Africa/Dakar', ...o }); return (iso: string | Date) => d.format(new Date(iso)); };
export const heure = f({ hour: '2-digit', minute: '2-digit' }), dateCourte = f({ day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }), jourLong = f({ weekday: 'long', day: 'numeric', month: 'long' }), jourAbrege = f({ weekday: 'short' });
export const depuis = (iso: string) => { const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000)); return m < 1 ? 'à l’instant' : m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}` : `${Math.floor(m / 1440)} j`; };
export const STATUTS: Record<string, string> = { en_attente: 'À confirmer', confirmee: 'Confirmée', en_preparation: 'En préparation', prete: 'Prête', recuperee: 'Récupérée', en_livraison: 'En livraison', livree: 'Livrée', remise: 'Remise au client', refusee: 'Refusée', annulee: 'Annulée', echec: 'Livraison impossible', demandee: 'À confirmer', proposee: 'Autre horaire proposé', honoree: 'Client venu', absente: 'Client absent' };
export const ton = (s: string) => (['livree', 'remise', 'honoree', 'prete'].includes(s) ? 'ok' : ['refusee', 'annulee', 'echec', 'absente'].includes(s) ? 'alerte' : ['en_attente', 'demandee'].includes(s) ? 'attention' : '');
/** Réduit une photo dans le navigateur avant de l'envoyer. Fond blanc sous les images transparentes : le JPEG les rendrait noires. */
export async function reduirePhoto(fichier: File, cote = 1200) {
  const image = await createImageBitmap(fichier).catch(() => { throw new Error('Cette image ne peut pas être lue. Choisissez une photo JPEG ou PNG.'); }), r = Math.min(1, cote / Math.max(image.width, image.height)), toile = document.createElement('canvas'), d = toile.getContext('2d')!;
  toile.width = image.width * r; toile.height = image.height * r; d.fillStyle = '#fff'; d.fillRect(0, 0, toile.width, toile.height); d.drawImage(image, 0, 0, toile.width, toile.height);
  return toile.toDataURL('image/jpeg', 0.82);
}
export const photo = (i: string) => (i.startsWith('/') ? i : `/api/photos/${i}.jpg`);
/** Date du jour à Dakar (UTC), au format des champs de date. */
export const aujourdhui = (decalage = 0) => new Date(Date.now() + decalage * 86_400_000).toISOString().slice(0, 10);
/** Fichier CSV lisible par Excel en français. L'apostrophe empêche Excel d'exécuter un texte comme une formule. */
export function telecharger(nom: string, tetes: string[], lignes: unknown[][]) {
  const cellule = (v: unknown) => { const s = v == null ? '' : typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : String(v); return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + [tetes, ...lignes].map((l) => l.map(cellule).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  a.download = `${nom}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
