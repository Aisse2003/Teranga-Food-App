import * as Location from 'expo-location';
import { useEffect, useState } from 'react';
import { api } from './api';
import type { Position } from './carte-types';

let derniere: Position | null = null;
const ecouteurs = new Set<(p: Position | null) => void>();
/** Dernière position connue de ce téléphone. */
export function useMaPosition() {
  const [p, setP] = useState(derniere);
  useEffect(() => { setP(derniere); ecouteurs.add(setP); return () => { ecouteurs.delete(setP); }; }, []);
  return p;
}

/** Envoie la position toutes les 20 secondes, si le livreur l'a autorisée. Le serveur l'ignore quand il est hors ligne. */
export function usePartagePosition(actif: boolean) {
  useEffect(() => {
    if (!actif) return;
    let fini = false, minuterie: ReturnType<typeof setTimeout>;
    const envoyer = async () => {
      try {
        if ((await Location.getForegroundPermissionsAsync()).granted) { const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }); derniere = { latitude: coords.latitude, longitude: coords.longitude }; ecouteurs.forEach((f) => f(derniere)); if (!fini) await api('POST', '/pro/livreur/position', { latitude: coords.latitude, longitude: coords.longitude }); }
      } catch { /* position indisponible : on réessaie au prochain tour */ }
      if (!fini) minuterie = setTimeout(envoyer, 20_000);
    };
    envoyer();
    return () => { fini = true; clearTimeout(minuterie); };
  }, [actif]);
}
export function usePermissionPosition() {
  const [accorde, setAccorde] = useState(true), [message, setMessage] = useState('');
  useEffect(() => { Location.getForegroundPermissionsAsync().then((p) => setAccorde(p.granted)).catch(() => {}); }, []);
  return { accorde, message, demander: async () => { try { const { granted } = await Location.requestForegroundPermissionsAsync(); setAccorde(granted); setMessage(granted ? '' : 'Position refusée. Autorisez-la dans les réglages du téléphone ou du navigateur.'); } catch { setMessage('Position indisponible sur cet appareil.'); } } };
}
