import { useEffect, useRef, useState } from 'react';
import { SERVEUR } from './api';
import type { ProprietesCarte } from './carte-types';

export function Carte({ points, etiquette, choisir, bas, centre, toucher, deplacer }: ProprietesCarte) {
  const cadre = useRef<HTMLIFrameElement>(null), [pret, setPret] = useState(false), rappels = useRef({ toucher, deplacer }), texte = JSON.stringify({ points, choisir, bas, centre });
  rappels.current = { toucher, deplacer };
  useEffect(() => {
    const recevoir = ({ source, data }: MessageEvent) => {
      if (source !== cadre.current?.contentWindow || data?.source !== 'carte-teranga') return;
      if (data.type === 'pret') setPret(true);
      if (data.type === 'choix') rappels.current.toucher?.(data.id);
      if (data.type === 'position') rappels.current.deplacer?.({ latitude: data.latitude, longitude: data.longitude });
    };
    window.addEventListener('message', recevoir); return () => window.removeEventListener('message', recevoir);
  }, []);
  useEffect(() => { if (pret) cadre.current?.contentWindow?.postMessage({ destination: 'carte-teranga', ...JSON.parse(texte) }, SERVEUR); }, [pret, texte]);
  return <iframe ref={cadre} src={`${SERVEUR}/carte/`} title={etiquette} style={{ display: 'block', width: '100%', height: '100%', border: 0 }} />;
}
