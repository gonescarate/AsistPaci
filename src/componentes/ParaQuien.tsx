// "¿Para quién es la consulta?" (MEMORIAL.md §4), preguntado justo cuando importa.
// Con cuenta se elige entre el titular y sus familiares; sin cuenta, "para mí" o "para otra persona" (solo fecha de nacimiento).
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '../estado/auth';
import { usePreferencias } from '../estado/preferencias';
import { useSesion } from '../estado/sesion';
import { useRutaActual } from '../utilidades/rutaActual';
import { color, espacio, fuente, radio } from '../tema';
import { Icono, Texto, type NombreIcono } from './ui';

function Opcion({ icono, titulo, detalle, onPress }: { icono: NombreIcono; titulo: string; detalle?: string; onPress: () => void }) {
  return (
    <Pressable style={({ pressed }) => [estilos.opcion, pressed && { backgroundColor: color.granateSuave }]} onPress={onPress}
      accessibilityRole="button" accessibilityLabel={detalle ? `${titulo}. ${detalle}` : titulo}>
      <View style={estilos.icono}><Icono nombre={icono} tam={26} colorIcono={color.blanco} /></View>
      <View style={{ flex: 1 }}>
        <Text style={estilos.opcionTexto}>{titulo}</Text>
        {detalle ? <Texto variante="pequeno">{detalle}</Texto> : null}
      </View>
    </Pressable>
  );
}

function edad(meses: number | null): string | undefined {
  if (meses === null) return undefined;
  return meses < 24 ? `${meses} meses` : `${Math.floor(meses / 12)} años`;
}

export function PreguntaParaQuien() {
  const { t } = usePreferencias();
  const { cuenta } = useAuth();
  const { elegirPerfil, elegirParaMiSinCuenta } = useSesion();
  const ruta = useRutaActual();
  const perfiles = cuenta?.perfiles ?? [];
  const titular = perfiles.find((p) => p.titular);

  return (
    <View style={estilos.caja}>
      <Text style={estilos.pregunta}>{t.elegir.pregunta}</Text>
      {cuenta && titular ? (
        <>
          {perfiles.map((p) => (
            <Opcion key={p.id} icono={p.titular ? 'person' : 'people'} titulo={p.titular ? `${t.elegir.yo} (${p.nombre})` : p.nombre}
              detalle={p.titular ? undefined : edad(p.edadMeses)} onPress={() => elegirPerfil(p)} />
          ))}
          <Opcion icono="person-add" titulo={t.elegir.anadir} detalle={t.elegir.anadirDetalle}
            onPress={() => router.push({ pathname: '/cuenta/familiar/[id]', params: { id: 'nuevo', volver: ruta } })} />
        </>
      ) : cuenta ? (
        <Opcion icono="create" titulo={t.cuenta.completar} onPress={() => router.push({ pathname: '/cuenta/datos', params: { volver: ruta } })} />
      ) : (
        <>
          <Opcion icono="person" titulo={t.elegir.yo} onPress={elegirParaMiSinCuenta} />
          <Opcion icono="people" titulo={t.elegir.anadir} detalle={t.paraQuien.otraDetalle} onPress={() => router.push('/para-otra')} />
        </>
      )}
    </View>
  );
}

// Línea compacta que recuerda para quién es y deja cambiarlo.
export function LineaParaQuien() {
  const { t } = usePreferencias();
  const { paraQuien, perfil, olvidarParaQuien } = useSesion();
  const texto = perfil ? (perfil.titular ? t.paraQuien.yo : t.paraQuien.actual(perfil.nombre)) : paraQuien === 'OTRA_PERSONA' ? t.elegir.anadir : t.paraQuien.yo;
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
