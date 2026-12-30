import { useEffect, useState } from 'react';
import { api } from './api';
import { useEtat } from './etat';
import type { Devis } from './types';

/** Demande au serveur le prix exact du panier à chaque changement. */
export function useDevis() {
  const { panier, lieu, utilisateur } = useEtat(), [etat, setEtat] = useState<{ cle: string; devis?: Devis; erreur?: string }>({ cle: '' }), [essai, setEssai] = useState(0);
  const demande = panier?.lignes.length ? { restaurantId: panier.restaurantId, mode: panier.mode, ...(panier.codePromo && { codePromo: panier.codePromo }), lignes: panier.lignes.map(({ platId, quantite, optionIds, remarque }) => ({ platId, quantite, optionIds, remarque })) } : null;
  const commune = panier?.mode === 'livraison' ? lieu?.commune : undefined, cle = demande ? JSON.stringify([demande, commune, utilisateur?.id]) : '';
  useEffect(() => {
    if (!cle) return;
    let actif = true;
    const [corps, lieuDevis] = JSON.parse(cle);
    const t = setTimeout(() => api<Devis>('POST', '/devis', { ...corps, ...(lieuDevis && { commune: lieuDevis }) }).then((devis) => actif && setEtat({ cle, devis }), (e) => actif && setEtat({ cle, erreur: e.message })), 150);
    return () => { actif = false; clearTimeout(t); };
  }, [cle, essai]);
  const ajour = etat.cle === cle;
  return { demande, devis: ajour ? etat.devis : undefined, ancien: etat.devis, erreur: ajour ? etat.erreur : undefined, recharger: () => { setEtat({ cle: '' }); setEssai((n) => n + 1); } };
}
