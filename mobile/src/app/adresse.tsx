import * as Location from 'expo-location';
import { useState } from 'react';
import { Carte } from '@/Carte';
import { CENTRES } from '@/carte-types';
import { Pressable, View } from 'react-native';
import { api, useDonnees } from '@/api';
import { lieuDe, useEtat } from '@/etat';
import { C } from '@/theme';
import type { Adresse } from '@/types';
import { Attente, Bouton, BoutonRond, Champ, Ecran, Icone, Note, Pastilles, revenir, s, T, useConfirmer } from '@/ui';

export default function ChoixAdresse() {
  const { utilisateur, lieu, setLieu } = useEtat(), confirmer = useConfirmer(), communes = useDonnees<string[]>('/communes'), mes = useDonnees<Adresse[]>(utilisateur && '/adresses');
  const [libelle, setLibelle] = useState('Maison'), [commune, setCommune] = useState<string | null>(null), [repere, setRepere] = useState(''), [point, setPoint] = useState<{ latitude: number; longitude: number } | null>(null), [erreur, setErreur] = useState(''), [occupe, setOccupe] = useState(false);
  const choisir = async (a: Adresse) => { setLieu(lieuDe(a)); if (!a.principale) await api('POST', `/adresses/${a.id}/principale`).catch(() => {}); revenir(); };
  async function localiser() {
    setErreur('');
    try {
      if (!(await Location.requestForegroundPermissionsAsync()).granted) return setErreur('Position refusée. Le point de repère suffira.');
      const { coords } = await Location.getCurrentPositionAsync({}); setPoint({ latitude: coords.latitude, longitude: coords.longitude });
    } catch { setErreur('Position introuvable. Le point de repère suffira.'); }
  }
  async function ajouter() {
    setErreur('');
    if (!commune) return setErreur('Choisissez une commune.');
    if (!utilisateur) { setLieu({ commune, libelle: commune }); return revenir(); }
    if (libelle.trim().length < 1 || repere.trim().length < 3) return setErreur('Indiquez un nom et un point de repère pour aider le livreur.');
    setOccupe(true);
    try { const l = await api<Adresse[]>('POST', '/adresses', { libelle, commune, repere, ...point }); await choisir(l.reduce((a, b) => (b.id > a.id ? b : a))); } catch (e: any) { setErreur(e.message); } finally { setOccupe(false); }
  }
  async function retirer(a: Adresse) {
    if (!(await confirmer({ titre: `Supprimer « ${a.libelle} » ?`, texte: a.repere, oui: 'Supprimer' }))) return;
    try { const l = await api<Adresse[]>('DELETE', `/adresses/${a.id}`); mes.remplacer(l); if (lieu?.adresseId === a.id) setLieu(l[0] ? lieuDe(l[0]) : null); } catch (e: any) { setErreur(e.message); }
  }
  return (
    <Ecran titre={utilisateur ? 'Mes adresses' : 'Où êtes-vous ?'} bas={<Bouton titre={utilisateur ? 'Ajouter cette adresse' : 'Choisir cette commune'} occupe={occupe} onPress={ajouter} />}>
      {mes.donnees?.map((a) => <View key={a.id} style={[s.ligne, s.separe, { gap: 12, minHeight: 64 }]}><Pressable accessibilityRole="button" onPress={() => choisir(a)} style={[s.ligne, { flex: 1, gap: 12, paddingVertical: 10 }]}><Icone nom="repere" plein={lieu?.adresseId === a.id ? C.orange : undefined} /><View style={{ flex: 1 }}><T g="gras">{a.libelle}, {a.commune}</T><T g="aide">{a.repere}</T></View></Pressable><BoutonRond icone="croix" etiquette={`Supprimer ${a.libelle}`} fond="transparent" onPress={() => retirer(a)} /></View>)}
      <T g="titre2" style={{ marginTop: utilisateur ? 22 : 4, marginBottom: 10 }}>{utilisateur ? 'Nouvelle adresse' : 'Votre commune'}</T>
      {!communes.donnees ? <Attente erreur={communes.erreur} reessayer={communes.recharger} /> : <Pastilles choix={communes.donnees} valeur={commune} changer={setCommune} />}
      <View style={{ gap: 14, marginTop: 16 }}>
        {utilisateur && <><Champ titre="Nom de l’adresse" value={libelle} onChangeText={setLibelle} placeholder="Maison, bureau" maxLength={40} /><Champ titre="Rue et point de repère" value={repere} onChangeText={setRepere} placeholder="Portail bleu, près de la pharmacie" maxLength={200} /><Bouton clair titre="Utiliser ma position actuelle" onPress={localiser} />{(commune || point) && <><T g="gras">Placez votre porte sur la carte</T><View style={{ height: 280, borderRadius: 20, overflow: 'hidden' }}><Carte etiquette="Choisir l’emplacement de l’adresse" choisir centre={CENTRES[commune ?? '']} points={point ? [{ id: 'choix', ...point, genre: 'client' }] : []} deplacer={setPoint} /></View><T g="aide">{point ? 'Position choisie. Glissez le repère pour ajuster.' : 'Touchez la carte à l’endroit de votre maison (facultatif).'}</T></>}</>}
        {!!erreur && <Note ton="erreur">{erreur}</Note>}
      </View>
    </Ecran>
  );
}
