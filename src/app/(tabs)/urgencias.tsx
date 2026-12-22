// Urgencias del Memorial 24 h y 112 primero para emergencias vitales (MEMORIAL.md §1).
import { Linking, StyleSheet, Text, View } from 'react-native';
import { Boton, Pantalla, Tarjeta, Texto } from '../../componentes/ui';
import { useT } from '../../estado/preferencias';
import { HOSPITAL, TEL_EMERGENCIAS, TEL_HOSPITAL, urlComoLlegar } from '../../logica/hospital';
import { color, espacio, fuente, radio } from '../../tema';

export default function Urgencias() {
  const t = useT();
  return (
    <Pantalla>
      <View style={estilos.alerta}>
        <Text style={estilos.alertaEtiqueta}>{t.urgencias.vital}</Text>
        <Text style={estilos.alertaTitulo}>{t.urgencias.primero}</Text>
        <Text style={estilos.alertaTexto}>{t.urgencias.sintomas}</Text>
        <Boton titulo={t.chat.llamar112} icono="call" variante="claro" onPress={() => Linking.openURL(TEL_EMERGENCIAS)} />
      </View>

      <Tarjeta estilo={{ padding: espacio.l }}>
        <Texto variante="etiqueta">{t.urgencias.del}</Texto>
        <Texto variante="titulo" estilo={{ marginTop: 6 }}>{t.urgencias.abiertas}</Texto>
        <Texto variante="suave">{t.urgencias.atencion}</Texto>

        <View style={estilos.dato}>
          <Texto variante="etiqueta">{t.urgencias.direccion}</Texto>
          <Texto variante="cuerpo" estilo={{ marginTop: 4 }}>{HOSPITAL.direccion}</Texto>
        </View>
        <Boton titulo={t.urgencias.comoLlegar} icono="navigate-outline" variante="secundario" onPress={() => Linking.openURL(urlComoLlegar())} />

        <View style={estilos.dato}>
          <Texto variante="etiqueta">{t.urgencias.telefono}</Texto>
          <Text style={estilos.telefono}>{HOSPITAL.telefono}</Text>
        </View>
        <Boton titulo={t.comun.llamar(HOSPITAL.telefono)} icono="call-outline" onPress={() => Linking.openURL(TEL_HOSPITAL)} />
      </Tarjeta>
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  alerta: { backgroundColor: color.peligro, borderRadius: radio + 4, padding: espacio.l, marginBottom: espacio.m },
  alertaEtiqueta: { fontFamily: fuente.sansMedia, fontSize: 13, letterSpacing: 1.2, textTransform: 'uppercase', color: '#FFD9D4' },
  alertaTitulo: { fontFamily: fuente.serif, fontSize: 32, color: color.blanco, marginTop: 6 },
  alertaTexto: { fontFamily: fuente.sans, fontSize: 17, lineHeight: 25, color: '#FFE9E6', marginTop: espacio.s, marginBottom: espacio.m },
  dato: { marginTop: espacio.l, marginBottom: espacio.s },
  telefono: { fontFamily: fuente.serif, fontSize: 30, color: color.tinta, marginTop: 4 },
});
