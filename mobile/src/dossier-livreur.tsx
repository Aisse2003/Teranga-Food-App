import { useState } from 'react';
import { View } from 'react-native';
import { api } from './api';
import { choisirPhoto } from './photo';
import type { Livreur } from './session-livreur';
import { C } from './theme';
import { Icone, Lien, Note, s, T } from './ui';

const NOMS: Record<string, [string, string]> = { identite: ['Pièce d’identité', 'Recto et verso'], permis: ['Permis de conduire', 'En cours de validité'], carte_grise: ['Carte grise', 'Du véhicule utilisé'], assurance: ['Assurance', 'En cours de validité'] };
export function Documents({ moi, changer }: { moi: Livreur; changer: (m: Livreur) => void }) {
  const [erreur, setErreur] = useState(''), [envoi, setEnvoi] = useState('');
  async function ajouter(nature: string) {
    setErreur('');
    try { const image = await choisirPhoto(); if (!image) return; setEnvoi(nature); changer(await api('POST', `/pro/livreur/documents/${nature}`, { image })); } catch (e: any) { setErreur(e.message); } finally { setEnvoi(''); }
  }
  return (
    <View>
      {moi.documents.map(({ nature, fourni }) => <View key={nature} style={[s.ligne, s.separe, { gap: 12, minHeight: 66 }]}><Icone nom={fourni ? 'coche' : 'recu'} couleur={fourni ? C.vert : C.bordeaux} /><View style={{ flex: 1 }}><T g="gras">{NOMS[nature][0]}</T><T g="aide">{fourni ? 'Ajouté' : NOMS[nature][1]}</T></View><Lien titre={envoi === nature ? 'Envoi…' : fourni ? 'Remplacer' : 'Ajouter'} onPress={() => ajouter(nature)} /></View>)}
      {!!erreur && <View style={{ marginTop: 12 }}><Note ton="erreur">{erreur}</Note></View>}
      <T g="aide" style={{ marginTop: 12 }}>Vos documents sont visibles seulement par l’équipe qui valide les dossiers.</T>
    </View>
  );
}
