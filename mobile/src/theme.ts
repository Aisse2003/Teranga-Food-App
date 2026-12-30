import { SERVEUR } from './api';

export const C = { bordeaux: '#7A170F', bordeauxFonce: '#5A1009', orange: '#F18D1B', orangeClair: '#FDE3C0', sable: '#FEF1E0', blanc: '#FFFFFF', texte: '#2B1512', texte2: '#5A4540', gris: '#6E5A56', bord: '#A8938D', ligne: '#EDE4E0', fond: '#F6F2F0', vert: '#1E6B45' };
export const P = { titre: 'Outfit_600SemiBold', gras: 'Figtree_700Bold', demi: 'Figtree_600SemiBold', normal: 'Figtree_400Regular' };
/** Photo d'un plat ou d'un restaurant, servie par le serveur Teranga Food. */
export const photo = (chemin: string) => ({ uri: SERVEUR + (chemin.startsWith('/') ? chemin : `/api/photos/${chemin}.jpg`) });
