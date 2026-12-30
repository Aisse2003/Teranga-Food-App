export interface PointCarte { id: string; latitude: number; longitude: number; genre: 'restaurant' | 'client' | 'livreur'; titre?: string; image?: string; choisi?: boolean }
export interface Position { latitude: number; longitude: number }
export interface ProprietesCarte { points: PointCarte[]; etiquette: string; choisir?: boolean; bas?: number; centre?: Position; toucher?: (id: string) => void; deplacer?: (p: Position) => void }
/** Où ouvrir la carte quand on ne connaît que la commune. */
export const CENTRES: Record<string, Position> = { 'Mermoz-Sacré-Cœur': { latitude: 14.7065, longitude: -17.4705 }, Ouakam: { latitude: 14.7235, longitude: -17.489 }, 'Fann-Point E-Amitié': { latitude: 14.6965, longitude: -17.4635 }, Yoff: { latitude: 14.7525, longitude: -17.478 } };
