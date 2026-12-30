import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/** Garde la clé de session : stockage chiffré du téléphone, ou stockage du navigateur sur le web. */
export const creerCoffre = (cle: string) => Platform.OS === 'web'
  ? { lire: () => AsyncStorage.getItem(cle), ecrire: (v: string) => AsyncStorage.setItem(cle, v), effacer: () => AsyncStorage.removeItem(cle) }
  : { lire: () => SecureStore.getItemAsync(cle), ecrire: (v: string) => SecureStore.setItemAsync(cle, v), effacer: () => SecureStore.deleteItemAsync(cle) };
