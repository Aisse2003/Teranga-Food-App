import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

/** Sur le web, réduit la photo : celles des téléphones dépassent souvent la taille acceptée. */
async function reduire(uri: string) {
  const image = new window.Image();
  await new Promise((ok, ko) => { image.onload = ok; image.onerror = () => ko(new Error('Cette image ne peut pas être lue.')); image.src = uri; });
  const r = Math.min(1, 1600 / Math.max(image.width, image.height)), toile = document.createElement('canvas');
  toile.width = Math.round(image.width * r); toile.height = Math.round(image.height * r);
  toile.getContext('2d')!.drawImage(image, 0, 0, toile.width, toile.height);
  return toile.toDataURL('image/jpeg', 0.8);
}
export async function choisirPhoto(appareil = false): Promise<string | null> {
  const direct = appareil && Platform.OS !== 'web';
  if (direct && !(await ImagePicker.requestCameraPermissionsAsync()).granted) throw new Error('Autorisez l’appareil photo dans les réglages du téléphone.');
  const r = await (direct ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync)({ mediaTypes: ['images'], quality: 0.4, base64: Platform.OS !== 'web' });
  if (r.canceled) return null;
  return Platform.OS === 'web' ? reduire(r.assets[0].uri) : r.assets[0].base64 ?? null;
}
