import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, definirExpiration, definirJeton } from './api';
import { creerCoffre } from './coffre';
import type { Adresse, LignePanier, Mode, Utilisateur } from './types';

const coffre = creerCoffre('jeton');

export interface Panier { restaurantId: number; restaurant: string; mode: Mode; codePromo: string; lignes: LignePanier[] }
export interface Lieu { commune: string; libelle: string; adresseId?: number }
interface Etat {
  pret: boolean; utilisateur: Utilisateur | null; lieu: Lieu | null; panier: Panier | null; position: { lat: number; lng: number } | null;
  ouvrirSession(s: { jeton: string; utilisateur: Utilisateur }): Promise<void>; fermerSession(): Promise<void>;
  setUtilisateur(u: Utilisateur): void; setLieu(l: Lieu | null): void; setPosition(p: Etat['position']): void;
  setPanier(action: (p: Panier | null) => Panier | null): void;
}
const Contexte = createContext<Etat>(null!);
export const useEtat = () => useContext(Contexte);
export const lieuDe = (a: Adresse): Lieu => ({ commune: a.commune, libelle: a.libelle, adresseId: a.id });

export function FournisseurEtat({ children }: { children: ReactNode }) {
  const [pret, setPret] = useState(false), [utilisateur, setUtilisateur] = useState<Utilisateur | null>(null);
  const [lieu, setLieu] = useState<Lieu | null>(null), [panier, setPanier] = useState<Panier | null>(null), [position, setPosition] = useState<Etat['position']>(null);

  const oublier = useCallback(async () => {
    definirJeton(null); setUtilisateur(null);
    setLieu((l) => (l?.adresseId ? { commune: l.commune, libelle: l.commune } : l));
    await coffre.effacer();
  }, []);
  const choisirAdresse = useCallback(async () => {
    const adresses = await api<Adresse[]>('GET', '/adresses').catch(() => [] as Adresse[]);
    if (adresses[0]) setLieu(lieuDe(adresses[0]));
  }, []);

  useEffect(() => {
    definirExpiration(oublier);
    (async () => {
      try {
        const [jeton, garde] = await Promise.all([coffre.lire(), AsyncStorage.getItem('etat')]);
        const { lieu, panier } = garde ? JSON.parse(garde) : { lieu: null, panier: null };
        setLieu(lieu); setPanier(panier);
        if (jeton) { definirJeton(jeton); setUtilisateur(await api('GET', '/moi')); }
      } catch { /* hors ligne ou session expirée : l'application s'ouvre sans compte */ }
      setPret(true);
    })();
  }, [oublier]);
  useEffect(() => { if (pret) AsyncStorage.setItem('etat', JSON.stringify({ lieu, panier })); }, [pret, lieu, panier]);

  const valeur = useMemo<Etat>(() => ({
    pret, utilisateur, lieu, panier, position, setUtilisateur, setLieu, setPosition, setPanier,
    async ouvrirSession(s) { definirJeton(s.jeton); await coffre.ecrire(s.jeton); await choisirAdresse(); setUtilisateur(s.utilisateur); },
    async fermerSession() { await api('POST', '/deconnexion').catch(() => {}); await oublier(); setPanier(null); setLieu(null); },
  }), [pret, utilisateur, lieu, panier, position, oublier, choisirAdresse]);
  return <Contexte.Provider value={valeur}>{children}</Contexte.Provider>;
}
export const nombreArticles = (p: Panier | null) => p?.lignes.reduce((n, l) => n + l.quantite, 0) ?? 0;
