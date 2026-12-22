// Inicio: pocas opciones, grandes y claras, pensado también para personas mayores (MEMORIAL.md §1, §5, §7).
import { router, type Href } from 'expo-router';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { irAHablarConPersona } from '../../componentes/BotonPersona';
import { FilaNavegable, Icono, Pantalla, Subtitulo, Texto, type NombreIcono } from '../../componentes/ui';
import { useT } from '../../estado/preferencias';
import { HOSPITAL, TEL_EMERGENCIAS, TEL_HOSPITAL, URL_MYCARE_WEB } from '../../logica/hospital';
import { color, espacio, fuente, radio, sombra } from '../../tema';

function BotonGrande({ icono, titulo, detalle, onPress, href }: {
  icono: NombreIcono; titulo: string; detalle: string; onPress?: () => void; href?: Href;
}) {
  return (
    <Pressable
      onPress={href ? () => router.push(href) : onPress}
      accessibilityRole="button"
      accessibilityLabel={`${titulo}. ${detalle}`}
      style={({ pressed }) => [estilos.grande, pressed && { backgroundColor: color.granateSuave }]}
    >
      <View style={estilos.grandeIcono}><Icono nombre={icono} tam={32} colorIcono={color.blanco} /></View>
      <Text style={estilos.grandeTitulo}>{titulo}</Text>
      <Text style={estilos.grandeDetalle}>{detalle}</Text>
    </Pressable>
  );
}

export default function Inicio() {
  const t = useT();
  return (
    <Pantalla>
      <Text style={estilos.hola}>{t.inicio.hola}</Text>
      <Texto variante="cuerpo" estilo={{ fontSize: 20, marginBottom: espacio.m }}>{t.inicio.pregunta}</Texto>

      {/* Emergencias: siempre lo primero y bien visible */}
      <Pressable style={({ pressed }) => [estilos.emergencia, pressed && { opacity: 0.85 }]} onPress={() => Linking.openURL(TEL_EMERGENCIAS)}
        accessibilityRole="button" accessibilityLabel={t.inicio.emergencia}>
        <View style={estilos.emergenciaIcono}><Icono nombre="call" tam={26} colorIcono={color.peligro} /></View>
        <View style={{ flex: 1 }}>
          <Text style={estilos.emergenciaTitulo}>{t.inicio.emergencia}</Text>
          <Text style={estilos.emergenciaDetalle}>{t.inicio.emergenciaDetalle}</Text>
        </View>
      </Pressable>

      {/* Lo principal, en cuatro botones grandes */}
      <View style={estilos.rejilla}>
        <BotonGrande icono="chatbubbles" titulo={t.inicio.contar} detalle={t.inicio.contarDetalle} href="/chat" />
        <BotonGrande icono="calendar" titulo={t.inicio.pedirCita} detalle={t.inicio.pedirCitaDetalle} href="/centros" />
        <BotonGrande icono="headset" titulo={t.persona.boton} detalle={t.persona.detalle} onPress={() => irAHablarConPersona(false)} />
        <BotonGrande icono="call" titulo={t.inicio.llamarHospital} detalle={HOSPITAL.telefono} onPress={() => Linking.openURL(TEL_HOSPITAL)} />
      </View>

      <Pressable style={estilos.ayuda} onPress={() => router.push('/ayuda')} accessibilityRole="button">
        <Icono nombre="help-circle" tam={30} />
        <View style={{ flex: 1 }}>
          <Texto variante="fuerte">{t.inicio.primeraVez}</Texto>
          <Texto variante="suave">{t.inicio.primeraVezDetalle}</Texto>
        </View>
        <Icono nombre="chevron-forward" tam={24} />
      </Pressable>

      <Subtitulo>{t.inicio.otras}</Subtitulo>
      <FilaNavegable icono="document-text-outline" titulo={t.inicio.segundaOpinion} detalle={t.inicio.segundaOpinionDetalle} href="/consulta/SEGUNDA_OPINION" />
      <FilaNavegable icono="fitness-outline" titulo={t.inicio.chequeo} detalle={t.inicio.chequeoDetalle} href="/consulta/CHEQUEO" />
      <FilaNavegable icono="airplane-outline" titulo={t.inicio.viaje} detalle={t.inicio.viajeDetalle} href="/consulta/VIAJERO" />
      <FilaNavegable icono="globe-outline" titulo={t.inicio.internacional} detalle={t.inicio.internacionalDetalle} href="/consulta/INTERNACIONAL" />
      <FilaNavegable icono="phone-portrait-outline" titulo={t.inicio.mycare} detalle={t.inicio.mycareDetalle} onPress={() => Linking.openURL(URL_MYCARE_WEB)} />

      <Text style={estilos.pie}>{HOSPITAL.nombre}{'\n'}{HOSPITAL.direccion}{'\n'}{HOSPITAL.telefono} · {t.inicio.disponible}</Text>
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  hola: { fontFamily: fuente.serif, fontSize: 38, color: color.tinta, marginTop: espacio.s },
  emergencia: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: color.peligro, borderRadius: radio + 4,
    padding: espacio.m + 2, marginBottom: espacio.m },
  emergenciaIcono: { width: 50, height: 50, borderRadius: 25, backgroundColor: color.blanco, alignItems: 'center', justifyContent: 'center' },
  emergenciaTitulo: { fontFamily: fuente.sansFuerte, fontSize: 19, color: color.blanco },
  emergenciaDetalle: { fontFamily: fuente.sans, fontSize: 15, color: '#FFE3DF', marginTop: 2 },
  rejilla: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: espacio.s + 4 },
  grande: { width: '48.5%', minHeight: 170, backgroundColor: color.blanco, borderRadius: radio + 4, padding: espacio.m,
    borderWidth: 1, borderColor: color.borde, ...sombra },
  grandeIcono: { width: 58, height: 58, borderRadius: 29, backgroundColor: color.granate, alignItems: 'center', justifyContent: 'center' },
  grandeTitulo: { fontFamily: fuente.serifFuerte, fontSize: 21, lineHeight: 25, color: color.tinta, marginTop: espacio.m },
  grandeDetalle: { fontFamily: fuente.sans, fontSize: 15, lineHeight: 20, color: color.apagado, marginTop: 4 },
  ayuda: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: color.granateSuave, borderRadius: radio,
    padding: espacio.m + 2, marginTop: espacio.m },
  pie: { fontFamily: fuente.sans, fontSize: 14, lineHeight: 21, color: color.apagado, textAlign: 'center', marginTop: espacio.xl },
});
