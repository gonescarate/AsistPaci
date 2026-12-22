// "¿Te ha ayudado el asistente?" de 1 a 5 (BLOQUE 9). Una vez por conversación; se puede cambiar.
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { api } from '../api/cliente';
import { usePreferencias } from '../estado/preferencias';
import { color, espacio, radio } from '../tema';
import { Icono, Texto } from './ui';

export function ValorarAsistente({ conversacionId, clave }: { conversacionId: number; clave?: string }) {
  const { t } = usePreferencias();
  const [puntuacion, setPuntuacion] = useState(0);
  const [enviada, setEnviada] = useState(false);

  function valorar(n: number) {
    setPuntuacion(n);
    api.valorarAsistente(conversacionId, n, clave).then(() => setEnviada(true), () => setEnviada(false));
  }

  return (
    <View style={estilos.caja}>
      <Texto variante="fuerte">{enviada ? t.valorar.gracias : t.valorar.pregunta}</Texto>
      <View style={estilos.estrellas} accessibilityRole="radiogroup" accessibilityLabel={t.valorar.pregunta}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable key={n} onPress={() => valorar(n)} accessibilityRole="radio" accessibilityLabel={t.valorar.estrella(n)}
            accessibilityState={{ checked: puntuacion === n }} aria-checked={puntuacion === n} hitSlop={6} style={estilos.estrella}>
            <Icono nombre={n <= puntuacion ? 'star' : 'star-outline'} tam={34} colorIcono={color.aviso} />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  caja: { backgroundColor: color.blanco, borderRadius: radio, borderWidth: 1, borderColor: color.borde, padding: espacio.m, marginTop: espacio.m, alignItems: 'center' },
  estrellas: { flexDirection: 'row', gap: espacio.s, marginTop: espacio.s },
  estrella: { padding: 4 },
});
