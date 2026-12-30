import Constants from 'expo-constants';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Platform } from 'react-native';

function adresseServeur() {
  if (process.env.EXPO_PUBLIC_API_URL) return process.env.EXPO_PUBLIC_API_URL.replace(/\/$/, '');
  // Site servi par le serveur Teranga Food : même adresse. En développement avec Expo : port 4000 du même ordinateur.
  if (Platform.OS === 'web' && !['8081', '8082'].includes(window.location.port)) return window.location.origin;
  const hote = Platform.OS === 'web' ? window.location.hostname : Constants.expoConfig?.hostUri?.split(':')[0];
  return `http://${hote ?? 'localhost'}:4000`;
}
export const SERVEUR = adresseServeur();

export class ErreurApi extends Error { constructor(message: string, public code: string, public statut: number) { super(message); } }

let jeton: string | null = null;
let surExpiration = () => {};
export const definirJeton = (valeur: string | null) => { jeton = valeur; };
export const definirExpiration = (action: () => void) => { surExpiration = action; };

export async function api<T = any>(methode: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', chemin: string, corps?: object): Promise<T> {
  const minuteur = new AbortController(), delai = setTimeout(() => minuteur.abort(), 15000), utilise = jeton;
  try {
    const envoi = corps ?? (methode === 'POST' ? {} : undefined);
    const r = await fetch(`${SERVEUR}/api${chemin}`, { method: methode, signal: minuteur.signal, headers: { ...(envoi && { 'Content-Type': 'application/json' }), ...(utilise && { Authorization: `Bearer ${utilise}` }) }, body: envoi && JSON.stringify(envoi) });
    const donnees = await r.json();
    if (!r.ok) {
      if (r.status === 401 && donnees.code === 'connexion' && utilise && utilise === jeton) surExpiration();
      throw new ErreurApi(donnees.erreur ?? 'Une erreur est survenue.', donnees.code, r.status);
    }
    return donnees;
  } catch (e) {
    if (e instanceof ErreurApi) throw e;
    throw new ErreurApi('Connexion impossible. Vérifiez votre réseau et réessayez.', 'reseau', 0);
  } finally { clearTimeout(delai); }
}
export const params = (p: Record<string, string | number | boolean | null | undefined>) => {
  const s = Object.entries(p).filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== false).map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`).join('&');
  return s && `?${s}`;
};

/** Charge un chemin à l'affichage de l'écran, puis le recharge toutes les « intervalle » ms si demandé. */
export function useDonnees<T>(chemin: string | null, options: { intervalle?: number; arret?: (d: T) => boolean } = {}) {
  const [etat, setEtat] = useState<{ chemin: string | null; donnees?: T; erreur?: string }>({ chemin: null });
  const [essai, setEssai] = useState(0), reglages = useRef(options);
  reglages.current = options;
  useFocusEffect(useCallback(() => {
    if (!chemin) return;
    let actif = true, minuterie: ReturnType<typeof setTimeout>;
    const charger = async () => {
      let suite = true;
      try {
        const donnees = await api<T>('GET', chemin);
        if (!actif) return;
        setEtat({ chemin, donnees });
        suite = !reglages.current.arret?.(donnees);
      } catch (e: any) { if (actif) setEtat((x) => ({ chemin, donnees: x.chemin === chemin ? x.donnees : undefined, erreur: e.message })); }
      if (actif && suite && reglages.current.intervalle) minuterie = setTimeout(charger, reglages.current.intervalle);
    };
    charger();
    return () => { actif = false; clearTimeout(minuterie); };
  }, [chemin, essai]));
  const frais = etat.chemin === chemin;
  return { donnees: frais ? etat.donnees : undefined, erreur: frais ? etat.erreur : undefined, recharger: () => setEssai((n) => n + 1), remplacer: (donnees: T) => setEtat({ chemin, donnees }) };
}
