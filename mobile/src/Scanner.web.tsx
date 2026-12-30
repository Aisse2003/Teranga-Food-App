import jsQR from 'jsqr';
import { useEffect, useRef, useState } from 'react';
import { Note } from './ui';

export function Scanner({ lu }: { lu: (texte: string) => void }) {
  const video = useRef<HTMLVideoElement>(null), [erreur, setErreur] = useState(''), rappel = useRef(lu);
  rappel.current = lu;
  useEffect(() => {
    let flux: MediaStream | undefined, fini = false, minuterie: ReturnType<typeof setTimeout>;
    const toile = document.createElement('canvas'), dessin = toile.getContext('2d', { willReadFrequently: true })!;
    const lire = () => {
      const v = video.current;
      if (fini) return;
      if (v?.videoWidth) {
        toile.width = v.videoWidth; toile.height = v.videoHeight; dessin.drawImage(v, 0, 0);
        const r = jsQR(dessin.getImageData(0, 0, toile.width, toile.height).data, toile.width, toile.height);
        if (r?.data) { fini = true; return rappel.current(r.data); }
      }
      minuterie = setTimeout(lire, 200);
    };
    if (!navigator.mediaDevices) setErreur('L’appareil photo n’est pas disponible à cette adresse. Entrez le code à la main.');
    else navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }).then((f) => { if (fini) return f.getTracks().forEach((t) => t.stop()); flux = f; video.current!.srcObject = f; video.current!.play(); lire(); }).catch(() => setErreur('Appareil photo refusé ou absent. Entrez le code à la main.'));
    return () => { fini = true; clearTimeout(minuterie); flux?.getTracks().forEach((t) => t.stop()); };
  }, []);
  return erreur ? <Note ton="erreur">{erreur}</Note> : <video ref={video} muted playsInline style={{ width: '100%', height: 340, objectFit: 'cover', borderRadius: 20, background: '#2B1512' }} />;
}
