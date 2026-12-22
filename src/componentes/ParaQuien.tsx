// "¿Para quién es la consulta?" (MEMORIAL.md §4), preguntado justo cuando importa: al empezar el chat o al pedir algo.
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { usePreferencias } from '../estado/preferencias';
import { useSesion } from '../estado/sesion';
import { color, espacio, fuente, radio } from '../tema';
import { Icono, Texto } from './ui';

export function PreguntaParaQuien() {
  const { t } = usePreferencias();
  const { elegirParaMi } = useSesion();
  return (
    <View style={estilos.caja}>
      <Text style={estilos.pregunta}>{t.paraQuien.pregunta}</Text>
      <Pressable style={({ pressed }) => [estilos.opcion, pressed && { backgroundColor: color.granateSuave }]} onPress={elegirParaMi}
        accessibilityRole="button">
        <View style={estilos.icono}><Icono nombre="person" tam={26} colorIcono={color.blanco} /></View>
        <Text style={estilos.opcionTexto}>{t.paraQuien.paraMi}</Text>
      </Pressable>
      <Pressable style={({ pressed }) => [estilos.opcion, pressed && { backgroundColor: color.granateSuave }]} onPress={() => router.push('/para-otra')}
        accessibilityRole="button">
        <View style={estilos.icono}><Icono nombre="people" tam={26} colorIcono={color.blanco} /></View>
        <View style={{ flex: 1 }}>
          <Text style={estilos.opcionTexto}>{t.paraQuien.otra}</Text>
          <Texto variante="pequeno">{t.paraQuien.otraDetalle}</Texto>
        </View>
      </Pressable>
    </View>
  );
}

// Línea compacta que recuerda para quién es y deja cambiarlo.
export function LineaParaQuien() {
  const { t } = usePreferencias();
  const { paraQuien, paciente, olvidarParaQuien } = useSesion();
  const texto = paraQuien === 'OTRA_PERSONA' && paciente ? t.paraQuien.actual(paciente.nombre) : t.paraQuien.yo;
  return (
    <View style={estilos.linea}>
      <Icono nombre={paraQuien === 'OTRA_PERSONA' ? 'people' : 'person'} tam={20} />
      <Texto variante="fuerte" estilo={{ flex: 1, fontSize: 16 }}>{texto}</Texto>
      <Text style={estilos.cambiar} onPress={olvidarParaQuien} accessibilityRole="button">{t.comun.cambiar}</Text>
    </View>
  );
}

const estilos = StyleSheet.create({
  caja: { backgroundColor: color.blanco, borderRadius: radio + 4, borderWidth: 1, borderColor: color.borde, padding: espacio.l, gap: espacio.s + 4 },
  pregunta: { fontFamily: fuente.serif, fontSize: 24, color: color.tinta, marginBottom: espacio.xs },
  opcion: { flexDirection: 'row', alignItems: 'center', gap: 14, borderWidth: 2, borderColor: color.granate, borderRadius: radio, padding: espacio.m, minHeight: 72 },
  icono: { width: 46, height: 46, borderRadius: 23, backgroundColor: color.granate, alignItems: 'center', justifyContent: 'center' },
  opcionTexto: { fontFamily: fuente.sansMedia, fontSize: 19, color: color.tinta },
  linea: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: color.blanco, borderRadius: radio, borderWidth: 1,
    borderColor: color.borde, paddingVertical: 12, paddingHorizontal: espacio.m, marginBottom: espacio.m },
  cambiar: { fontFamily: fuente.sansMedia, fontSize: 16, color: color.granate, textDecorationLine: 'underline', padding: 4 },
});
