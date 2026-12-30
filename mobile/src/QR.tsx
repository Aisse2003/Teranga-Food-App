import { useMemo } from 'react';
import qrcode from 'qrcode-generator';
import Svg, { Path } from 'react-native-svg';
import { C } from './theme';

export function QR({ texte, taille }: { texte: string; taille: number }) {
  const { d, n } = useMemo(() => { const q = qrcode(0, 'M'); q.addData(texte); q.make(); const n = q.getModuleCount(); let d = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`; return { d, n }; }, [texte]);
  return <Svg width={taille} height={taille} viewBox={`0 0 ${n} ${n}`} accessibilityLabel={`QR code ${texte}`}><Path d={d} fill={C.texte} /></Svg>;
}
