export const francs = (n: number) => `${String(n).replace(/\B(?=(\d{3})+$)/g, '\u00a0')}\u00a0F`;
export const note = (n: number | null) => (n == null ? 'Nouveau' : `${String(n).replace('.', ',')} / 5`);
export const km = (n: number) => `${String(n).replace('.', ',')} km`;
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
// Les heures affichées sont celles de Dakar (UTC), même si le téléphone est réglé ailleurs.
export const heure = (iso: string) => { const d = new Date(iso); return `${d.getUTCHours()} h ${String(d.getUTCMinutes()).padStart(2, '0')}`; };
export const jour = (iso: string) => { const d = new Date(iso); return `${JOURS[d.getUTCDay()]} ${d.getUTCDate()} ${MOIS[d.getUTCMonth()]}`; };
export const majuscule = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const jourCourt = (iso: string) => ({ nom: majuscule(JOURS[new Date(iso).getUTCDay()].slice(0, 3)) + '.', numero: String(new Date(iso).getUTCDate()) });
export const cleUnique = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
export const STATUTS: Record<string, string> = { en_attente: 'En attente du restaurant', confirmee: 'Commande confirmée', en_preparation: 'En préparation', prete: 'Commande prête', recuperee: 'Récupérée par le livreur', en_livraison: 'En cours de livraison', livree: 'Livrée', remise: 'Remise au client', refusee: 'Refusée par le restaurant', annulee: 'Annulée', echec: 'Livraison impossible', sans_livreur: 'Recherche d’un livreur' };
export const PAIEMENTS: Record<string, string> = { paye: 'Payé', a_encaisser: 'À payer en espèces', rembourse: 'Remboursé', annule: 'Rien à payer', sans_avance: 'Sans avance', avance_perdue: 'Avance non remboursée' };
export const RESERVATIONS: Record<string, string> = { demandee: 'En attente du restaurant', confirmee: 'Confirmée', refusee: 'Refusée', annulee: 'Annulée', proposee: 'Autre horaire proposé', honoree: 'Vous êtes venu', absente: 'Absence notée par le restaurant' };
