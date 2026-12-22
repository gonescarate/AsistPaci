// "Hablar con una persona" (BLOQUE 6): siempre a mano en el chat. Lleva a "Le llamamos", donde también está el teléfono.
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useEscala, useT } from '../estado/preferencias';
import { color, fuente } from '../tema';
import { escalar, Icono } from './ui';

export function irAHablarConPersona(desdeChat: boolean) {
  router.push({ pathname: '/le-llamamos', params: { origen: 'persona', ...(desdeChat ? { desdeChat: '1' } : {}) } });
}

export function BotonPersona({ desdeChat = false }: { desdeChat?: boolean }) {
  const t = useT();
  const k = useEscala();
  return (
    <Pressable onPress={() => irAHablarConPersona(desdeChat)} accessibilityRole="button" accessibilityLabel={`${t.persona.boton}. ${t.persona.detalle}`}
      style={({ pressed, focused }: { pressed: boolean; focused?: boolean }) => [estilos.boton, pressed && { opacity: 0.85 },
        focused && { outlineStyle: 'solid', outlineWidth: 3, outlineColor: color.dorado } as object]}>
      <Icono nombre="headset" tam={20} colorIcono={color.granate} />
      <Text style={escalar(estilos.texto, k)}>{t.persona.boton}</Text>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  boton: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-end', borderWidth: 1.5, borderColor: color.granate,
    borderRadius: 999, paddingVertical: 8, paddingHorizontal: 14, backgroundColor: color.blanco },
  texto: { fontFamily: fuente.sansMedia, fontSize: 16, color: color.granate },
});
