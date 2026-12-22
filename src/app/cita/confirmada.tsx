// Tras pedir la cita: qué pasa ahora, "Mis citas" y MyCare para gestionarla (MEMORIAL.md §7).
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { Linking, Platform, StyleSheet, Text, View } from 'react-native';
import { Aviso, Boton, Icono, Pantalla, Texto } from '../../componentes/ui';
import { useT } from '../../estado/preferencias';
import { HOSPITAL, URL_MYCARE_ANDROID, URL_MYCARE_WEB } from '../../logica/hospital';
import { color, espacio, fuente, radio } from '../../tema';

export default function Confirmada() {
  const t = useT();
  const { modo, detalle } = useLocalSearchParams<{ modo: 'AGENDA' | 'SOLICITUD'; detalle?: string }>();
  const enlace = Platform.OS === 'android' ? URL_MYCARE_ANDROID : URL_MYCARE_WEB;
  const agenda = modo === 'AGENDA';
  const irA = (ruta: '/(tabs)/mis-citas' | '/(tabs)/index') => {
    router.dismissAll();
    router.navigate(ruta as Href);
  };

  return (
    <Pantalla>
      <View style={estilos.cabecera}>
        <View style={estilos.check}><Icono nombre="checkmark" tam={40} colorIcono={color.blanco} /></View>
        <Text style={estilos.titulo}>{agenda ? t.hecho.reservada : t.hecho.enviada}</Text>
        {detalle ? <Texto variante="cuerpo" estilo={{ textAlign: 'center', color: color.granate }}>{detalle}</Texto> : null}
      </View>

      {agenda ? (
        <Texto variante="cuerpo" estilo={{ marginVertical: espacio.m }}>{t.hecho.agenda}</Texto>
      ) : (
        <View style={estilos.pasos}>
          <Texto variante="etiqueta">{t.hecho.queAhora}</Texto>
          {t.hecho.pasos.map((p, i) => (
            <View key={i} style={estilos.paso}>
              <View style={estilos.numero}><Text style={estilos.numeroTexto}>{i + 1}</Text></View>
              <Texto variante="cuerpo" estilo={{ flex: 1 }}>{p}</Texto>
            </View>
          ))}
        </View>
      )}
      <Boton titulo={t.hecho.verMisCitas} icono="list" onPress={() => irA('/(tabs)/mis-citas')} />
      {agenda ? <Boton titulo={t.hecho.mycare} variante="secundario" flecha onPress={() => Linking.openURL(enlace)} /> : null}
      <Boton titulo={t.comun.volverInicio} variante="secundario" onPress={() => irA('/(tabs)/index')} />
      <Aviso>{t.comun.telefonoAyuda(HOSPITAL.telefono)}</Aviso>
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  cabecera: { backgroundColor: color.blanco, borderRadius: radio, borderWidth: 1, borderColor: color.borde, padding: espacio.xl, alignItems: 'center', gap: espacio.s },
  check: { width: 80, height: 80, borderRadius: 40, backgroundColor: color.ok, alignItems: 'center', justifyContent: 'center' },
  titulo: { fontFamily: fuente.serif, fontSize: 30, color: color.tinta, marginTop: espacio.s, textAlign: 'center' },
  pasos: { backgroundColor: color.granateSuave, borderRadius: radio, padding: espacio.l, marginVertical: espacio.m, gap: espacio.m },
  paso: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  numero: { width: 32, height: 32, borderRadius: 16, backgroundColor: color.granate, alignItems: 'center', justifyContent: 'center' },
  numeroTexto: { fontFamily: fuente.sansFuerte, fontSize: 16, color: color.blanco },
});
