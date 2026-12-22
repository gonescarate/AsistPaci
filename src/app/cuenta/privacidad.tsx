// Privacidad y mis datos: consentimientos (se pueden retirar), descargar mis datos y eliminar la cuenta.
import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { api, type Consentimiento } from '../../api/cliente';
import { RequiereSesion } from '../../componentes/RequiereSesion';
import { URL_PRIVACIDAD } from '../../componentes/Revision';
import { Aviso, Boton, FilaNavegable, MensajeError, Pantalla, Subtitulo, Texto } from '../../componentes/ui';
import { useAuth } from '../../estado/auth';
import { usePreferencias } from '../../estado/preferencias';
import { color, espacio, fuente, radio } from '../../tema';
import { descargar } from './documentos';

export default function Privacidad() {
  const { t, borrarTodo } = usePreferencias();
  const { cuenta, recargar, salir } = useAuth();
  const [confirmar, setConfirmar] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!cuenta) return <Pantalla><RequiereSesion /></Pantalla>;

  const filas: { tipo: Consentimiento; titulo: string; necesario: boolean }[] = [
    { tipo: 'PRIVACIDAD', titulo: t.privacidad.privacidad, necesario: true },
    { tipo: 'DATOS_SALUD', titulo: t.privacidad.datosSalud, necesario: true },
    { tipo: 'MEJORA_IA', titulo: t.privacidad.mejoraIA, necesario: false },
  ];

  async function cambiar(tipo: Consentimiento, aceptar: boolean) {
    try {
      await api.consentimiento(tipo, aceptar);
      await recargar();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <Pantalla>
      <Texto variante="titulo">{t.privacidad.titulo}</Texto>
      <MensajeError error={error} />
      <Subtitulo>{t.privacidad.consentimientos}</Subtitulo>
      {filas.map((f) => {
        const activo = cuenta.consentimientos.includes(f.tipo);
        return (
          <View key={f.tipo} style={estilos.fila}>
            <View style={{ flex: 1 }}>
              <Texto variante="fuerte">{f.titulo}</Texto>
              <Texto variante="pequeno">{f.necesario ? t.privacidad.necesario : t.privacidad.opcional} · v{cuenta.versionConsentimientos}</Texto>
            </View>
            <Text style={[estilos.accion, activo ? { color: color.peligro } : { color: color.ok }]} accessibilityRole="button"
              onPress={() => cambiar(f.tipo, !activo)}>{activo ? t.privacidad.retirar : t.privacidad.aceptar}</Text>
          </View>
        );
      })}
      <Text style={estilos.enlace} onPress={() => Linking.openURL(URL_PRIVACIDAD)}>{t.revision.politica} ↗</Text>

      <Subtitulo>{t.privacidad.descargar}</Subtitulo>
      <FilaNavegable icono="download-outline" titulo={t.privacidad.descargar} detalle={t.privacidad.descargarDetalle}
        onPress={() => descargar().catch((e: Error) => setError(e.message))} />

      <Subtitulo>{t.privacidad.eliminar}</Subtitulo>
      <Aviso tipo="aviso">{t.privacidad.eliminarDetalle}</Aviso>
      {confirmar ? (
        <>
          <Boton titulo={t.privacidad.eliminarConfirmar} variante="peligro" onPress={async () => {
            try {
              await api.eliminarCuenta();
              await borrarTodo();
              await salir();
              router.replace('/(tabs)/cuenta');
            } catch (e) {
              setError((e as Error).message);
            }
          }} />
          <Boton titulo={t.privacidad.cancelar} variante="secundario" onPress={() => setConfirmar(false)} />
        </>
      ) : (
        <Boton titulo={t.privacidad.eliminar} variante="secundario" onPress={() => setConfirmar(true)} />
      )}
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  fila: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: color.blanco, borderRadius: radio, borderWidth: 1,
    borderColor: color.borde, padding: espacio.m, marginBottom: espacio.s },
  accion: { fontFamily: fuente.sansMedia, fontSize: 16, textDecorationLine: 'underline', padding: 6 },
  enlace: { fontFamily: fuente.sansMedia, fontSize: 16, color: color.granate, textDecorationLine: 'underline', marginTop: espacio.s },
});
