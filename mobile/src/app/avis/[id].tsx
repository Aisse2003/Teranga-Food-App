import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { api } from '@/api';
import { C } from '@/theme';
import { Bouton, Champ, Ecran, Icone, Note, revenir, T } from '@/ui';

const Etoiles = ({ titre, n, changer }: { titre: string; n: number; changer: (n: number) => void }) => <View><T g="titre2" style={{ marginBottom: 6 }}>{titre}</T><View accessibilityRole="radiogroup" accessibilityLabel={titre} style={{ flexDirection: 'row', gap: 4 }}>{[1, 2, 3, 4, 5].map((i) => <Pressable key={i} accessibilityRole="radio" accessibilityLabel={`${i} sur 5`} accessibilityState={{ checked: i === n }} onPress={() => changer(i)} style={{ width: 50, height: 50, alignItems: 'center', justifyContent: 'center' }}><Icone nom="etoile" taille={38} plein={i <= n ? C.orange : C.blanc} /></Pressable>)}</View></View>;
export default function Avis() {
  const { id } = useLocalSearchParams<{ id: string }>(), [repas, setRepas] = useState(0), [service, setService] = useState(0), [commentaire, setCommentaire] = useState(''), [erreur, setErreur] = useState(''), [occupe, setOccupe] = useState(false);
  async function envoyer() { setOccupe(true); setErreur(''); try { await api('POST', `/commandes/${id}/avis`, { repas, service, commentaire }); revenir(`/commande/${id}`); } catch (e: any) { setErreur(e.message); setOccupe(false); } }
  return <Ecran titre="Votre avis" repli={`/commande/${id}`} bas={<Bouton titre="Envoyer mon avis" inactif={!repas || !service} occupe={occupe} onPress={envoyer} />}><View style={{ gap: 20 }}><Etoiles titre="Le repas" n={repas} changer={setRepas} /><Etoiles titre="Le service" n={service} changer={setService} /><Champ titre="Votre commentaire" value={commentaire} onChangeText={setCommentaire} multiline maxLength={500} placeholder="Qu’avez-vous aimé ?" /><T g="aide">Les commentaires sont publiés après modération.</T>{!!erreur && <Note ton="erreur">{erreur}</Note>}</View></Ecran>;
}
