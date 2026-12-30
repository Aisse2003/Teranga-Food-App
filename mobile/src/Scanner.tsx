import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRef } from 'react';
import { View } from 'react-native';
import { Bouton, T } from './ui';

export function Scanner({ lu }: { lu: (texte: string) => void }) {
  const [permission, demander] = useCameraPermissions(), fait = useRef(false);
  if (!permission?.granted) return <View style={{ gap: 12 }}><T>Autorisez l’appareil photo pour lire le QR code.</T><Bouton titre="Autoriser" onPress={demander} /></View>;
  return <View style={{ height: 340, borderRadius: 20, overflow: 'hidden' }}><CameraView style={{ flex: 1 }} barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={({ data }) => { if (!fait.current) { fait.current = true; lu(data); } }} /></View>;
}
