import { useRef, type ComponentRef } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { C, P } from './theme';
import { T } from './ui';

export function SaisieCode({ code, changer }: { code: string; changer: (v: string) => void }) {
  const champ = useRef<ComponentRef<typeof TextInput>>(null);
  return (
    <Pressable onPress={() => champ.current?.focus()} style={{ flexDirection: 'row', gap: 8 }}>
      {[0, 1, 2, 3, 4, 5].map((i) => <View key={i} style={{ flex: 1, height: 60, borderRadius: 14, borderWidth: 2, borderColor: code[i] || i === code.length ? C.bordeaux : C.bord, backgroundColor: code[i] ? C.sable : C.blanc, alignItems: 'center', justifyContent: 'center' }}><T style={{ fontFamily: P.gras, fontSize: 25, lineHeight: 32 }}>{code[i] ?? ''}</T></View>)}
      <TextInput ref={champ} autoFocus accessibilityLabel="Code à 6 chiffres" value={code} onChangeText={(v) => changer(v.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" style={{ position: 'absolute', inset: 0, opacity: 0.01 }} />
    </Pressable>
  );
}
