// Cómo funciona la app, explicado paso a paso y con letra grande.
import { router } from 'expo-router';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { SelectorTamano } from '../componentes/SelectorTamano';
import { Boton, Icono, Pantalla, Subtitulo, Texto, type NombreIcono } from '../componentes/ui';
import { useT } from '../estado/preferencias';
import { HOSPITAL, TEL_HOSPITAL } from '../logica/hospital';
import { color, espacio, fuente, radio } from '../tema';

const ICONOS_PASOS: NombreIcono[] = ['call', 'chatbubbles', 'calendar', 'checkmark-circle', 'list'];
const ICONOS_PESTANAS: NombreIcono[] = ['home', 'chatbubbles', 'calendar', 'list', 'medkit'];

export default function Ayuda() {
  const t = useT();
  const nombres = [t.pestanas.inicio, t.pestanas.consultar, t.pestanas.pedirCita, t.pestanas.misCitas, t.pestanas.urgencias];
  return (
    <Pantalla>
      <Texto variante="titulo">{t.ayuda.titulo}</Texto>
      <Texto variante="suave">{t.ayuda.intro}</Texto>
      <View style={{ marginTop: espacio.m }}><SelectorTamano /></View>

      <Subtitulo>{t.ayuda.pasoAPaso}</Subtitulo>
      {t.ayuda.pasos.map((p, i) => (
        <View key={p.t} style={estilos.paso}>
          <View style={estilos.numero}><Text style={estilos.numeroTexto}>{i + 1}</Text></View>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Icono nombre={ICONOS_PASOS[i]} tam={22} colorIcono={i === 0 ? color.peligro : color.granate} />
              <Texto variante="fuerte" estilo={{ flex: 1 }}>{p.t}</Texto>
            </View>
            <Texto variante="cuerpo" estilo={{ marginTop: 6 }}>{p.d}</Texto>
          </View>
        </View>
      ))}

      <Subtitulo>{t.ayuda.botones}</Subtitulo>
      {t.ayuda.pestanas.map((texto, i) => (
        <View key={texto} style={estilos.pestana}>
          <Icono nombre={ICONOS_PESTANAS[i]} tam={28} colorIcono={i === 4 ? color.peligro : color.granate} />
          <Texto variante="cuerpo" estilo={{ flex: 1 }}>
            <Text style={{ fontFamily: fuente.sansMedia, color: color.tinta }}>{nombres[i]}: </Text>{texto}
          </Texto>
        </View>
      ))}

      <View style={{ height: espacio.l }} />
      <Boton titulo={t.ayuda.empezar} onPress={() => router.back()} />
      <Boton titulo={t.comun.llamar(HOSPITAL.telefono)} icono="call-outline" variante="secundario" onPress={() => Linking.openURL(TEL_HOSPITAL)} />
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  paso: { flexDirection: 'row', gap: 14, backgroundColor: color.blanco, borderRadius: radio, borderWidth: 1, borderColor: color.borde,
    padding: espacio.m + 2, marginBottom: espacio.s + 2 },
  numero: { width: 36, height: 36, borderRadius: 18, backgroundColor: color.granate, alignItems: 'center', justifyContent: 'center' },
  numeroTexto: { fontFamily: fuente.sansFuerte, fontSize: 18, color: color.blanco },
  pestana: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10 },
});
