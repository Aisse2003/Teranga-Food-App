import { useEffect, useRef, useState } from 'react';

export interface PointCarte { id: string; latitude: number; longitude: number; genre: 'restaurant' | 'client' | 'livreur'; titre?: string; image?: string; choisi?: boolean }
export function Carte({ points, hauteur = 340, choisir, centre, deplacer, etiquette }: { points: PointCarte[]; hauteur?: number; choisir?: boolean; centre?: { latitude: number; longitude: number }; deplacer?: (p: { latitude: number; longitude: number }) => void; etiquette: string }) {
  const cadre = useRef<HTMLIFrameElement>(null), [pret, setPret] = useState(false), rappel = useRef(deplacer), texte = JSON.stringify({ points, choisir, centre });
  rappel.current = deplacer;
  useEffect(() => {
    const recevoir = (e: MessageEvent) => { if (e.source !== cadre.current?.contentWindow || e.data?.source !== 'carte-teranga') return; if (e.data.type === 'pret') setPret(true); if (e.data.type === 'position') rappel.current?.({ latitude: e.data.latitude, longitude: e.data.longitude }); };
    window.addEventListener('message', recevoir); return () => window.removeEventListener('message', recevoir);
  }, []);
  useEffect(() => { if (pret) cadre.current?.contentWindow?.postMessage({ destination: 'carte-teranga', ...JSON.parse(texte) }, window.location.origin); }, [pret, texte]);
  return <iframe ref={cadre} src="/carte/" title={etiquette} style={{ display: 'block', width: '100%', height: hauteur, border: 0, borderRadius: 18 }} />;
}
