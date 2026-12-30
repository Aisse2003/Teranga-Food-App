import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, definirExpiration, definirJeton } from './api';
import { creerCoffre } from './coffre';

export interface Livreur { nom: string; telephone: string; statut: 'en_attente' | 'complement' | 'valide' | 'refuse'; message: string; moyen: string; versement: string; disponible: boolean; zones: string[]; documents: { nature: string; fourni: boolean }[]; jour: { livraisons: number; gains: number }; enService: boolean; rayon: number | null; debut: number; fin: number; jours: number[]; especes: number; declare: number; plafond: number; annonces: { id: number; titre: string; message: string }[] }
export interface Mission { id: number; numero: string; statut: string; commune: string; total: number; moyenPaiement: string; arriveePrevue: string; restaurant: string; adresseRestaurant: string; communeRestaurant: string; illustration: string; latitude: number; longitude: number; articles: number; gain: number; renfort?: boolean; distance?: number | null; latitudeClient: number | null; longitudeClient: number | null; statutPaiement: string; adresse: string; client: string; lignes: { nom: string; options: string; quantite: number }[] }
export interface Missions { miennes: Mission[]; disponibles: Mission[] }

const coffre = creerCoffre('livreur-jeton');
const Contexte = createContext<{ pret: boolean; connecte: boolean; ouvrir(jeton: string): Promise<void>; fermer(): Promise<void> }>(null!);
export const useSession = () => useContext(Contexte);
export function FournisseurSession({ children }: { children: ReactNode }) {
  const [pret, setPret] = useState(false), [connecte, setConnecte] = useState(false);
  const oublier = useCallback(async () => { definirJeton(null); setConnecte(false); await coffre.effacer(); }, []);
  useEffect(() => {
    definirExpiration(oublier);
    coffre.lire().then((j) => { if (j) { definirJeton(j); setConnecte(true); } }).catch(() => {}).finally(() => setPret(true));
  }, [oublier]);
  return <Contexte.Provider value={{ pret, connecte, async ouvrir(j) { definirJeton(j); await coffre.ecrire(j); setConnecte(true); }, async fermer() { await api('POST', '/pro/deconnexion').catch(() => {}); await oublier(); } }}>{children}</Contexte.Provider>;
}
